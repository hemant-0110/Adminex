import mongoose from "mongoose";
import {
  AutomationExecution,
  type AutomationActionResult,
} from "../models/AutomationExecution.js";
import {
  AutomationRule,
  type AutomationAction,
  type AutomationCondition,
  type AutomationRuleDocument,
  type AutomationTriggerType,
} from "../models/AutomationRule.js";
import { Incident } from "../models/Incident.js";
import { User } from "../models/User.js";
import { WorkspaceActivity } from "../models/WorkspaceActivity.js";
import { WorkspaceMember } from "../models/WorkspaceMember.js";
import { BadRequestError, NotFoundError } from "../utils/AppError.js";
import { recordAuditEvent } from "./audit.service.js";
import { assertWorkspaceEntitlement } from "./billing.service.js";
import { sendAlertNotificationEmail } from "./email.service.js";
import { dispatchIntegrationWebhookMessage } from "./integration.service.js";
import { emitWorkspaceNotification } from "./notification.service.js";

function renderTemplate(template: string, payload: Record<string, unknown>): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_m, key: string) => {
    const val = payload[key];
    if (val === undefined || val === null) return "";
    return String(val);
  });
}

function evaluateCondition(
  condition: AutomationCondition,
  payload: Record<string, unknown>
): boolean {
  const actual = payload[condition.field];
  if (actual === undefined || actual === null) {
    return false;
  }

  const target = condition.value;
  switch (condition.operator) {
    case "eq":
      return String(actual).toLowerCase() === String(target).toLowerCase();
    case "neq":
      return String(actual).toLowerCase() !== String(target).toLowerCase();
    case "gte": {
      const a = Number(actual);
      const b = Number(target);
      return Number.isFinite(a) && Number.isFinite(b) && a >= b;
    }
    case "lte": {
      const a = Number(actual);
      const b = Number(target);
      return Number.isFinite(a) && Number.isFinite(b) && a <= b;
    }
    case "contains":
      return String(actual).toLowerCase().includes(String(target).toLowerCase());
    default:
      return false;
  }
}

async function executeSingleAction(
  workspaceId: mongoose.Types.ObjectId,
  rule: AutomationRuleDocument,
  action: AutomationAction,
  triggerType: AutomationTriggerType,
  payload: Record<string, unknown>
): Promise<AutomationActionResult> {
  const defaultTitle =
    triggerType === "application.unavailable"
      ? `Automation: ${String(payload.applicationName ?? "Application")} (${String(payload.environment ?? "production")}) unavailable`
      : triggerType === "ai.budget_exceeded"
        ? `Automation AI Budget Warning: ${String(payload.budgetName ?? "Workspace Budget")} at ${String(payload.pctUsed ?? "80")}%`
        : `Automation: ${rule.name}`;

  const defaultMessage =
    triggerType === "application.unavailable"
      ? `Triggered because "${String(payload.applicationName ?? "application")}" reported unavailable (${String(payload.errorMessage ?? "health probe failed")}).`
      : triggerType === "ai.budget_exceeded"
        ? `Month-to-date AI spend ($${String(payload.mtdSpendUsd ?? 0)}) reached ${String(payload.pctUsed ?? 80)}% of $${String(payload.monthlyLimitUsd ?? 0)} limit.`
        : `Executed rule "${rule.name}" on trigger ${triggerType}.`;

  const renderedTitle = action.titleTemplate
    ? renderTemplate(action.titleTemplate, payload)
    : defaultTitle;
  const renderedMessage = action.messageTemplate
    ? renderTemplate(action.messageTemplate, payload)
    : defaultMessage;

  try {
    if (action.type === "create_incident") {
      const rawAppId =
        typeof payload.applicationId === "string" &&
        mongoose.Types.ObjectId.isValid(payload.applicationId)
          ? new mongoose.Types.ObjectId(payload.applicationId)
          : null;
      const environment =
        payload.environment === "development" ||
        payload.environment === "staging" ||
        payload.environment === "production"
          ? payload.environment
          : null;

      const existing = await Incident.findOne({
        workspaceId,
        applicationId: rawAppId,
        environment,
        title: renderedTitle,
        status: { $in: ["open", "investigating", "identified"] },
      });

      if (existing) {
        return {
          actionType: "create_incident",
          status: "succeeded",
          detail: `Referenced open incident #${existing._id.toString().slice(-6)} ("${existing.title}")`,
          error: null,
        };
      }

      const incSeverity =
        action.severity === "low" ||
        action.severity === "medium" ||
        action.severity === "high" ||
        action.severity === "critical"
          ? action.severity
          : "critical";

      const incident = await Incident.create({
        workspaceId,
        applicationId: rawAppId,
        environment,
        title: renderedTitle.slice(0, 160),
        description: renderedMessage.slice(0, 2000),
        severity: incSeverity,
        status: "open",
        source: "alert_rule",
        timeline: [
          {
            actorName: `Automation: ${rule.name}`,
            event: `Incident created by automation workflow (${triggerType})`,
            createdAt: new Date(),
          },
        ],
      });

      return {
        actionType: "create_incident",
        status: "succeeded",
        detail: `Created incident #${incident._id.toString().slice(-6)} ("${incident.title}")`,
        error: null,
      };
    }

    if (
      action.type === "notify_admins" ||
      action.type === "notify_owner" ||
      action.type === "notify_workspace"
    ) {
      const notifSeverity =
        action.severity === "info" ||
        action.severity === "warning" ||
        action.severity === "critical"
          ? action.severity
          : triggerType === "ai.budget_exceeded"
            ? "warning"
            : "critical";

      const category =
        triggerType === "ai.budget_exceeded"
          ? "ai_budget"
          : triggerType === "security.suspicious_activity"
            ? "security_event"
            : triggerType === "application.unavailable" || triggerType === "application.recovered"
              ? "downtime"
              : "incident";

      const rawAppId =
        typeof payload.applicationId === "string" &&
        mongoose.Types.ObjectId.isValid(payload.applicationId)
          ? new mongoose.Types.ObjectId(payload.applicationId)
          : null;

      await emitWorkspaceNotification({
        workspaceId,
        applicationId: rawAppId,
        category,
        severity: notifSeverity,
        title: renderedTitle.slice(0, 140),
        message: renderedMessage.slice(0, 600),
      });

      const targetRoles =
        action.type === "notify_owner"
          ? ["owner"]
          : action.type === "notify_admins"
            ? ["owner", "admin"]
            : [];

      let emailedCount = 0;
      if (targetRoles.length > 0) {
        const members = await WorkspaceMember.find({
          workspaceId,
          role: { $in: targetRoles },
        })
          .select("userId")
          .lean();
        const users = await User.find({
          _id: { $in: members.map((m) => m.userId) },
          status: { $ne: "suspended" },
        })
          .select("email")
          .lean();

        await Promise.all(
          users.map(async (u) => {
            await sendAlertNotificationEmail(
              u.email,
              renderedTitle.slice(0, 140),
              renderedMessage.slice(0, 600),
              notifSeverity
            );
            emailedCount += 1;
          })
        );
      }

      return {
        actionType: action.type,
        status: "succeeded",
        detail:
          targetRoles.length > 0
            ? `Emitted in-app alert and emailed ${emailedCount} ${action.type === "notify_owner" ? "workspace owner" : "workspace admin(s)"}`
            : "Dispatched workspace in-app notification & configured channels",
        error: null,
      };
    }

    if (action.type === "record_event") {
      await Promise.all([
        WorkspaceActivity.create({
          workspaceId,
          actorId: null,
          actorName: `Automation: ${rule.name}`,
          action: "automation.executed",
          summary: renderedMessage.slice(0, 300),
          metadata: { ruleId: rule._id.toString(), triggerType },
        }),
        recordAuditEvent({
          workspaceId,
          applicationId:
            typeof payload.applicationId === "string" ? payload.applicationId : null,
          actorId: null,
          actorName: `Automation: ${rule.name}`,
          action: "automation.executed",
          resource: "automation_rule",
          resourceId: rule._id.toString(),
          severity: action.severity === "critical" ? "critical" : "warning",
          summary: renderedMessage.slice(0, 380),
          metadata: { triggerType, ...payload },
        }),
      ]);

      return {
        actionType: "record_event",
        status: "succeeded",
        detail: "Recorded event to workspace activity and immutable audit ledger",
        error: null,
      };
    }

    if (action.type === "dispatch_integration") {
      if (!action.integrationId) {
        return {
          actionType: "dispatch_integration",
          status: "failed",
          detail: "Missing target integration ID",
          error: "integrationId is required for dispatch_integration action",
        };
      }
      const res = await dispatchIntegrationWebhookMessage(workspaceId, action.integrationId, {
        title: renderedTitle,
        message: renderedMessage,
        event: triggerType,
        data: payload,
      });
      return {
        actionType: "dispatch_integration",
        status: res.ok ? "succeeded" : "failed",
        detail: res.detail,
        error: res.error,
      };
    }

    return {
      actionType: action.type,
      status: "failed",
      detail: "Unsupported action type",
      error: `Action "${String(action.type)}" is not supported`,
    };
  } catch (err) {
    return {
      actionType: action.type,
      status: "failed",
      detail: `Action "${action.type}" failed`,
      error: err instanceof Error ? err.message : "Execution error",
    };
  }
}

export async function runSingleRule(
  rule: AutomationRuleDocument,
  triggerType: AutomationTriggerType,
  payload: Record<string, unknown>
) {
  const start = performance.now();
  const actionResults: AutomationActionResult[] = [];

  for (const action of rule.actions) {
    const res = await executeSingleAction(rule.workspaceId, rule, action, triggerType, payload);
    actionResults.push(res);
  }

  const succeededCount = actionResults.filter((r) => r.status === "succeeded").length;
  const failedCount = actionResults.filter((r) => r.status === "failed").length;
  const status: "succeeded" | "partial_failure" | "failed" =
    failedCount === 0 ? "succeeded" : succeededCount > 0 ? "partial_failure" : "failed";

  const firstError = actionResults.find((r) => r.error)?.error ?? null;
  const durationMs = Math.max(1, Math.round(performance.now() - start));

  const execution = await AutomationExecution.create({
    workspaceId: rule.workspaceId,
    ruleId: rule._id,
    ruleName: rule.name,
    triggerType,
    triggerPayload: payload,
    status,
    actionResults,
    durationMs,
    executedAt: new Date(),
  });

  rule.executionCount += 1;
  rule.lastExecutedAt = new Date();
  rule.lastStatus = status;
  rule.lastError = firstError;
  await rule.save();

  return execution;
}

export async function dispatchAutomationTrigger(
  workspaceId: mongoose.Types.ObjectId,
  triggerType: AutomationTriggerType,
  payload: Record<string, unknown>
): Promise<number> {
  const rules = await AutomationRule.find({
    workspaceId,
    triggerType,
    enabled: true,
  });

  let executed = 0;
  for (const rule of rules) {
    const matches = rule.conditions.every((cond) => evaluateCondition(cond, payload));
    if (!matches) continue;

    await runSingleRule(rule, triggerType, payload);
    executed += 1;
  }

  return executed;
}

export async function listWorkspaceAutomations(workspaceId: mongoose.Types.ObjectId) {
  const [rules, executions] = await Promise.all([
    AutomationRule.find({ workspaceId }).sort({ createdAt: -1 }),
    AutomationExecution.find({ workspaceId }).sort({ executedAt: -1 }).limit(40).lean(),
  ]);

  return {
    rules: rules.map((r) => ({
      id: r._id.toString(),
      name: r.name,
      description: r.description,
      triggerType: r.triggerType,
      conditions: r.conditions,
      actions: r.actions,
      enabled: r.enabled,
      executionCount: r.executionCount,
      lastExecutedAt: r.lastExecutedAt,
      lastStatus: r.lastStatus,
      lastError: r.lastError,
      createdAt: r.createdAt,
    })),
    executions: executions.map((ex) => ({
      id: ex._id.toString(),
      ruleId: ex.ruleId.toString(),
      ruleName: ex.ruleName,
      triggerType: ex.triggerType,
      triggerPayload: ex.triggerPayload,
      status: ex.status,
      actionResults: ex.actionResults,
      durationMs: ex.durationMs,
      executedAt: ex.executedAt,
    })),
  };
}

export async function createAutomationRule(
  workspaceId: mongoose.Types.ObjectId,
  actorId: string,
  actorName: string,
  input: {
    name: string;
    description?: string;
    triggerType: AutomationTriggerType;
    conditions?: AutomationCondition[];
    actions: AutomationAction[];
    enabled?: boolean;
  }
) {
  await assertWorkspaceEntitlement(workspaceId, "automations");

  const rule = await AutomationRule.create({
    workspaceId,
    name: input.name.trim(),
    description: input.description?.trim() ?? "",
    triggerType: input.triggerType,
    conditions: input.conditions ?? [],
    actions: input.actions,
    enabled: input.enabled ?? true,
    createdBy: actorId,
  });

  await Promise.all([
    WorkspaceActivity.create({
      workspaceId,
      actorId,
      actorName,
      action: "automation.created",
      summary: `Created automation rule "${rule.name}" (${rule.triggerType})`,
    }),
    recordAuditEvent({
      workspaceId,
      actorId,
      actorName,
      action: "automation.created",
      resource: "automation_rule",
      resourceId: rule._id.toString(),
      summary: `Created automation workflow "${rule.name}" on trigger ${rule.triggerType}`,
      metadata: {
        triggerType: rule.triggerType,
        actionsCount: rule.actions.length,
      },
    }),
  ]);

  return {
    id: rule._id.toString(),
    name: rule.name,
    description: rule.description,
    triggerType: rule.triggerType,
    conditions: rule.conditions,
    actions: rule.actions,
    enabled: rule.enabled,
    executionCount: rule.executionCount,
    lastExecutedAt: rule.lastExecutedAt,
    lastStatus: rule.lastStatus,
    lastError: rule.lastError,
    createdAt: rule.createdAt,
  };
}

export async function updateAutomationRule(
  workspaceId: mongoose.Types.ObjectId,
  ruleId: string,
  actorId: string,
  actorName: string,
  input: {
    enabled?: boolean;
    name?: string;
    description?: string;
    conditions?: AutomationCondition[];
    actions?: AutomationAction[];
  }
) {
  if (!mongoose.Types.ObjectId.isValid(ruleId)) {
    throw new BadRequestError("Invalid ruleId");
  }
  const rule = await AutomationRule.findOne({ _id: ruleId, workspaceId });
  if (!rule) {
    throw new NotFoundError("Automation rule not found");
  }

  if (input.enabled !== undefined) rule.enabled = input.enabled;
  if (input.name !== undefined) rule.name = input.name.trim();
  if (input.description !== undefined) rule.description = input.description.trim();
  if (input.conditions !== undefined) rule.conditions = input.conditions;
  if (input.actions !== undefined) rule.actions = input.actions;
  await rule.save();

  await recordAuditEvent({
    workspaceId,
    actorId,
    actorName,
    action: "automation.updated",
    resource: "automation_rule",
    resourceId: rule._id.toString(),
    summary: `Updated automation rule "${rule.name}" (enabled=${rule.enabled})`,
  });

  return {
    id: rule._id.toString(),
    enabled: rule.enabled,
    name: rule.name,
  };
}

export async function deleteAutomationRule(
  workspaceId: mongoose.Types.ObjectId,
  ruleId: string,
  actorId: string,
  actorName: string
): Promise<void> {
  if (!mongoose.Types.ObjectId.isValid(ruleId)) {
    throw new BadRequestError("Invalid ruleId");
  }
  const deleted = await AutomationRule.findOneAndDelete({ _id: ruleId, workspaceId });
  if (!deleted) {
    throw new NotFoundError("Automation rule not found");
  }

  await recordAuditEvent({
    workspaceId,
    actorId,
    actorName,
    action: "automation.deleted",
    resource: "automation_rule",
    resourceId: ruleId,
    severity: "warning",
    summary: `Deleted automation rule "${deleted.name}"`,
  });
}

export async function testAutomationRule(
  workspaceId: mongoose.Types.ObjectId,
  ruleId: string
) {
  if (!mongoose.Types.ObjectId.isValid(ruleId)) {
    throw new BadRequestError("Invalid ruleId");
  }
  const rule = await AutomationRule.findOne({ _id: ruleId, workspaceId });
  if (!rule) {
    throw new NotFoundError("Automation rule not found");
  }

  const syntheticPayload: Record<string, unknown> =
    rule.triggerType === "ai.budget_exceeded"
      ? {
          budgetName: "Test AI Budget",
          pctUsed: 85,
          mtdSpendUsd: 85,
          monthlyLimitUsd: 100,
          scope: "workspace",
        }
      : {
          applicationName: "Test Application",
          environment: "production",
          statusCode: 503,
          consecutiveFailures: 1,
          errorMessage: "Manual dry-run test trigger",
        };

  const execution = await runSingleRule(rule, rule.triggerType, syntheticPayload);
  return {
    id: execution._id.toString(),
    status: execution.status,
    actionResults: execution.actionResults,
    durationMs: execution.durationMs,
    executedAt: execution.executedAt,
  };
}
