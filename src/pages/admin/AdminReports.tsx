import { useState, useEffect } from "react";
import { Layout } from "../../components/Layout";
import api from "../../api/axios";
import { extractApiErrorMessage } from "../../utils/apiError";
import { AlertTriangleIcon, CheckCircleIcon, RefreshCwIcon } from "../../components/Icons";

interface StaffReport {
  id: string;
  reporterName?: string;
  reporterRole?: string;
  targetName?: string;
  targetRole?: string;
  targetActive?: boolean;
  description: string;
  status: string;
}

export function AdminReports() {
  const [reports, setReports] = useState<StaffReport[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const fetchReports = async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const res = await api.get("/reports");
      const raw = res.data?.reports ?? res.data?.data ?? (Array.isArray(res.data) ? res.data : []);
      setReports(Array.isArray(raw) ? raw : []);
    } catch (err: unknown) {
      setErrorMessage(extractApiErrorMessage(err, "Failed to load reports."));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchReports();
  }, []);

  const handleAction = async (
    id: string,
    payload: { status: "RESOLVED" | "DISMISSED"; deactivateTarget?: boolean }
  ) => {
    setProcessingId(id);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const res = await api.patch(`/reports/${id}/action`, payload);
      const updated = res.data?.report ?? res.data?.data;

      setReports((prev) =>
        prev.map((row) =>
          row.id === id
            ? {
                ...row,
                ...(updated && typeof updated === "object" ? updated : {}),
                status: updated?.status || payload.status,
                targetActive:
                  updated?.targetActive !== undefined
                    ? updated.targetActive
                    : payload.deactivateTarget
                    ? false
                    : row.targetActive,
              }
            : row
        )
      );

      setSuccessMessage(
        payload.deactivateTarget
          ? "Reported account deactivated and report resolved."
          : payload.status === "RESOLVED"
          ? "Report marked as resolved."
          : "Report dismissed."
      );
      await fetchReports();
      setTimeout(() => setSuccessMessage(null), 4000);
    } catch (err: unknown) {
      setErrorMessage(extractApiErrorMessage(err, "Failed to update report status."));
    } finally {
      setProcessingId(null);
    }
  };

  const getStatusBadge = (status: string) => {
    const normalized = String(status || "").toUpperCase();
    if (normalized === "RESOLVED") {
      return "bg-emerald-50 text-emerald-800 border border-emerald-300 dark:bg-emerald-500/10 dark:text-emerald-300 dark:border-emerald-500/20";
    }
    if (normalized === "DISMISSED") {
      return "bg-slate-100 text-slate-600 border border-slate-300 dark:bg-zinc-800 dark:text-zinc-400 dark:border-white/10";
    }
    return "bg-amber-50 text-amber-800 border border-amber-300 dark:bg-amber-500/10 dark:text-amber-300 dark:border-amber-500/20";
  };

  return (
    <Layout
      title="Reports"
      action={
        <button
          type="button"
          onClick={fetchReports}
          disabled={isLoading}
          className="p-1.5 rounded-lg border border-slate-300 dark:border-white/10 bg-white dark:bg-zinc-900 text-slate-700 dark:text-zinc-300 disabled:opacity-50"
          title="Refresh"
          aria-label="Refresh reports"
        >
          <RefreshCwIcon size={15} className={isLoading ? "animate-spin" : ""} />
        </button>
      }
    >
      <div className="space-y-4 pb-24">
        {successMessage && (
          <div className="p-3 rounded-xl border border-emerald-300 bg-emerald-50 text-xs font-bold text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300 flex items-center gap-2 shadow-xs">
            <CheckCircleIcon size={14} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{successMessage}</span>
          </div>
        )}

        {errorMessage && (
          <div className="p-3 rounded-xl border border-rose-300 bg-rose-50 text-xs text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300 flex items-center justify-between gap-2 shadow-xs">
            <div className="flex items-center gap-2">
              <AlertTriangleIcon size={14} className="text-rose-600 dark:text-rose-400 shrink-0" />
              <span className="font-medium">{errorMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              className="text-xs font-bold underline hover:no-underline shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        <div className="rounded-xl border border-slate-300 dark:border-white/10 bg-white dark:bg-zinc-900 overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-zinc-950 text-slate-700 dark:text-zinc-300 uppercase tracking-wider text-[11px]">
                  <th className="py-3 px-4">From</th>
                  <th className="py-3 px-4">Reported</th>
                  <th className="py-3 px-4">Report</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-white/5">
                {isLoading ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-500">
                      Loading...
                    </td>
                  </tr>
                ) : reports.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-500">
                      No reports found.
                    </td>
                  </tr>
                ) : (
                  reports.map((r) => {
                    const normalizedStatus = String(r.status || "").toUpperCase();
                    const isClosed = normalizedStatus === "RESOLVED" || normalizedStatus === "DISMISSED";

                    return (
                      <tr key={r.id} className="hover:bg-slate-50/80 dark:hover:bg-zinc-800/40">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-950 dark:text-zinc-50">
                            {r.reporterName || "User"}
                          </div>
                          <div className="text-[10px] text-slate-500">{r.reporterRole || "USER"}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-950 dark:text-zinc-50">
                            {r.targetName || "Staff"}
                          </div>
                          <div className="text-[10px] text-slate-500">{r.targetRole || "STAFF"}</div>
                        </td>
                        <td className="py-3 px-4 max-w-xs text-slate-700 dark:text-zinc-300">{r.description}</td>
                        <td className="py-3 px-4">
                          <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${getStatusBadge(r.status)}`}>
                            {r.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {r.targetActive === false ? (
                              <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-slate-100 text-slate-500 border border-slate-200 dark:bg-zinc-800 dark:text-zinc-400 dark:border-white/10">
                                Deactivated
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={processingId === r.id}
                                onClick={() => handleAction(r.id, { status: "RESOLVED", deactivateTarget: true })}
                                className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-semibold hover:bg-rose-700 disabled:opacity-50"
                              >
                                Deactivate
                              </button>
                            )}

                            {isClosed ? (
                              <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-100 text-slate-500 dark:bg-zinc-800 dark:text-zinc-400">
                                Closed
                              </span>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  disabled={processingId === r.id}
                                  onClick={() => handleAction(r.id, { status: "RESOLVED" })}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-semibold hover:bg-emerald-700 disabled:opacity-50"
                                >
                                  Resolve
                                </button>
                                <button
                                  type="button"
                                  disabled={processingId === r.id}
                                  onClick={() => handleAction(r.id, { status: "DISMISSED" })}
                                  className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-white/10 text-slate-700 dark:text-zinc-300 font-semibold disabled:opacity-50"
                                >
                                  Dismiss
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </Layout>
  );
}
