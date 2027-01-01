import { useId } from "react";
import { AlertTriangleIcon, XIcon } from "./Icons";

interface CompleteJobModalProps {
  workOrderCode: string;
  notes: string;
  onNotesChange: (value: string) => void;
  materialsUsed: string;
  onMaterialsUsedChange: (value: string) => void;
  extraPartsCost: string;
  onExtraPartsCostChange: (value: string) => void;
  error: string | null;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function CompleteJobModal({
  workOrderCode,
  notes,
  onNotesChange,
  materialsUsed,
  onMaterialsUsedChange,
  extraPartsCost,
  onExtraPartsCostChange,
  error,
  isSubmitting,
  onClose,
  onSubmit,
}: CompleteJobModalProps) {
  const headingId = useId();
  const costInputId = useId();

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={headingId}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-300 dark:border-white/10 bg-white dark:bg-zinc-900 p-5 shadow-2xl space-y-4">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/10 pb-3">
          <h3
            id={headingId}
            className="font-heading font-bold text-sm sm:text-base text-slate-950 dark:text-zinc-50"
          >
            Complete Job · {workOrderCode}
          </h3>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close completion form"
            className="p-1 rounded-lg text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-zinc-100"
          >
            <XIcon size={16} />
          </button>
        </div>

        {error && (
          <div className="p-2.5 rounded-xl border border-red-300 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 text-xs text-red-700 dark:text-red-400 flex items-center gap-2">
            <AlertTriangleIcon size={14} className="shrink-0 text-red-500" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={onSubmit} className="space-y-3.5 text-xs">
          <div>
            <label className="block font-semibold text-slate-800 dark:text-zinc-200 mb-1">
              Work Summary <span className="text-red-500">*</span>
            </label>
            <textarea
              rows={3}
              required
              value={notes}
              onChange={(e) => onNotesChange(e.target.value)}
              placeholder="What did you fix?"
              className="w-full text-xs p-2.5 rounded-lg border border-slate-300 dark:border-white/10 bg-slate-50 dark:bg-zinc-950 text-slate-950 dark:text-zinc-50 placeholder-slate-400 focus:bg-white dark:focus:bg-zinc-950 focus:outline-none focus:ring-1 focus:ring-emerald-500"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-800 dark:text-zinc-200 mb-1">
              Parts Used (optional)
            </label>
            <input
              type="text"
              value={materialsUsed}
              onChange={(e) => onMaterialsUsedChange(e.target.value)}
              placeholder="e.g. Seal kit"
              className="w-full text-xs p-2.5 rounded-lg border border-slate-300 dark:border-white/10 bg-slate-50 dark:bg-zinc-950 text-slate-950 dark:text-zinc-50 placeholder-slate-400 focus:bg-white dark:focus:bg-zinc-950 focus:outline-none focus:ring-1 focus:ring-emerald-500"
            />
          </div>

          <div>
            <label
              htmlFor={costInputId}
              className="block font-semibold text-slate-800 dark:text-zinc-200 mb-1"
            >
              Extra Parts Cost (৳)
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-xs font-semibold text-slate-500 dark:text-zinc-400">
                ৳
              </span>
              <input
                id={costInputId}
                type="number"
                min="0"
                step="1"
                inputMode="numeric"
                value={extraPartsCost}
                onChange={(e) => onExtraPartsCostChange(e.target.value)}
                placeholder="0"
                className="w-full text-xs py-2.5 pl-7 pr-3 rounded-lg border border-slate-300 dark:border-white/10 bg-slate-50 dark:bg-zinc-950 text-slate-950 dark:text-zinc-50 font-mono tabular-nums placeholder-slate-400 focus:bg-white dark:focus:bg-zinc-950 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-white/10">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-3.5 py-1.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-white/10 text-slate-700 dark:text-zinc-300 hover:text-slate-950 dark:hover:text-zinc-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-4 py-1.5 rounded-lg text-xs font-bold bg-[#10b981] text-[#06090e] hover:bg-[#34d399] transition-all shadow-sm disabled:opacity-50"
            >
              {isSubmitting ? "Submitting..." : "Submit"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
