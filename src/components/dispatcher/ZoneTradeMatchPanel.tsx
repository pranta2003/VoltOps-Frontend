import { FC, useState } from "react";
import {
  TechnicianAvailabilityItem,
  TechnicianAvailabilityResponse,
} from "../../types/dispatcher";
import { getShortTradeLabel } from "../../config/operationalReach";
import { AlertTriangleIcon, MapPinIcon } from "../Icons";

export interface ZoneTradeMatchPanelProps {
  zone?: string | null;
  trade?: string | null;
  availability: TechnicianAvailabilityResponse | null;
  isLoading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  onAssign?: (technician: TechnicianAvailabilityItem, notes?: string) => Promise<void> | void;
  assigningTechId?: string | null;
  assignLabel?: string;
  readOnly?: boolean;
  compact?: boolean;
  zoneOptions?: readonly string[];
  onZoneChange?: (zone: string) => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "TC";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const ZoneTradeMatchPanel: FC<ZoneTradeMatchPanelProps> = ({
  zone,
  trade,
  availability,
  isLoading = false,
  error = null,
  onRetry,
  onAssign,
  assigningTechId = null,
  assignLabel = "Assign",
  readOnly = false,
  compact = false,
  zoneOptions,
  onZoneChange,
}) => {
  const [dispatchNote, setDispatchNote] = useState("");

  const displayZone = zone || availability?.zone || "All Zones";
  const displayTrade = getShortTradeLabel(trade || availability?.trade);
  const available = availability?.available ?? [];
  const busy = availability?.busy ?? [];
  const availableCount = availability?.summary.availableCount ?? available.length;
  const busyCount = availability?.summary.busyCount ?? busy.length;
  const recommendedId = availability?.recommendedTechnicianId ?? null;
  const canAssign = !readOnly && typeof onAssign === "function";

  return (
    <div className="space-y-3">
      {/* Compact Header Pill */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 dark:border-white/10 dark:bg-zinc-950">
        <div className="flex items-center gap-1.5 min-w-0 text-xs font-bold text-slate-950 dark:text-zinc-50">
          <MapPinIcon size={13} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span className="truncate">
            {displayZone} · {displayTrade}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-300 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30 tabular-nums">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400" />
            {availableCount} Available
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-300 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30 tabular-nums">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 dark:bg-amber-400" />
            {busyCount} Busy
          </span>
        </div>
      </div>

      {/* Optional Quick Zone Switcher */}
      {zoneOptions && zoneOptions.length > 0 && onZoneChange && (
        <div className="flex items-center gap-1.5 flex-wrap">
          {zoneOptions.map((opt) => {
            const active = (zone || "").toLowerCase() === opt.toLowerCase();
            return (
              <button
                key={opt}
                type="button"
                onClick={() => onZoneChange(opt)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all ${
                  active
                    ? "bg-emerald-600 text-white dark:bg-[#10b981] dark:text-zinc-950 shadow-xs"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-200 border border-slate-200 dark:border-white/10"
                }`}
              >
                {opt}
              </button>
            );
          })}
        </div>
      )}

      {/* Error State */}
      {error && (
        <div className="p-3 rounded-xl border border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300 text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangleIcon size={14} className="shrink-0" />
            <span className="truncate">{error}</span>
          </div>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-semibold hover:bg-rose-700 text-[11px] shrink-0"
            >
              Retry
            </button>
          )}
        </div>
      )}

      {/* Loading State */}
      {isLoading ? (
        <div className="py-6 text-center text-xs text-slate-600 dark:text-zinc-400">
          Checking live technician availability…
        </div>
      ) : !error && available.length === 0 && busy.length === 0 ? (
        <div className="py-5 px-3 text-center rounded-xl border border-dashed border-slate-300 dark:border-white/10 text-xs text-slate-600 dark:text-zinc-400">
          No technicians matched in {displayZone} for {displayTrade}.
        </div>
      ) : (
        <div className="space-y-3">
          {/* AVAILABLE NOW */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 px-0.5">
              <span>Available Now ({available.length})</span>
            </div>

            {available.length === 0 ? (
              <div className="px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 dark:border-white/5 dark:bg-zinc-950 text-xs text-slate-500 dark:text-zinc-400">
                No available technicians right now.
              </div>
            ) : (
              <div className="space-y-1.5">
                {available.map((tech) => {
                  const isAssigningThis = assigningTechId === tech.id;
                  const isRecommended = recommendedId === tech.id;
                  return (
                    <div
                      key={tech.id}
                      className={`${
                        compact ? "px-3 py-2" : "px-3 py-2.5"
                      } rounded-xl border border-slate-200 bg-white hover:border-emerald-400 hover:bg-emerald-50/40 dark:border-white/10 dark:bg-zinc-900 dark:hover:border-emerald-500/40 dark:hover:bg-emerald-500/5 transition-all flex items-center justify-between gap-2.5`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-7 h-7 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-300 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30 text-[10px] font-bold flex items-center justify-center shrink-0">
                          {getInitials(tech.name)}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-bold text-slate-950 dark:text-zinc-50 truncate">
                              {tech.name}
                            </span>
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-300 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400" />
                              Available
                            </span>
                            {isRecommended && available.length > 1 && (
                              <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                                Top Match
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-600 dark:text-zinc-400 truncate">
                            {tech.zone}
                            {tech.rating != null ? ` · ★ ${tech.rating.toFixed(1)}` : ""}
                          </div>
                        </div>
                      </div>

                      {canAssign && (
                        <button
                          type="button"
                          disabled={Boolean(assigningTechId)}
                          onClick={() => onAssign(tech, dispatchNote.trim() || undefined)}
                          className="px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white dark:bg-[#10b981] dark:hover:bg-[#34d399] dark:text-zinc-950 transition-all shadow-xs shrink-0 disabled:opacity-50"
                        >
                          {isAssigningThis ? "Assigning…" : assignLabel}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* CURRENTLY BUSY */}
          {busy.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400 px-0.5">
                <span>Currently Busy ({busy.length})</span>
              </div>

              <div className="space-y-1.5">
                {busy.map((tech) => {
                  const woCode = tech.activeWorkOrder?.code;
                  const woTitle = tech.activeWorkOrder?.title;
                  return (
                    <div
                      key={tech.id}
                      className={`${
                        compact ? "px-3 py-2" : "px-3 py-2.5"
                      } rounded-xl border border-slate-200 bg-slate-50/90 opacity-85 dark:border-white/5 dark:bg-zinc-950 flex items-center justify-between gap-2.5`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-7 h-7 rounded-full bg-amber-50 text-amber-800 border border-amber-300 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30 text-[10px] font-bold flex items-center justify-center shrink-0">
                          {getInitials(tech.name)}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-bold text-slate-800 dark:text-zinc-200 truncate">
                              {tech.name}
                            </span>
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-300 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30 font-mono tabular-nums">
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-500 dark:bg-amber-400" />
                              {woCode ? `Busy · ${woCode}` : "Busy"}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-600 dark:text-zinc-400 truncate">
                            {woTitle ? `${woTitle} · ${tech.zone}` : `On active job · ${tech.zone}`}
                          </div>
                        </div>
                      </div>

                      {canAssign && (
                        <button
                          type="button"
                          disabled
                          aria-disabled="true"
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 text-slate-400 border border-slate-200 dark:bg-zinc-800/60 dark:text-zinc-500 dark:border-white/5 cursor-not-allowed shrink-0"
                        >
                          Busy
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Optional Single-Line Dispatch Note */}
          {canAssign && available.length > 0 && (
            <div className="pt-1">
              <input
                type="text"
                value={dispatchNote}
                onChange={(e) => setDispatchNote(e.target.value)}
                placeholder="Optional dispatch note (e.g. gate pass or spare part)…"
                aria-label="Optional dispatch note"
                className="w-full px-3 py-2 rounded-lg text-xs border border-slate-300 bg-slate-50 text-slate-950 placeholder:text-slate-500 focus:bg-white focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20 outline-none dark:border-white/10 dark:bg-zinc-950 dark:text-zinc-50 dark:placeholder:text-zinc-500"
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
};
