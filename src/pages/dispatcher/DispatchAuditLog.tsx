import { useState, useEffect, useCallback, useId, useMemo } from "react";
import { Layout } from "../../components/Layout";
import { dispatcherService } from "../../services/dispatcherService";
import { DispatchEventLog } from "../../types/dispatcher";
import { extractApiErrorMessage } from "../../utils/apiError";
import {
  filterAuditNoise,
  formatAuditActionLabel,
  formatAuditTimestamp,
  getAuditActionBadgeClass,
  getAuditSeverityBadgeClass,
  resolveAuditActor,
  resolveAuditSummary,
  resolveAuditTarget,
} from "../../utils/auditLog";
import {
  SearchIcon,
  XIcon,
  RefreshCwIcon,
  DownloadIcon,
  AlertTriangleIcon,
  ChevronDownIcon,
  EyeIcon,
} from "../../components/Icons";

export function DispatchAuditLog() {
  const [events, setEvents] = useState<DispatchEventLog[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isOffline, setIsOffline] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedAction, setSelectedAction] = useState<string>("ALL");
  const [selectedSeverity, setSelectedSeverity] = useState<string>("ALL");
  const [inspectEvent, setInspectEvent] = useState<DispatchEventLog | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const inspectModalHeadingId = useId();

  const fetchEvents = useCallback(async () => {
    try {
      setIsLoading(true);
      const res = await dispatcherService.getDispatchEvents();
      setEvents(filterAuditNoise(res.data || []));
      setIsOffline(res.isOffline);
      setErrorMessage(null);
    } catch (err: unknown) {
      setErrorMessage(extractApiErrorMessage(err, "Failed to retrieve dispatch audit events."));
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchEvents();
  }, [fetchEvents]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && inspectEvent) {
        setInspectEvent(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [inspectEvent]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await fetchEvents();
  };

  const handleCopyId = (id: string) => {
    navigator.clipboard.writeText(id);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleExportJson = () => {
    const payload = {
      exportTimestamp: new Date().toISOString(),
      source: "VoltOps Dispatcher Operations Audit Trail",
      recordCount: filteredEvents.length,
      records: filteredEvents,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `voltops-dispatch-audit-${new Date().toISOString().split("T")[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const visibleEvents = useMemo(() => filterAuditNoise(events), [events]);

  const availableActions = useMemo(() => {
    const defaults = [
      "ORDER_CREATED",
      "TECH_DISPATCHED",
      "STATUS_CHANGED",
      "REQUEST_REVIEWED",
      "CANCELLED",
    ];
    const seen = new Set<string>(defaults);
    for (const ev of visibleEvents) {
      if (ev.action) seen.add(ev.action);
    }
    return Array.from(seen);
  }, [visibleEvents]);

  const filteredEvents = useMemo(() => {
    return visibleEvents.filter((ev) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const actor = resolveAuditActor(ev).toLowerCase();
        const target = resolveAuditTarget(ev).toLowerCase();
        const summary = resolveAuditSummary(ev).toLowerCase();
        const friendlyAction = formatAuditActionLabel(ev.action).toLowerCase();
        const match =
          ev.id.toLowerCase().includes(q) ||
          actor.includes(q) ||
          target.includes(q) ||
          summary.includes(q) ||
          ev.action.toLowerCase().includes(q) ||
          friendlyAction.includes(q);
        if (!match) return false;
      }

      if (selectedAction !== "ALL" && ev.action !== selectedAction) {
        return false;
      }

      if (selectedSeverity !== "ALL" && ev.severity !== selectedSeverity) {
        return false;
      }

      return true;
    });
  }, [visibleEvents, searchQuery, selectedAction, selectedSeverity]);

  const inspectActor = inspectEvent ? resolveAuditActor(inspectEvent) : "";
  const inspectTarget = inspectEvent ? resolveAuditTarget(inspectEvent) : "";
  const inspectSummary = inspectEvent ? resolveAuditSummary(inspectEvent) : "";

  return (
    <Layout
      title="Audit Log"
      action={
        <div className="flex items-center gap-2">
          {!isOffline && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20">
              Live API
            </span>
          )}

          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-300 dark:border-white/10 bg-white dark:bg-zinc-900 text-slate-700 dark:text-zinc-300 hover:text-slate-950 dark:hover:text-zinc-50 hover:border-slate-400 dark:hover:border-white/20 active:scale-95 transition-all shadow-xs"
          >
            <DownloadIcon size={13} />
            <span>Export JSON</span>
          </button>

          <button
            type="button"
            onClick={handleRefresh}
            disabled={isRefreshing}
            aria-label="Refresh audit events"
            className="p-1.5 rounded-lg border border-slate-300 dark:border-white/10 bg-white dark:bg-zinc-900 text-slate-700 dark:text-zinc-300 hover:text-slate-950 dark:hover:text-zinc-50 hover:border-slate-400 dark:hover:border-white/20 active:scale-95 transition-all disabled:opacity-50"
          >
            <RefreshCwIcon size={15} className={isRefreshing ? "animate-spin text-emerald-500" : ""} />
          </button>
        </div>
      }
    >
      <div className="space-y-4 pb-24">
        {errorMessage && (
          <div className="p-3 rounded-xl border border-rose-300 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/20 flex items-center justify-between text-xs text-rose-900 dark:text-rose-300">
            <div className="flex items-center gap-2">
              <AlertTriangleIcon size={15} className="text-rose-500 shrink-0" />
              <span>{errorMessage}</span>
            </div>
            <button
              type="button"
              onClick={handleRefresh}
              className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-semibold hover:bg-rose-700 active:scale-95 transition-all text-xs"
            >
              Retry
            </button>
          </div>
        )}

        {/* Filter Toolbar */}
        <div className="bg-white border border-slate-300 border-l-4 border-l-emerald-500 rounded-xl p-3.5 shadow-md dark:bg-zinc-900 dark:border-white/5 dark:border-l-white/5 dark:shadow-none">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <SearchIcon
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-zinc-400 pointer-events-none"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search audit log"
                aria-label="Search audit events"
                className="w-full text-xs pl-9 pr-8 py-2 rounded-lg bg-slate-100/80 border border-slate-300 text-slate-950 placeholder:text-slate-500 focus:bg-white focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20 dark:bg-zinc-950 dark:border-white/10 dark:text-zinc-50 dark:placeholder:text-zinc-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-950 dark:text-zinc-400 dark:hover:text-zinc-100 p-0.5"
                >
                  <XIcon size={13} />
                </button>
              )}
            </div>

            <div className="relative">
              <select
                value={selectedAction}
                onChange={(e) => setSelectedAction(e.target.value)}
                aria-label="Filter by event action"
                className="text-xs py-2 pl-3 pr-8 rounded-lg bg-slate-100/80 border border-slate-300 text-slate-950 font-medium focus:bg-white focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20 dark:bg-zinc-950 dark:border-white/10 dark:text-zinc-50 appearance-none"
              >
                <option value="ALL">All actions</option>
                {availableActions.map((act) => (
                  <option key={act} value={act}>
                    {formatAuditActionLabel(act)}
                  </option>
                ))}
              </select>
              <ChevronDownIcon
                size={13}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 dark:text-zinc-400 pointer-events-none"
              />
            </div>

            <div className="relative">
              <select
                value={selectedSeverity}
                onChange={(e) => setSelectedSeverity(e.target.value)}
                aria-label="Filter by severity"
                className="text-xs py-2 pl-3 pr-8 rounded-lg bg-slate-100/80 border border-slate-300 text-slate-950 font-medium focus:bg-white focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20 dark:bg-zinc-950 dark:border-white/10 dark:text-zinc-50 appearance-none"
              >
                <option value="ALL">All severities</option>
                <option value="CRITICAL">Critical</option>
                <option value="WARNING">Warning</option>
                <option value="INFO">Info</option>
              </select>
              <ChevronDownIcon
                size={13}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 dark:text-zinc-400 pointer-events-none"
              />
            </div>
          </div>
        </div>

        {/* Clean Scannable Event List */}
        {isLoading ? (
          <div className="p-8 text-center text-xs text-slate-600 dark:text-zinc-400 bg-white dark:bg-zinc-900 rounded-xl border border-slate-300 dark:border-white/10 shadow-md">
            Loading audit events...
          </div>
        ) : filteredEvents.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-600 dark:text-zinc-400 bg-white dark:bg-zinc-900 rounded-xl border border-slate-300 dark:border-white/10 shadow-md">
            No audit events match current filters.
          </div>
        ) : (
          <div className="bg-white border border-slate-300 border-t-4 border-t-emerald-500 rounded-xl shadow-md overflow-hidden dark:bg-zinc-900 dark:border-white/5 dark:border-t-white/5 dark:shadow-none divide-y divide-slate-200 dark:divide-white/5">
            {filteredEvents.map((ev) => {
              const actor = resolveAuditActor(ev);
              const target = resolveAuditTarget(ev);
              const summary = resolveAuditSummary(ev);
              const formattedTime = formatAuditTimestamp(ev.timestamp || ev.createdAt);
              const actionLabel = formatAuditActionLabel(ev.action);

              return (
                <div
                  key={ev.id}
                  onClick={() => setInspectEvent(ev)}
                  className="px-4 py-3 odd:bg-white even:bg-slate-50/70 hover:bg-emerald-50/40 dark:odd:bg-zinc-900 dark:even:bg-zinc-900 dark:hover:bg-zinc-800/40 transition-colors cursor-pointer text-xs"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="tabular-nums text-[11px] text-slate-500 dark:text-zinc-400 font-medium shrink-0">
                          {formattedTime}
                        </span>
                        <span className="text-slate-300 dark:text-zinc-700" aria-hidden="true">·</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border shrink-0 ${getAuditActionBadgeClass(
                            ev.action,
                            ev.severity
                          )}`}
                        >
                          {actionLabel}
                        </span>
                        {(actor || target) && (
                          <>
                            <span className="text-slate-300 dark:text-zinc-700" aria-hidden="true">·</span>
                            <span className="text-xs text-slate-800 dark:text-zinc-200 truncate">
                              {actor && <span className="font-semibold text-slate-950 dark:text-zinc-50">{actor}</span>}
                              {actor && target && (
                                <span className="mx-1.5 text-slate-400 dark:text-zinc-500">→</span>
                              )}
                              {target && (
                                <span className="font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                                  {target}
                                </span>
                              )}
                            </span>
                          </>
                        )}
                      </div>

                      {summary && (
                        <p className="text-xs text-slate-600 dark:text-zinc-400 truncate">
                          {summary}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setInspectEvent(ev);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border border-slate-300 dark:border-white/10 bg-white dark:bg-zinc-800 text-slate-700 dark:text-zinc-200 hover:text-slate-950 dark:hover:text-zinc-50 hover:bg-slate-100 dark:hover:bg-zinc-700 transition-all shrink-0"
                    >
                      <EyeIcon size={12} />
                      <span>View</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Slide-Over Event Detail Drawer */}
      {inspectEvent && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby={inspectModalHeadingId}
          className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs animate-fade-in"
        >
          <div className="w-full max-w-md h-full bg-white dark:bg-zinc-900 border-l border-slate-300 dark:border-white/10 shadow-2xl flex flex-col justify-between overflow-y-auto">
            {/* Header */}
            <div className="p-4 border-b border-slate-200 dark:border-white/10 flex items-start justify-between gap-3">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 block">
                  Audit Event
                </span>
                <h3 id={inspectModalHeadingId} className="text-base font-bold text-slate-950 dark:text-zinc-50 mt-0.5">
                  {formatAuditActionLabel(inspectEvent.action)}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5">
                  {formatAuditTimestamp(inspectEvent.timestamp || inspectEvent.createdAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectEvent(null)}
                aria-label="Close drawer"
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-950 hover:bg-slate-100 dark:text-zinc-400 dark:hover:text-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              >
                <XIcon size={16} />
              </button>
            </div>

            {/* Content */}
            <div className="p-4 space-y-3.5 flex-1 text-xs">
              <div className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-white/5 bg-slate-50 dark:bg-zinc-950">
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${getAuditActionBadgeClass(
                    inspectEvent.action,
                    inspectEvent.severity
                  )}`}
                >
                  {formatAuditActionLabel(inspectEvent.action)}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${getAuditSeverityBadgeClass(
                    inspectEvent.severity
                  )}`}
                >
                  {inspectEvent.severity}
                </span>
              </div>

              {(inspectActor || inspectTarget || inspectSummary) && (
                <div className="p-3.5 rounded-xl border border-slate-200 dark:border-white/5 bg-slate-50 dark:bg-zinc-950 space-y-3 text-xs">
                  {inspectActor && (
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400 block">
                        Actor
                      </span>
                      <span className="font-semibold text-slate-950 dark:text-zinc-50 mt-0.5 block">
                        {inspectActor}
                      </span>
                    </div>
                  )}

                  {inspectTarget && (
                    <div className={inspectActor ? "pt-2.5 border-t border-slate-200 dark:border-white/5" : ""}>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400 block">
                        Target
                      </span>
                      <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 mt-0.5 block">
                        {inspectTarget}
                      </span>
                    </div>
                  )}

                  {inspectSummary && (
                    <div className={inspectActor || inspectTarget ? "pt-2.5 border-t border-slate-200 dark:border-white/5" : ""}>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400 block">
                        Summary
                      </span>
                      <p className="text-slate-700 dark:text-zinc-300 mt-0.5 leading-relaxed">
                        {inspectSummary}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="p-4 border-t border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-zinc-950 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono text-slate-400 dark:text-zinc-500 truncate" title={inspectEvent.id}>
                  {inspectEvent.id}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopyId(inspectEvent.id)}
                  className="px-2.5 py-1 rounded-md text-[11px] font-semibold border border-slate-300 dark:border-white/10 text-slate-700 dark:text-zinc-300 hover:text-slate-950 dark:hover:text-zinc-50 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors shrink-0"
                >
                  {copiedId === inspectEvent.id ? "✓ Copied" : "Copy Event ID"}
                </button>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setInspectEvent(null)}
                  className="px-3.5 py-1.5 rounded-lg text-xs font-semibold border border-slate-300 dark:border-white/10 text-slate-700 dark:text-zinc-300 hover:text-slate-950 dark:hover:text-zinc-50"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}
