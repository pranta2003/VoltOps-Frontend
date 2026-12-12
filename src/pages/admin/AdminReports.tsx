import { useState, useEffect } from "react";
import { Layout } from "../../components/Layout";
import api from "../../api/axios";
import { RefreshCwIcon } from "../../components/Icons";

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

  const fetchReports = async () => {
    setIsLoading(true);
    try {
      const res = await api.get("/reports");
      const raw = res.data?.reports ?? res.data?.data ?? (Array.isArray(res.data) ? res.data : []);
      setReports(Array.isArray(raw) ? raw : []);
    } catch {
      setReports([]);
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
    try {
      await api.patch(`/reports/${id}/action`, payload);
      await fetchReports();
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <Layout
      title="Reports"
      action={
        <button
          type="button"
          onClick={fetchReports}
          className="p-1.5 rounded-lg border border-slate-300 dark:border-white/10 bg-white dark:bg-zinc-900 text-slate-700 dark:text-zinc-300"
          title="Refresh"
        >
          <RefreshCwIcon size={15} />
        </button>
      }
    >
      <div className="pb-24">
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
                  reports.map((r) => (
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
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-800 dark:bg-zinc-800 dark:text-zinc-200">
                          {r.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {r.targetActive !== false && (
                            <button
                              type="button"
                              disabled={processingId === r.id}
                              onClick={() => handleAction(r.id, { status: "RESOLVED", deactivateTarget: true })}
                              className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-semibold hover:bg-rose-700 disabled:opacity-50"
                            >
                              Deactivate
                            </button>
                          )}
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
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </Layout>
  );
}
