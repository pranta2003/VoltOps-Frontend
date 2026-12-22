import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { Layout } from "../../components/Layout";
import {
  SystemAuditEvent,
  AuditEventCategory,
  AuditSeverity,
} from "../../types/admin";
import { AdminService } from "../../services/adminService";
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
  AlertTriangleIcon,
  FileTextIcon,
  SearchIcon,
  XIcon,
  RefreshCwIcon,
  EyeIcon,
} from "../../components/Icons";

export function AuditLog() {
  const [events, setEvents] = useState<SystemAuditEvent[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isLiveConnected, setIsLiveConnected] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  // Filters & Pagination
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<"ALL" | AuditEventCategory>("ALL");
  const [severityFilter, setSeverityFilter] = useState<"ALL" | AuditSeverity>("ALL");
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const pageSize = 6;

  // Detail Drawer & Interaction State
  const [selectedEvent, setSelectedEvent] = useState<SystemAuditEvent | null>(null);
  const [copiedEventId, setCopiedEventId] = useState(false);
  const lastFocusedTriggerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!selectedEvent) {
      lastFocusedTriggerRef.current?.focus();
    }
  }, [selectedEvent]);

  const loadAuditLogs = useCallback(async () => {
    setIsLoading(true);
    setApiError(null);

    const result = await AdminService.getAuditLogs({
      page: currentPage,
      limit: pageSize,
      search: searchQuery.trim() || undefined,
      category: categoryFilter,
      severity: severityFilter,
    });

    if (result.success && result.data) {
      const cleanEvents = filterAuditNoise(result.data.data || []);
      setEvents(cleanEvents);
      setTotalPages(result.data.meta?.totalPages || 1);
      setTotalCount(result.data.meta?.total ?? cleanEvents.length);
      setIsLiveConnected(result.isLive);
      if (result.error) {
        setApiError(result.error);
      }
    } else {
      setApiError(result.error || "Failed to load system audit logs.");
      setIsLiveConnected(false);
    }
    setIsLoading(false);
  }, [currentPage, searchQuery, categoryFilter, severityFilter]);

  useEffect(() => {
    loadAuditLogs();
  }, [loadAuditLogs]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && selectedEvent) {
        setSelectedEvent(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedEvent]);

  const visibleEvents = useMemo(() => filterAuditNoise(events), [events]);

  const handleSearchChange = (val: string) => {
    setSearchQuery(val);
    setCurrentPage(1);
  };

  const handleCategoryChange = (cat: "ALL" | AuditEventCategory) => {
    setCategoryFilter(cat);
    setCurrentPage(1);
  };

  const handleSeverityChange = (sev: "ALL" | AuditSeverity) => {
    setSeverityFilter(sev);
    setCurrentPage(1);
  };

  const handleExportJSON = () => {
    const exportPayload = {
      exportMetadata: {
        system: "VoltOps Field Service & Security Engine",
        exportTimestamp: new Date().toISOString(),
        totalExportedRecords: visibleEvents.length,
        filterCriteria: {
          searchQuery: searchQuery || null,
          category: categoryFilter,
          severity: severityFilter,
        },
        complianceStandard: "VoltOps Immutable Audit Specification v2.1",
      },
      auditRecords: visibleEvents,
    };

    const dataStr =
      "data:text/json;charset=utf-8," +
      encodeURIComponent(JSON.stringify(exportPayload, null, 2));
    const downloadAnchor = document.createElement("a");
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute(
      "download",
      `voltops-audit-ledger-${new Date().toISOString().split("T")[0]}.json`
    );
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  const handleCopyId = (id: string) => {
    navigator.clipboard.writeText(id);
    setCopiedEventId(true);
    setTimeout(() => setCopiedEventId(false), 2000);
  };

  const getCategoryBadge = (cat?: AuditEventCategory) => {
    switch (cat) {
      case "SECURITY":
        return "bg-rose-50 text-[#8a1858] border-rose-300 dark:bg-[#b8287a]/15 dark:text-[#e879b9] dark:border-[#b8287a]/30";
      case "ROLE_CHANGE":
        return "bg-purple-50 text-purple-800 border-purple-300 dark:bg-purple-500/10 dark:text-purple-300 dark:border-purple-500/20";
      case "DISPATCH":
        return "bg-emerald-50 text-emerald-800 border-emerald-300 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20";
      case "VERIFICATION":
        return "bg-cyan-50 text-cyan-800 border-cyan-300 dark:bg-[#06b6d4]/15 dark:text-[#06b6d4] dark:border-[#06b6d4]/30";
      case "ACCOUNT":
        return "bg-indigo-50 text-indigo-800 border-indigo-300 dark:bg-indigo-500/10 dark:text-indigo-300 dark:border-indigo-500/20";
      case "AUTH":
      default:
        return "bg-slate-100 text-slate-700 border-slate-300 dark:bg-zinc-800 dark:text-zinc-300 dark:border-white/10";
    }
  };

  const selectedActor = selectedEvent ? resolveAuditActor(selectedEvent) : "";
  const selectedTarget = selectedEvent ? resolveAuditTarget(selectedEvent) : "";
  const selectedSummary = selectedEvent ? resolveAuditSummary(selectedEvent) : "";

  return (
    <Layout
      title="Audit Log"
      action={
        <button
          type="button"
          onClick={handleExportJSON}
          disabled={visibleEvents.length === 0}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border border-slate-300 bg-white text-slate-800 hover:text-slate-950 hover:bg-slate-100 dark:border-white/10 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800 transition-all shadow-xs disabled:opacity-40 btn-press"
          title="Download compliance audit trail in JSON format"
        >
          <FileTextIcon size={14} className="text-slate-500 dark:text-zinc-400" />
          <span>Export JSON</span>
        </button>
      }
    >
      <div className="space-y-4 pb-24">
        {/* Status Toolbar */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-700 dark:text-zinc-400 font-medium tabular-nums">
              {totalCount} events recorded
            </span>
            <span className="text-xs text-slate-400 dark:text-zinc-600 hidden sm:inline">•</span>
            <span className="text-xs text-slate-700 dark:text-zinc-400 font-medium hidden sm:inline">
              Immutable ledger
            </span>
          </div>

          <div className="flex items-center gap-2">
            {isLiveConnected && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
                Live API
              </span>
            )}

            <button
              type="button"
              onClick={loadAuditLogs}
              disabled={isLoading}
              title="Refresh audit ledger"
              aria-label="Refresh audit ledger"
              className="p-1.5 rounded-lg border border-slate-300 dark:border-white/10 bg-white dark:bg-zinc-900 text-slate-700 dark:text-zinc-300 hover:text-slate-950 dark:hover:text-zinc-50 hover:border-slate-400 disabled:opacity-40 transition-colors btn-press shadow-xs"
            >
              <RefreshCwIcon size={14} className={isLoading ? "animate-spin" : ""} />
            </button>
          </div>
        </div>

        {apiError && (
          <div className="p-3 rounded-lg border border-rose-300 bg-rose-50 text-xs text-[#8a1858] dark:bg-[#b8287a]/15 dark:text-[#e879b9] dark:border-[#b8287a]/30 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangleIcon size={14} className="text-[#b8287a] shrink-0" />
              <span className="font-medium">{apiError}</span>
            </div>
            <button
              type="button"
              onClick={loadAuditLogs}
              className="text-xs font-bold underline hover:no-underline shrink-0"
            >
              Retry
            </button>
          </div>
        )}

        {/* Filter Bar */}
        <div className="p-3 rounded-xl border border-slate-300 border-l-4 border-l-emerald-500 bg-white shadow-md dark:bg-zinc-900 dark:border-white/5 dark:border-l-white/5 dark:shadow-none flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <SearchIcon
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-zinc-400 pointer-events-none"
            />
            <input
              type="text"
              aria-label="Search audit records"
              value={searchQuery}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="Search by actor, action, target, or summary..."
              className="w-full pl-8 pr-7 py-1.5 rounded-lg border border-slate-300 bg-slate-100/80 text-xs text-slate-950 placeholder:text-slate-500 focus:bg-white focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20 dark:bg-zinc-950 dark:border-white/10 dark:text-zinc-50 dark:placeholder:text-zinc-500 dark:focus:border-emerald-500 transition-all outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => handleSearchChange("")}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-950 dark:text-zinc-400 dark:hover:text-zinc-100 p-0.5"
              >
                <XIcon size={12} />
              </button>
            )}
          </div>

          <div className="shrink-0">
            <select
              value={categoryFilter}
              onChange={(e) => handleCategoryChange(e.target.value as "ALL" | AuditEventCategory)}
              aria-label="Filter by category"
              className="w-full md:w-auto px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-100/80 text-xs text-slate-950 font-bold focus:bg-white focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20 dark:bg-zinc-950 dark:border-white/10 dark:text-zinc-50 dark:focus:border-emerald-500 transition-all cursor-pointer outline-none"
            >
              <option value="ALL">All Categories</option>
              <option value="ROLE_CHANGE">Role Changes</option>
              <option value="VERIFICATION">Verifications</option>
              <option value="DISPATCH">Dispatch Events</option>
              <option value="SECURITY">Security</option>
              <option value="ACCOUNT">Account Provisioning</option>
              <option value="AUTH">Authentication</option>
            </select>
          </div>

          <div className="flex items-center gap-1 shrink-0 p-0.5 rounded-lg border border-slate-300 bg-slate-100/80 dark:border-white/10 dark:bg-zinc-950">
            {(
              [
                { id: "ALL", label: "All" },
                { id: "INFO", label: "Info" },
                { id: "WARNING", label: "Warning" },
                { id: "CRITICAL", label: "Critical" },
              ] as const
            ).map(({ id, label }) => {
              const isActive = severityFilter === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleSeverityChange(id)}
                  className={`px-2.5 py-1 rounded-md text-xs transition-all ${
                    isActive
                      ? "bg-white border border-slate-300 text-slate-950 font-bold shadow-xs dark:bg-zinc-800 dark:border-white/10 dark:text-zinc-50"
                      : "text-slate-700 hover:text-slate-950 dark:text-zinc-400 dark:hover:text-zinc-200 font-medium"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Clean Scannable Audit List */}
        <div className="bg-white border border-slate-300 border-t-4 border-t-emerald-500 rounded-xl shadow-md overflow-hidden dark:bg-zinc-900 dark:border-white/5 dark:border-t-white/5 dark:shadow-none">
          {isLoading ? (
            <div className="divide-y divide-slate-200 dark:divide-white/5">
              {Array.from({ length: 5 }).map((_, idx) => (
                <div key={`skel-audit-${idx}`} className="px-4 py-3.5 animate-pulse flex items-center justify-between gap-4">
                  <div className="space-y-2 flex-1">
                    <div className="flex items-center gap-2">
                      <div className="h-3.5 w-24 bg-slate-200 dark:bg-zinc-800 rounded" />
                      <div className="h-5 w-28 bg-slate-200 dark:bg-zinc-800 rounded-full" />
                      <div className="h-3.5 w-32 bg-slate-200 dark:bg-zinc-800 rounded" />
                    </div>
                    <div className="h-3 w-2/3 bg-slate-200 dark:bg-zinc-800 rounded" />
                  </div>
                  <div className="h-7 w-14 bg-slate-200 dark:bg-zinc-800 rounded-lg" />
                </div>
              ))}
            </div>
          ) : visibleEvents.length === 0 ? (
            <div className="py-12 text-center text-slate-600 dark:text-zinc-400">
              <div className="max-w-xs mx-auto space-y-2">
                <p className="font-bold text-sm text-slate-950 dark:text-zinc-100">
                  No audit records found
                </p>
                <p className="text-xs">Try adjusting search queries or category filters.</p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setCategoryFilter("ALL");
                    setSeverityFilter("ALL");
                    setCurrentPage(1);
                  }}
                  className="px-3 py-1 rounded-lg border border-slate-300 bg-slate-100 text-xs font-bold text-slate-800 hover:text-slate-950 hover:bg-slate-200 dark:border-white/10 dark:bg-zinc-800 dark:text-zinc-200 transition-colors"
                >
                  Clear filters
                </button>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-white/5">
              {visibleEvents.map((evt) => {
                const actor = resolveAuditActor(evt);
                const target = resolveAuditTarget(evt);
                const summary = resolveAuditSummary(evt);
                const formattedTime = formatAuditTimestamp(evt.timestamp || evt.createdAt);
                const actionLabel = formatAuditActionLabel(evt.action);

                return (
                  <div
                    key={evt.id}
                    onClick={(e) => {
                      lastFocusedTriggerRef.current = e.currentTarget;
                      setSelectedEvent(evt);
                    }}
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
                              evt.action,
                              evt.severity
                            )}`}
                          >
                            {actionLabel}
                          </span>
                          {evt.category && (
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border shrink-0 ${getCategoryBadge(
                                evt.category
                              )}`}
                            >
                              {formatAuditActionLabel(evt.category)}
                            </span>
                          )}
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
                          lastFocusedTriggerRef.current = e.currentTarget;
                          setSelectedEvent(evt);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border border-slate-300 bg-white text-slate-800 hover:text-slate-950 hover:bg-slate-100 dark:border-white/10 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700 transition-all shadow-xs shrink-0"
                      >
                        <EyeIcon size={12} className="text-slate-500 dark:text-zinc-400" />
                        <span>View</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Compact Pagination Controls */}
          <div className="py-2.5 px-4 border-t border-slate-300 bg-slate-100/90 dark:border-white/5 dark:bg-zinc-950 flex items-center justify-between gap-3 text-xs text-slate-700 dark:text-zinc-400 font-medium">
            <div>
              {totalCount > 0 ? (
                <>
                  Showing{" "}
                  <span className="font-bold text-slate-950 dark:text-zinc-100 tabular-nums">
                    {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, totalCount)}
                  </span>{" "}
                  of{" "}
                  <span className="font-bold text-slate-950 dark:text-zinc-100 tabular-nums">
                    {totalCount}
                  </span>
                </>
              ) : (
                "0 events"
              )}
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={currentPage <= 1 || isLoading}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-slate-900 disabled:opacity-40 hover:bg-slate-50 dark:border-white/10 dark:bg-zinc-900 dark:text-zinc-200 transition-all font-bold text-xs shadow-xs btn-press"
              >
                Previous
              </button>

              <span className="px-2 text-slate-700 dark:text-zinc-400 font-bold tabular-nums">
                {currentPage} / {totalPages}
              </span>

              <button
                type="button"
                disabled={currentPage >= totalPages || isLoading}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-slate-900 disabled:opacity-40 hover:bg-slate-50 dark:border-white/10 dark:bg-zinc-900 dark:text-zinc-200 transition-all font-bold text-xs shadow-xs btn-press"
              >
                Next
              </button>
            </div>
          </div>
        </div>

        {/* Slide-Over Event Details Drawer */}
        {selectedEvent && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="audit-modal-title"
            className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs animate-fade-in"
          >
            <div className="w-full max-w-md h-full bg-white dark:bg-zinc-900 border-l border-slate-300 dark:border-white/10 shadow-2xl flex flex-col justify-between overflow-y-auto">
              {/* Header */}
              <div className="p-4 border-b border-slate-200 dark:border-white/10 flex items-start justify-between gap-3">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 block">
                    Audit Event
                  </span>
                  <h3
                    id="audit-modal-title"
                    className="font-heading font-bold text-base text-slate-950 dark:text-zinc-50 mt-0.5"
                  >
                    {formatAuditActionLabel(selectedEvent.action)}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5">
                    {formatAuditTimestamp(selectedEvent.timestamp || selectedEvent.createdAt)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedEvent(null)}
                  aria-label="Close drawer"
                  className="p-1.5 rounded-lg text-slate-500 hover:text-slate-950 hover:bg-slate-100 dark:text-zinc-400 dark:hover:text-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                >
                  <XIcon size={16} />
                </button>
              </div>

              {/* Body */}
              <div className="p-4 space-y-3.5 flex-1 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl border border-slate-200 dark:border-white/5 bg-slate-50 dark:bg-zinc-950">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${getAuditActionBadgeClass(
                        selectedEvent.action,
                        selectedEvent.severity
                      )}`}
                    >
                      {formatAuditActionLabel(selectedEvent.action)}
                    </span>
                    {selectedEvent.category && (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${getCategoryBadge(
                          selectedEvent.category
                        )}`}
                      >
                        {formatAuditActionLabel(selectedEvent.category)}
                      </span>
                    )}
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${getAuditSeverityBadgeClass(
                      selectedEvent.severity
                    )}`}
                  >
                    {selectedEvent.severity}
                  </span>
                </div>

                {(selectedActor || selectedTarget || selectedSummary) && (
                  <div className="p-3.5 rounded-xl border border-slate-200 dark:border-white/5 bg-slate-50 dark:bg-zinc-950 space-y-3 text-xs">
                    {selectedActor && (
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400 block">
                          Actor
                        </span>
                        <span className="font-semibold text-slate-950 dark:text-zinc-50 mt-0.5 block">
                          {selectedActor}
                          {(selectedEvent.actorRole || selectedEvent.actorIp) && (
                            <span className="text-slate-500 dark:text-zinc-400 font-mono text-[11px] ml-1.5 font-normal">
                              ({[selectedEvent.actorRole, selectedEvent.actorIp].filter(Boolean).join(" · ")})
                            </span>
                          )}
                        </span>
                      </div>
                    )}

                    {selectedTarget && (
                      <div className={selectedActor ? "pt-2.5 border-t border-slate-200 dark:border-white/5" : ""}>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400 block">
                          Target
                        </span>
                        <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 mt-0.5 block">
                          {selectedTarget}
                        </span>
                      </div>
                    )}

                    {selectedSummary && (
                      <div className={selectedActor || selectedTarget ? "pt-2.5 border-t border-slate-200 dark:border-white/5" : ""}>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400 block">
                          Summary
                        </span>
                        <p className="text-slate-700 dark:text-zinc-300 mt-0.5 leading-relaxed">
                          {selectedSummary}
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="p-4 border-t border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-zinc-950 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="text-[11px] font-mono text-slate-400 dark:text-zinc-500 truncate"
                    title={selectedEvent.id}
                  >
                    {selectedEvent.id}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopyId(selectedEvent.id)}
                    className="px-2.5 py-1 rounded-md text-[11px] font-semibold border border-slate-300 dark:border-white/10 text-slate-700 dark:text-zinc-300 hover:text-slate-950 dark:hover:text-zinc-50 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors shrink-0"
                  >
                    {copiedEventId ? "✓ Copied" : "Copy Event ID"}
                  </button>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setSelectedEvent(null)}
                    className="px-3.5 py-1.5 rounded-lg text-xs font-semibold border border-slate-300 bg-white text-slate-800 hover:text-slate-950 hover:bg-slate-100 dark:border-white/10 dark:bg-zinc-800 dark:text-zinc-200 transition-all btn-press"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}
