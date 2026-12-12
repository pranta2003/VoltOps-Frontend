import { useState, useEffect } from "react";
import { Layout } from "../../components/Layout";
import api from "../../api/axios";
import { RefreshCwIcon, CheckCircleIcon, XIcon } from "../../components/Icons";

interface LeaveItem {
  id: string;
  technicianId?: string;
  technicianName?: string;
  trade?: string;
  leaveType: string;
  startDate: string;
  endDate: string;
  reason: string;
  status: string;
  attachmentUrl?: string;
  attachmentName?: string;
  decisionNote?: string;
}

export function LeaveApprovals() {
  const [leaves, setLeaves] = useState<LeaveItem[]>([]);
  const [filter, setFilter] = useState<"PENDING" | "ALL">("PENDING");
  const [isLoading, setIsLoading] = useState(true);
  const [previewDoc, setPreviewDoc] = useState<{ url: string; name?: string } | null>(null);
  const [decisionNote, setDecisionNote] = useState<Record<string, string>>({});
  const [processingId, setProcessingId] = useState<string | null>(null);

  const fetchLeaves = async () => {
    setIsLoading(true);
    try {
      const res = await api.get("/leave-requests");
      const raw = res.data?.leaveRequests ?? res.data?.data ?? (Array.isArray(res.data) ? res.data : []);
      setLeaves(Array.isArray(raw) ? raw : []);
    } catch {
      setLeaves([]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchLeaves();
  }, []);

  const handleDecision = async (id: string, status: "APPROVED" | "REJECTED") => {
    setProcessingId(id);
    try {
      await api.patch(`/leave-requests/${id}/decision`, {
        status,
        note: decisionNote[id]?.trim() || undefined,
      });
      await fetchLeaves();
    } finally {
      setProcessingId(null);
    }
  };

  const filtered = filter === "PENDING" ? leaves.filter((l) => l.status === "PENDING") : leaves;

  return (
    <Layout
      title="Leave Requests"
      action={
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-300 dark:border-white/10 bg-white dark:bg-zinc-900 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setFilter("PENDING")}
              className={`px-2.5 py-1 rounded-md font-semibold ${
                filter === "PENDING" ? "bg-emerald-600 text-white" : "text-slate-600 dark:text-zinc-300"
              }`}
            >
              Pending
            </button>
            <button
              type="button"
              onClick={() => setFilter("ALL")}
              className={`px-2.5 py-1 rounded-md font-semibold ${
                filter === "ALL" ? "bg-emerald-600 text-white" : "text-slate-600 dark:text-zinc-300"
              }`}
            >
              All
            </button>
          </div>
          <button
            type="button"
            onClick={fetchLeaves}
            className="p-1.5 rounded-lg border border-slate-300 dark:border-white/10 bg-white dark:bg-zinc-900 text-slate-700 dark:text-zinc-300"
            title="Refresh"
          >
            <RefreshCwIcon size={15} />
          </button>
        </div>
      }
    >
      <div className="space-y-4 pb-24">
        <div className="rounded-xl border border-slate-300 dark:border-white/10 bg-white dark:bg-zinc-900 overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-zinc-950 text-slate-700 dark:text-zinc-300 uppercase tracking-wider text-[11px]">
                  <th className="py-3 px-4">Technician</th>
                  <th className="py-3 px-4">Dates</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Reason</th>
                  <th className="py-3 px-4">Report</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Decision</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-white/5">
                {isLoading ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-500">
                      Loading leave requests...
                    </td>
                  </tr>
                ) : filtered.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-500">
                      No {filter === "PENDING" ? "pending " : ""}leave requests found.
                    </td>
                  </tr>
                ) : (
                  filtered.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/80 dark:hover:bg-zinc-800/40">
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-950 dark:text-zinc-50">
                          {item.technicianName || "Technician"}
                        </div>
                        {item.trade && (
                          <div className="text-[11px] text-slate-500 dark:text-zinc-400">{item.trade}</div>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono whitespace-nowrap text-slate-700 dark:text-zinc-300">
                        {item.startDate} → {item.endDate}
                      </td>
                      <td className="py-3 px-4 font-semibold">{item.leaveType}</td>
                      <td className="py-3 px-4 max-w-xs">
                        <p className="text-slate-800 dark:text-zinc-200">{item.reason}</p>
                      </td>
                      <td className="py-3 px-4">
                        {(item.attachmentUrl || (item as any).attachmentData) ? (
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewDoc({
                                url: (item as any).attachmentData || item.attachmentUrl!,
                                name: item.attachmentName,
                              })
                            }
                            className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:border-emerald-500/20 font-semibold hover:underline"
                          >
                            View / Download Report
                          </button>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-800 dark:bg-zinc-800 dark:text-zinc-200">
                          {item.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        {item.status === "PENDING" ? (
                          <div className="flex items-center justify-end gap-1.5">
                            <input
                              type="text"
                              placeholder="Optional note"
                              value={decisionNote[item.id] || ""}
                              onChange={(e) =>
                                setDecisionNote((prev) => ({ ...prev, [item.id]: e.target.value }))
                              }
                              className="w-28 px-2 py-1 rounded border border-slate-300 dark:border-white/10 bg-white dark:bg-zinc-950 text-[11px]"
                            />
                            <button
                              type="button"
                              disabled={processingId === item.id}
                              onClick={() => handleDecision(item.id, "APPROVED")}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-semibold hover:bg-emerald-700 disabled:opacity-50 inline-flex items-center gap-1"
                            >
                              <CheckCircleIcon size={12} /> Approve
                            </button>
                            <button
                              type="button"
                              disabled={processingId === item.id}
                              onClick={() => handleDecision(item.id, "REJECTED")}
                              className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-semibold hover:bg-rose-700 disabled:opacity-50 inline-flex items-center gap-1"
                            >
                              <XIcon size={12} /> Reject
                            </button>
                          </div>
                        ) : (
                          <span className="text-slate-400 text-[11px]">Reviewed</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {previewDoc && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-slate-900 p-4 shadow-2xl space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/10 pb-2">
              <span className="font-bold text-sm text-slate-950 dark:text-zinc-50">
                {previewDoc.name || "Supporting Document"}
              </span>
              <div className="flex items-center gap-2">
                <a
                  href={previewDoc.url}
                  download={previewDoc.name || "leave-report"}
                  className="px-3 py-1 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                >
                  Download
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewDoc(null)}
                  className="p-1 text-slate-500 hover:text-slate-900 dark:text-zinc-400"
                >
                  <XIcon size={16} />
                </button>
              </div>
            </div>
            {previewDoc.url.startsWith("data:image/") ? (
              <img src={previewDoc.url} alt="Supporting report" className="max-h-[70vh] mx-auto rounded-lg" />
            ) : (
              <iframe src={previewDoc.url} title="Supporting report" className="w-full h-[70vh] rounded-lg border" />
            )}
          </div>
        </div>
      )}
    </Layout>
  );
}
