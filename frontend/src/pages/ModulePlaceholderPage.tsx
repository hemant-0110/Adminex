import { ArrowLeft, Layers } from "lucide-react";
import { Link } from "react-router-dom";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { Card, CardBody, CardHeader } from "../components/ui/Card";
import type { WorkspaceModule } from "../config/navigation";

interface ModulePlaceholderPageProps {
  module: WorkspaceModule;
}

export function ModulePlaceholderPage({ module }: ModulePlaceholderPageProps) {
  const Icon = module.icon;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
              {module.label}
            </h1>
            <Badge variant="neutral">Scheduled for Phase {module.phase}</Badge>
          </div>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">{module.description}</p>
        </div>

        <Link to="/">
          <Button variant="secondary" size="sm">
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Overview</span>
          </Button>
        </Link>
      </div>

      <Card>
        <CardHeader
          title="Module Not Yet Activated"
          description="Adminex strictly separates initialized foundations from unbuilt product modules — no mock data or placeholder actions are displayed."
        />
        <CardBody>
          <div className="flex flex-col gap-6 md:flex-row md:items-start">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--accent-soft)] text-[var(--accent-primary)] dark:text-[var(--accent-highlight)]">
              <Icon className="h-6 w-6" />
            </div>

            <div className="flex-1 space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  Planned Scope for Phase {module.phase}
                </h3>
                <ul className="mt-2.5 space-y-2">
                  {module.plannedFeatures.map((feature) => (
                    <li
                      key={feature}
                      className="flex items-start gap-2 text-xs leading-relaxed text-[var(--text-secondary)]"
                    >
                      <Layers className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)] dark:text-[var(--accent-highlight)]" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-3.5 py-2.5 text-xs text-[var(--text-secondary)]">
                Full architecture and database schema plans are documented in{" "}
                <code>PROJECT_PLAN.md</code> and <code>DATABASE_SCHEMA.md</code>.
              </div>
            </div>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
