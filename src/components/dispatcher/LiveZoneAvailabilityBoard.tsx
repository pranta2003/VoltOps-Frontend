import { FC, useState, useEffect, useCallback, useMemo } from "react";
import { CANONICAL_SERVICE_CATEGORIES, ServiceCategory } from "../../types";
import { TechnicianAvailabilityResponse } from "../../types/dispatcher";
import { dispatcherService } from "../../services/dispatcherService";
import { operationalStore } from "../../services/operationalStore";
import {
  LIVE_AVAILABILITY_ZONES,
  getShortTradeLabel,
} from "../../config/operationalReach";
import { ZoneTradeMatchPanel } from "./ZoneTradeMatchPanel";
import { AlertTriangleIcon, ChevronDownIcon } from "../Icons";

export interface LiveZoneAvailabilityBoardProps {
  refreshKey?: number;
  initialZone?: string;
}

export const LiveZoneAvailabilityBoard: FC<LiveZoneAvailabilityBoardProps> = ({
  refreshKey = 0,
  initialZone = LIVE_AVAILABILITY_ZONES[0],
}) => {
  const [selectedZone, setSelectedZone] = useState<string>(initialZone);
  const [selectedTrade, setSelectedTrade] = useState<string>("ALL");
  const [availability, setAvailability] = useState<TechnicianAvailabilityResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const loadAvailability = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await dispatcherService.getTechnicianAvailability({
        zone: selectedZone,
        trade: selectedTrade !== "ALL" ? selectedTrade : undefined,
      });
      setAvailability(res.data);
    } catch (err: any) {
      setError(err?.message || "Failed to load zone availability");
    } finally {
      setIsLoading(false);
    }
  }, [selectedZone, selectedTrade]);

  useEffect(() => {
    loadAvailability();
  }, [loadAvailability, refreshKey]);

  useEffect(() => {
    return operationalStore.subscribe(() => {
      loadAvailability();
    });
  }, [loadAvailability]);

  const tradeCards = useMemo(() => {
    if (!availability) return [];
    return CANONICAL_SERVICE_CATEGORIES.map((category) => {
      const avail = availability.available.filter((t) =>
        t.trades.some((tr) => tr.toLowerCase() === category.toLowerCase())
      );
      const busy = availability.busy.filter((t) =>
        t.trades.some((tr) => tr.toLowerCase() === category.toLowerCase())
      );
      return {
        category,
        shortLabel: getShortTradeLabel(category),
        available: avail,
        busy,
      };
    });
  }, [availability]);

  const availableCount = availability?.summary.availableCount ?? 0;
  const busyCount = availability?.summary.busyCount ?? 0;

  return (
    <div className="rounded-xl border border-slate-300 bg-white shadow-md dark:bg-zinc-900 dark:border-white/10 dark:shadow-none overflow-hidden">
      {/* Compact Board Header & Filters */}
      <div className="p-3.5 sm:p-4 border-b border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <h2 className="text-xs sm:text-sm font-bold text-slate-950 dark:text-zinc-50">
              Live Zone Availability
            </h2>
          </div>

          {!isLoading && availability && (
            <div className="flex items-center gap-1.5 text-[11px] font-bold tabular-nums">
              <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-300 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30">
                {availableCount} Available
              </span>
              <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-300 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30">
                {busyCount} Busy
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Zone Segmented Toggle: Mirpur 1 | Mirpur 2 */}
          <div
            role="group"
            aria-label="Select live availability zone"
            className="inline-flex rounded-lg border border-slate-300 bg-slate-100 p-0.5 dark:border-white/10 dark:bg-zinc-950"
          >
            {LIVE_AVAILABILITY_ZONES.map((zoneName) => {
              const active = selectedZone === zoneName;
              return (
                <button
                  key={zoneName}
                  type="button"
                  onClick={() => setSelectedZone(zoneName)}
                  className={`px-3 py-1 rounded-md text-xs font-bold transition-all ${
                    active
                      ? "bg-emerald-600 text-white shadow-xs dark:bg-[#10b981] dark:text-zinc-950"
                      : "text-slate-700 hover:text-slate-950 dark:text-zinc-400 dark:hover:text-zinc-200"
                  }`}
                >
                  {zoneName}
                </button>
              );
            })}
          </div>

          {/* Trade Filter */}
          <div className="relative">
            <select
              value={selectedTrade}
              onChange={(e) => setSelectedTrade(e.target.value)}
              aria-label="Filter live availability by trade"
              className="text-xs py-1.5 pl-3 pr-7 rounded-lg border border-slate-300 bg-slate-100/80 text-slate-950 font-semibold focus:bg-white focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20 dark:bg-zinc-950 dark:border-white/10 dark:text-zinc-50 appearance-none outline-none"
            >
              <option value="ALL">All 7 Trades</option>
              {CANONICAL_SERVICE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {getShortTradeLabel(cat)}
                </option>
              ))}
            </select>
            <ChevronDownIcon
              size={12}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 dark:text-zinc-400 pointer-events-none"
            />
          </div>
        </div>
      </div>

      {/* Board Body */}
      <div className="p-3.5 sm:p-4">
        {selectedTrade !== "ALL" ? (
          <div className="space-y-2.5">
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedTrade("ALL")}
                className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 hover:underline"
              >
                ← All 7 Trades
              </button>
            </div>
            <ZoneTradeMatchPanel
              zone={selectedZone}
              trade={selectedTrade as ServiceCategory}
              availability={availability}
              isLoading={isLoading}
              error={error}
              onRetry={loadAvailability}
              readOnly
              compact
            />
          </div>
        ) : error ? (
          <div className="p-3 rounded-xl border border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300 text-xs flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangleIcon size={14} className="shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={loadAvailability}
              className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-semibold hover:bg-rose-700 text-xs"
            >
              Retry
            </button>
          </div>
        ) : isLoading && !availability ? (
          <div className="py-6 text-center text-xs text-slate-600 dark:text-zinc-400">
            Loading {selectedZone} availability…
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
            {tradeCards.map((card) => (
              <div
                key={card.category}
                onClick={() => setSelectedTrade(card.category)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setSelectedTrade(card.category);
                  }
                }}
                className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 hover:border-emerald-400 hover:bg-white dark:border-white/5 dark:bg-zinc-950 dark:hover:border-emerald-500/40 transition-all cursor-pointer space-y-2"
              >
                <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-200 dark:border-white/5">
                  <span className="text-xs font-bold text-slate-950 dark:text-zinc-100 truncate">
                    {card.shortLabel}
                  </span>
                  <span className="text-[10px] font-bold tabular-nums shrink-0 text-slate-600 dark:text-zinc-400">
                    <span className="text-emerald-700 dark:text-emerald-400">
                      {card.available.length} Avail
                    </span>
                    {" · "}
                    <span className="text-amber-700 dark:text-amber-400">
                      {card.busy.length} Busy
                    </span>
                  </span>
                </div>

                <div className="space-y-1">
                  {card.available.map((tech) => (
                    <div
                      key={tech.id}
                      className="flex items-center justify-between gap-2 text-[11px]"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400 shrink-0" />
                        <span className="font-medium text-slate-900 dark:text-zinc-200 truncate">
                          {tech.name}
                        </span>
                      </div>
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30 shrink-0">
                        Available
                      </span>
                    </div>
                  ))}

                  {card.busy.map((tech) => (
                    <div
                      key={tech.id}
                      className="flex items-center justify-between gap-2 text-[11px] opacity-85"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-500 dark:bg-amber-400 shrink-0" />
                        <span className="font-medium text-slate-700 dark:text-zinc-400 truncate">
                          {tech.name}
                        </span>
                      </div>
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-bold font-mono bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30 shrink-0 tabular-nums">
                        {tech.activeWorkOrder?.code
                          ? `Busy · ${tech.activeWorkOrder.code}`
                          : "Busy"}
                      </span>
                    </div>
                  ))}

                  {card.available.length === 0 && card.busy.length === 0 && (
                    <div className="text-[11px] text-slate-500 dark:text-zinc-500 italic">
                      No technicians listed
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
