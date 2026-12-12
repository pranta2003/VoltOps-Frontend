import { useState, FormEvent } from "react";
import api from "../api/axios";
import { useAuth } from "../context/AuthContext";
import { XIcon, AlertTriangleIcon } from "./Icons";

interface ReportIssueModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function ReportIssueModal({ isOpen, onClose }: ReportIssueModalProps) {
  const { user } = useAuth();
  const role = user?.role || "CUSTOMER";
  const isDispatcher = role === "DISPATCHER";

  const [targetRole, setTargetRole] = useState<"CUSTOMER" | "TECHNICIAN" | "DISPATCHER">(
    isDispatcher ? "TECHNICIAN" : "DISPATCHER"
  );
  const [targetName, setTargetName] = useState("");
  const [description, setDescription] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!targetName.trim() || !description.trim()) {
      setError("Please fill in all required fields.");
      return;
    }
    setIsSubmitting(true);
    setError(null);
    try {
      await api.post("/reports", {
        targetRole: isDispatcher ? targetRole : "DISPATCHER",
        targetName: targetName.trim(),
        description: description.trim(),
      });
      setSuccess(true);
      setTargetName("");
      setDescription("");
      setTimeout(() => {
        setSuccess(false);
        onClose();
      }, 1200);
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || "Failed to submit report.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[9999] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-slate-900 p-5 shadow-2xl space-y-4">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/10 pb-3">
          <div className="flex items-center gap-2">
            <AlertTriangleIcon size={16} className="text-amber-500" />
            <h3 className="font-heading font-bold text-sm text-slate-950 dark:text-zinc-50">
              {isDispatcher ? "Report Issue / Staff" : "Report Dispatcher"}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-500 hover:text-slate-900 dark:text-zinc-400"
          >
            <XIcon size={16} />
          </button>
        </div>

        {success ? (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 dark:bg-emerald-500/10 dark:border-emerald-500/20 dark:text-emerald-300 text-xs font-semibold text-center">
            Report submitted to Admin.
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3 text-xs">
            {error && (
              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 dark:bg-rose-500/10 dark:border-rose-500/20 dark:text-rose-300">
                {error}
              </div>
            )}

            {isDispatcher && (
              <div>
                <label className="block font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                  Report Against
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(["CUSTOMER", "TECHNICIAN"] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setTargetRole(r)}
                      className={`py-1.5 rounded-lg border font-semibold ${
                        targetRole === r
                          ? "border-emerald-600 bg-emerald-50 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300"
                          : "border-slate-200 dark:border-white/10 text-slate-700 dark:text-zinc-300"
                      }`}
                    >
                      {r === "CUSTOMER" ? "Customer" : "Technician"}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div>
              <label className="block font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                {isDispatcher ? "Name *" : "Dispatcher Name *"}
              </label>
              <input
                type="text"
                required
                value={targetName}
                onChange={(e) => setTargetName(e.target.value)}
                placeholder={isDispatcher ? "Enter name..." : "Enter dispatcher name..."}
                className="w-full p-2 rounded-lg border border-slate-300 dark:border-white/10 bg-white dark:bg-zinc-950 text-slate-950 dark:text-zinc-50"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                Report Details *
              </label>
              <textarea
                rows={3}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the issue..."
                className="w-full p-2 rounded-lg border border-slate-300 dark:border-white/10 bg-white dark:bg-zinc-950 text-slate-950 dark:text-zinc-50"
              />
            </div>

            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-white/10 text-slate-700 dark:text-zinc-300 font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-4 py-1.5 rounded-lg bg-rose-600 text-white font-semibold hover:bg-rose-700 disabled:opacity-50"
              >
                {isSubmitting ? "Submitting..." : "Submit Report"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
