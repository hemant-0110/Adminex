import { AlertCircle, Check, Copy, KeyRound, Loader2, ShieldAlert, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { ApiClientError } from "../../services/apiClient";
import { createApplication } from "../../services/applicationService";
import type {
  ApplicationType,
  CreateApplicationResult,
  EnvironmentName,
} from "../../types/api";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";

interface RegisterApplicationModalProps {
  open: boolean;
  workspaceId: string;
  onClose: () => void;
  onCreated: (result: CreateApplicationResult) => void;
}

const APP_TYPE_OPTIONS: Array<{ value: ApplicationType; label: string }> = [
  { value: "web", label: "Web Application" },
  { value: "backend_api", label: "Backend API" },
  { value: "mobile_backend", label: "Mobile Backend" },
  { value: "saas", label: "SaaS Application" },
  { value: "internal_tool", label: "Internal Tool" },
  { value: "other", label: "Other" },
];

const ALL_ENVIRONMENTS: EnvironmentName[] = ["development", "staging", "production"];

export function RegisterApplicationModal({
  open,
  workspaceId,
  onClose,
  onCreated,
}: RegisterApplicationModalProps) {
  const [name, setName] = useState("");
  const [type, setType] = useState<ApplicationType>("web");
  const [description, setDescription] = useState("");
  const [appUrl, setAppUrl] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [version, setVersion] = useState("1.0.0");
  const [techStackInput, setTechStackInput] = useState("");
  const [environments, setEnvironments] = useState<EnvironmentName[]>([...ALL_ENVIRONMENTS]);

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [createdResult, setCreatedResult] = useState<CreateApplicationResult | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  if (!open) return null;

  const resetAndClose = () => {
    setName("");
    setType("web");
    setDescription("");
    setAppUrl("");
    setLogoUrl("");
    setVersion("1.0.0");
    setTechStackInput("");
    setEnvironments([...ALL_ENVIRONMENTS]);
    setError(null);
    setCreatedResult(null);
    setCopiedKey(null);
    onClose();
  };

  const toggleEnvironment = (envName: EnvironmentName) => {
    setEnvironments((prev) => {
      if (prev.includes(envName)) {
        if (prev.length === 1) return prev;
        return prev.filter((item) => item !== envName);
      }
      return [...prev, envName];
    });
  };

  const handleCopy = async (text: string, id: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedKey(id);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const techStack = techStackInput
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);

      const result = await createApplication(workspaceId, {
        name,
        type,
        description: description.trim() || undefined,
        appUrl: appUrl.trim() || null,
        logoUrl: logoUrl.trim() || null,
        version: version.trim() || "1.0.0",
        techStack,
        environments,
      });

      setCreatedResult(result);
      onCreated(result);
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : "Could not register application."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 px-4 py-6 backdrop-blur-[2px]"
      onClick={createdResult ? undefined : resetAndClose}
      role="dialog"
      aria-modal="true"
      aria-label="Register application"
    >
      <div
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-lg border border-slate-200 bg-white p-6 shadow-xl dark:border-[#233a63] dark:bg-[#0b162c]"
        onClick={(e) => e.stopPropagation()}
      >
        {createdResult ? (
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <KeyRound className="h-5 w-5 text-blue-500" />
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    Application Registered — Save Your Secret Credentials
                  </h2>
                </div>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  <strong>{createdResult.application.name}</strong> (
                  <code>{createdResult.application.publicAppId}</code>) is ready.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2.5 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Secret API keys are displayed <strong>only once</strong>. Store them securely in
                your environment variables now—Adminex hashes secrets at rest and cannot show them
                again.
              </span>
            </div>

            <div className="space-y-3">
              {createdResult.initialCredentials.map((cred) => (
                <div
                  key={cred.credentialId}
                  className="rounded-md border border-slate-200 bg-slate-50 p-3.5 text-xs dark:border-[#182949] dark:bg-[#060d1b]"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold capitalize text-slate-900 dark:text-white">
                      {cred.environmentName}
                    </span>
                    <Badge variant="accent">Active</Badge>
                  </div>

                  <div className="mt-2.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 dark:text-slate-400">Public Key:</span>
                      <div className="flex items-center gap-1.5">
                        <code className="rounded bg-white px-2 py-0.5 text-[11px] text-slate-800 dark:bg-[#0b162c] dark:text-slate-200">
                          {cred.publicKey}
                        </code>
                        <button
                          type="button"
                          onClick={() => void handleCopy(cred.publicKey, `pk-${cred.credentialId}`)}
                          className="cursor-pointer rounded p-1 text-slate-500 hover:bg-slate-200 dark:hover:bg-[#10203d]"
                          title="Copy public key"
                        >
                          {copiedKey === `pk-${cred.credentialId}` ? (
                            <Check className="h-3.5 w-3.5 text-emerald-500" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 dark:text-slate-400">Secret Key:</span>
                      <div className="flex items-center gap-1.5">
                        <code className="max-w-[320px] truncate rounded bg-white px-2 py-0.5 text-[11px] text-emerald-700 dark:bg-[#0b162c] dark:text-emerald-300">
                          {cred.secretKey}
                        </code>
                        <button
                          type="button"
                          onClick={() => void handleCopy(cred.secretKey, `sk-${cred.credentialId}`)}
                          className="cursor-pointer rounded p-1 text-slate-500 hover:bg-slate-200 dark:hover:bg-[#10203d]"
                          title="Copy secret key"
                        >
                          {copiedKey === `sk-${cred.credentialId}` ? (
                            <Check className="h-3.5 w-3.5 text-emerald-500" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex justify-end pt-2">
              <Button variant="primary" size="sm" onClick={resetAndClose}>
                I Have Saved My Credentials
              </Button>
            </div>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Register Application
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Create an application record with isolated environments and API credentials.
                </p>
              </div>
              <button
                type="button"
                onClick={resetAndClose}
                className="cursor-pointer rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-[#10203d]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              {error ? (
                <div className="flex items-start gap-2 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              ) : null}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Application name *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. FinFlow Core API"
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:outline-none dark:border-[#233a63] dark:bg-[#071124] dark:text-white"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Application type *
                  </label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as ApplicationType)}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-[#233a63] dark:bg-[#071124] dark:text-white"
                  >
                    {APP_TYPE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Description
                </label>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Brief summary of what this application handles..."
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:outline-none dark:border-[#233a63] dark:bg-[#071124] dark:text-white"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Application URL <span className="text-slate-400">(optional)</span>
                  </label>
                  <input
                    type="url"
                    value={appUrl}
                    onChange={(e) => setAppUrl(e.target.value)}
                    placeholder="https://app.example.com"
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:outline-none dark:border-[#233a63] dark:bg-[#071124] dark:text-white"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Version
                  </label>
                  <input
                    type="text"
                    maxLength={32}
                    value={version}
                    onChange={(e) => setVersion(e.target.value)}
                    placeholder="1.0.0"
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:outline-none dark:border-[#233a63] dark:bg-[#071124] dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Technology stack <span className="text-slate-400">(comma-separated)</span>
                  </label>
                  <input
                    type="text"
                    value={techStackInput}
                    onChange={(e) => setTechStackInput(e.target.value)}
                    placeholder="React, Node.js, MongoDB"
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:outline-none dark:border-[#233a63] dark:bg-[#071124] dark:text-white"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Logo URL <span className="text-slate-400">(optional)</span>
                  </label>
                  <input
                    type="url"
                    value={logoUrl}
                    onChange={(e) => setLogoUrl(e.target.value)}
                    placeholder="https://example.com/logo.png"
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:outline-none dark:border-[#233a63] dark:bg-[#071124] dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Provision environments
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {ALL_ENVIRONMENTS.map((envName) => {
                    const checked = environments.includes(envName);
                    return (
                      <button
                        key={envName}
                        type="button"
                        onClick={() => toggleEnvironment(envName)}
                        className={`cursor-pointer rounded-md border px-3 py-2 text-xs font-medium capitalize transition-colors ${
                          checked
                            ? "border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300"
                            : "border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-[#233a63] dark:text-slate-400 dark:hover:bg-[#10203d]"
                        }`}
                      >
                        {envName}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="secondary" size="sm" onClick={resetAndClose}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" size="sm" disabled={submitting}>
                  {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                  <span>{submitting ? "Registering..." : "Register Application"}</span>
                </Button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
