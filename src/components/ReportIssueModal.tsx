import { useState, useEffect, FormEvent } from "react";
import api from "../api/axios";
import { XIcon, AlertTriangleIcon } from "./Icons";

interface StaffOption {
  id: string;
  name: string;
  role: string;
}

interface ReportIssueModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const REPORT_CATEGORIES = [
  "Unprofessional Conduct",
  "Delayed Response / No-Show",
  "Safety Violation",
  "Billing / Overcharge Concern",
  "Other Operational Issue",
];

export function ReportIssueModal({ isOpen, onClose }: ReportIssueModalProps) {
  const [staffList, setStaffList] = useState<StaffOption[]>([]);
  const [targetUserId, setTargetUserId] = useState("");
  const [category, setCategory] = useState(REPORT_CATEGORIES[0]);
  const [description, setDescription] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setSuccess(false);
    setError(null);
    api
      .get("/technicians")
      .then((res) => {
        const raw = res.data?.data ?? res.data?.technicians ?? res.data;
        if (Array.isArray(raw)) {
          setStaffList(
            raw.map((t: any) => ({
              id: String(t.userId || t.id),
              name: t.name || "Staff Member",
              role: t.role || "TECHNICIAN",
            }))
          );
        }
      })
      .catch(() => {
        setStaffList([]);
      });
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!description.trim()) {
      setError("Please describe the issue.");
      return;
    }
    setIsSubmitting(true);
    setError(null);
    try {
      await api.post("/reports", {
        targetUserId: targetUserId || undefined,
        category,
        description: description.trim(),
      });
      setSuccess(true);
      setDescription("");
      setTimeout(() => {
        onClose();
      }, 1500);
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
              Report Issue / Staff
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
            Report submitted to Admin for review.
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3 text-xs">
            {error && (
              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 dark:bg-rose-500/10 dark:border-rose-500/20 dark:text-rose-300">
                {error}
              </div>
            )}
            <div>
              <label className="block font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                Staff Member (Dispatcher / Technician)
              </label>
              <select
                value={targetUserId}
                onChange={(e) => setTargetUserId(e.target.value)}
                className="w-full p-2 rounded-lg border border-slate-300 dark:border-white/10 bg-white dark:bg-zinc-950 text-slate-950 dark:text-zinc-50"
              >
                <option value="">General / Unspecified Staff</option>
                {staffList.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.role})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                Reason Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full p-2 rounded-lg border border-slate-300 dark:border-white/10 bg-white dark:bg-zinc-950 text-slate-950 dark:text-zinc-50"
              >
                {REPORT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                Description *
              </label>
              <textarea
                rows={3}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Provide details of the incident..."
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
