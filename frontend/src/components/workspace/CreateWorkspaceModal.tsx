import { AlertCircle, Loader2, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useAuth } from "../../context/AuthContext";
import { ApiClientError } from "../../services/apiClient";
import { createWorkspace } from "../../services/workspaceService";
import type { WorkspaceType } from "../../types/api";
import { Button } from "../ui/Button";

interface CreateWorkspaceModalProps {
  open: boolean;
  onClose: () => void;
}

export function CreateWorkspaceModal({ open, onClose }: CreateWorkspaceModalProps) {
  const { refreshAuthContext, setActiveWorkspaceId } = useAuth();
  const [name, setName] = useState("");
  const [type, setType] = useState<WorkspaceType>("organization");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const workspace = await createWorkspace({ name, type });
      await refreshAuthContext();
      setActiveWorkspaceId(workspace.id);
      setName("");
      setType("organization");
      onClose();
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : "Failed to create workspace."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 px-4 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Create workspace"
    >
      <div
        className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-6 shadow-xl dark:border-[#233a63] dark:bg-[#0b162c]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Create Workspace
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="cursor-pointer rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-[#10203d]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Workspaces isolate applications, members, monitoring data, and audit trails.
        </p>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {error ? (
            <div className="flex items-start gap-2 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : null}

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Workspace name
            </label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Acme Production Ops"
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:outline-none dark:border-[#233a63] dark:bg-[#071124] dark:text-white"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Workspace type
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(["organization", "personal"] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setType(option)}
                  className={`cursor-pointer rounded-md border px-3 py-2 text-left text-xs transition-colors ${
                    type === option
                      ? "border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300"
                      : "border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-[#233a63] dark:text-slate-300 dark:hover:bg-[#10203d]"
                  }`}
                >
                  <div className="font-semibold capitalize">{option}</div>
                  <div className="mt-0.5 text-[11px] opacity-80">
                    {option === "organization" ? "Team & multi-member" : "Individual projects"}
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={submitting}>
              {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              <span>Create Workspace</span>
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
