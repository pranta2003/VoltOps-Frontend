import { useState, useEffect, useMemo } from "react";
import {
  SAMPLE_FLAT_RATE_GUIDE,
  FairBillingPolicyItem,
  PriceBookTask,
  RateCardTradeFilter,
  RATE_CARD_TRADE_TABS,
  getTradeShortLabel,
  formatRateCardTaskTitle,
  selectFlagshipTasksPerTrade,
  fetchPricingCatalog,
  fetchPriceBook,
  formatBdt,
} from "../config/coveragePricing";
import {
  FileTextIcon,
  ShieldCheckIcon,
  CheckCircleIcon,
} from "./Icons";
import { SpotlightCard } from "./landing/SpotlightCard";

interface FairBillingPolicyProps {
  variant?: "landing" | "portal";
  defaultGuideOpen?: boolean;
  className?: string;
}

const POLICY_ICONS = [FileTextIcon, ShieldCheckIcon, CheckCircleIcon];

function ChevronIcon({ open }: { open: boolean }) {
  return (
    <svg
      className={`w-3.5 h-3.5 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 7.5L10 12.5L15 7.5" />
    </svg>
  );
}

const CONCISE_FAIR_BILLING_CARDS: readonly FairBillingPolicyItem[] = [
  {
    id: "flat-rate",
    badge: "Fixed BDT",
    title: "Flat-Rate Price Book",
    description:
      "Fixed BDT labor pricing whether a standard job takes 10 minutes or 2 hours — parts billed at cost.",
  },
  {
    id: "inspection-quote",
    badge: "৳350 Cap",
    title: "Inspection + Capped Quote",
    description:
      "Complex faults start with a ৳350 inspection and a written capped quote approved before work begins.",
  },
  {
    id: "free-rework",
    badge: "7-Day Warranty",
    title: "7-Day Free Rework",
    description:
      "Zero extra labor cost if the same fault returns within 7 days of completion.",
  },
];

export function FairBillingPolicy({
  variant = "landing",
  defaultGuideOpen = false,
  className = "",
}: FairBillingPolicyProps) {
  const [policies] = useState<FairBillingPolicyItem[]>([...CONCISE_FAIR_BILLING_CARDS]);
  const [tasks, setTasks] = useState<PriceBookTask[]>(SAMPLE_FLAT_RATE_GUIDE);
  const [guideOpen, setGuideOpen] = useState(defaultGuideOpen);
  const [showAllTasks, setShowAllTasks] = useState(false);
  const [activeTrade, setActiveTrade] = useState<RateCardTradeFilter>("All");

  useEffect(() => {
    let active = true;

    fetchPricingCatalog()
      .then((catalog) => {
        if (!active) return;
        if (catalog.priceBookSummary.length > 0) {
          setTasks((prev) =>
            prev.length > SAMPLE_FLAT_RATE_GUIDE.length ? prev : catalog.priceBookSummary
          );
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!guideOpen) return;
    let active = true;
    fetchPriceBook()
      .then((res) => {
        if (active && res.tasks.length > 0) {
          setTasks(res.tasks);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [guideOpen]);

  const isLanding = variant === "landing";

  const flagshipTasks = useMemo(() => selectFlagshipTasksPerTrade(tasks), [tasks]);

  const displayedTasks = useMemo(() => {
    if (activeTrade !== "All") {
      return tasks.filter((task) => getTradeShortLabel(task.category) === activeTrade);
    }
    return showAllTasks ? tasks : flagshipTasks;
  }, [activeTrade, showAllTasks, tasks, flagshipTasks]);

  const canExpandAll = activeTrade === "All" && tasks.length > flagshipTasks.length;

  return (
    <div
      id={isLanding ? "fair-billing" : undefined}
      className={`space-y-5 ${isLanding ? "max-w-6xl mx-auto" : ""} ${className}`}
    >
      {/* Header */}
      <div
        className={
          isLanding
            ? "text-center max-w-2xl mx-auto space-y-1.5"
            : "flex flex-col sm:flex-row sm:items-center justify-between gap-2"
        }
      >
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
            Fair Billing Policy
          </span>
          <h3
            className={
              isLanding
                ? "text-xl sm:text-2xl font-space font-bold tracking-tight text-slate-900 dark:text-white mt-0.5"
                : "text-base sm:text-lg font-heading font-bold tracking-tight text-slate-950 dark:text-white mt-0.5"
            }
          >
            Transparent pricing before any tool touches your facility
          </h3>
        </div>
        {!isLanding && (
          <button
            type="button"
            onClick={() => setGuideOpen((prev) => !prev)}
            aria-expanded={guideOpen}
            className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-white/15 bg-white dark:bg-zinc-900 text-slate-800 dark:text-zinc-200 hover:border-emerald-500 hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors"
          >
            <span>{guideOpen ? "Hide rate card" : "Standard rate card"}</span>
            <ChevronIcon open={guideOpen} />
          </button>
        )}
      </div>

      {/* 3 Native SpotlightCard Fair Billing Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 lg:gap-5 items-stretch">
        {policies.slice(0, 3).map((policy, idx) => {
          const Icon = POLICY_ICONS[idx % POLICY_ICONS.length];
          return (
            <SpotlightCard
              key={policy.id}
              delay={idx * 0.08}
              spotlightColor="rgba(16, 185, 129, 0.15)"
              className="h-full rounded-2xl border border-slate-300 dark:border-white/10 bg-white dark:bg-zinc-900 shadow-md dark:shadow-none hover:border-emerald-500/50 hover:shadow-lg dark:hover:border-emerald-500/40 hover:-translate-y-1 p-5 sm:p-6 flex flex-col gap-3 group transition-all duration-200"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 group-hover:bg-emerald-500 group-hover:text-zinc-950 group-hover:scale-105 transition-all duration-200 shrink-0">
                  <Icon size={18} />
                </div>
                <h4 className="text-sm sm:text-[15px] font-bold font-heading text-slate-950 dark:text-white group-hover:text-emerald-700 dark:group-hover:text-emerald-300 transition-colors tracking-tight">
                  {policy.title}
                </h4>
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {policy.description}
              </p>
            </SpotlightCard>
          );
        })}
      </div>

      {/* Standard Rate Card Trigger (Landing variant) */}
      {isLanding && (
        <div className="text-center">
          <button
            type="button"
            onClick={() => setGuideOpen((prev) => !prev)}
            aria-expanded={guideOpen}
            className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-medium border border-slate-300 dark:border-white/15 bg-white dark:bg-zinc-900 text-slate-800 dark:text-slate-200 hover:border-emerald-500 hover:text-emerald-700 dark:hover:text-emerald-400 shadow-xs transition-all"
          >
            <span>{guideOpen ? "Hide rate card" : "Standard rate card"}</span>
            <ChevronIcon open={guideOpen} />
          </button>
        </div>
      )}

      {/* Collapsible Standard Rate Card */}
      {guideOpen && (
        <div className="max-w-5xl mx-auto rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-zinc-900 shadow-sm dark:shadow-none overflow-hidden animate-fade-in">
          <div className="px-4 sm:px-6 py-3.5 border-b border-slate-200/90 dark:border-white/10 bg-slate-50/70 dark:bg-zinc-950/50 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm font-semibold tracking-tight text-slate-950 dark:text-white">
                Standard Rate Card
              </h4>
              <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-500/25">
                Office Care · 10% off
              </span>
            </div>

            {/* Horizontal Trade Category Filter Bar */}
            <div
              role="tablist"
              aria-label="Filter rate card by service trade"
              className="flex items-center gap-1.5 overflow-x-auto pb-0.5 -mx-1 px-1"
            >
              {RATE_CARD_TRADE_TABS.map((tab) => {
                const isActive = activeTrade === tab;
                return (
                  <button
                    key={tab}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => {
                      setActiveTrade(tab);
                      if (tab !== "All") setShowAllTasks(false);
                    }}
                    className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors ${
                      isActive
                        ? "bg-slate-900 text-white dark:bg-emerald-500 dark:text-zinc-950 shadow-xs"
                        : "bg-white dark:bg-zinc-900 text-slate-600 dark:text-slate-300 border border-slate-200/90 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/25 hover:text-slate-950 dark:hover:text-white"
                    }`}
                  >
                    {tab}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-[13px]">
              <thead>
                <tr className="border-b border-slate-200/90 dark:border-white/10 bg-slate-50/50 dark:bg-zinc-950/30 text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pl-4 sm:pl-6 pr-3">Task</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Standard</th>
                  <th className="py-2.5 pl-3 pr-4 sm:pr-6 text-right whitespace-nowrap text-emerald-700 dark:text-emerald-400">
                    Office Care
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/75 dark:divide-white/[0.07]">
                {displayedTasks.length === 0 ? (
                  <tr>
                    <td
                      colSpan={3}
                      className="py-6 px-4 sm:px-6 text-center text-xs text-slate-500 dark:text-slate-400"
                    >
                      No standard tasks listed under {activeTrade}.
                    </td>
                  </tr>
                ) : (
                  displayedTasks.map((task) => {
                    const tradeLabel = getTradeShortLabel(task.category);
                    const displayTitle = formatRateCardTaskTitle(task.taskName);
                    return (
                      <tr
                        key={task.id}
                        className="hover:bg-slate-50/80 dark:hover:bg-white/[0.03] transition-colors"
                      >
                        <td className="py-3 pl-4 sm:pl-6 pr-3">
                          <div className="flex flex-wrap sm:flex-nowrap items-center gap-x-2.5 gap-y-1 min-w-0">
                            <span className="shrink-0 inline-flex items-center justify-center min-w-[64px] px-2 py-0.5 rounded-md text-[10px] font-semibold tracking-wide bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-white/10">
                              {tradeLabel}
                            </span>
                            <span className="font-medium text-slate-900 dark:text-zinc-100 leading-snug">
                              {displayTitle}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-semibold tabular-nums text-slate-800 dark:text-slate-200 whitespace-nowrap align-middle">
                          {formatBdt(task.standardRateBdt)}
                        </td>
                        <td className="py-3 pl-3 pr-4 sm:pr-6 text-right font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-400 whitespace-nowrap align-middle">
                          {formatBdt(task.officeCareRateBdt)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="px-4 sm:px-6 py-2.5 border-t border-slate-200/90 dark:border-white/10 bg-slate-50/70 dark:bg-zinc-950/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
            <span>
              Parts billed at cost · ৳350 inspection for complex faults.
            </span>
            {canExpandAll && (
              <button
                type="button"
                onClick={() => setShowAllTasks((prev) => !prev)}
                className="shrink-0 font-semibold text-emerald-700 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-300 hover:underline text-left sm:text-right transition-colors"
              >
                {showAllTasks ? "Show less" : `View all ${tasks.length}`}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
