// Dispatcher Operations Console
// Strictly follows VoltOps Design Contract: "Show information, not explanations."
// High-density operational view: incoming breakdowns, live job roster, trade matrix, and dispatch logs.

import { FC, useState, useEffect, useCallback, useId } from "react";
import { Link } from "react-router-dom";
import { Layout } from "../../components/Layout";
import { WorkOrder, ServiceRequest } from "../../types";
import {
  DispatcherMetrics,
  DispatchEventLog,
  TechnicianAvailabilityItem,
  TechnicianAvailabilityResponse,
} from "../../types/dispatcher";
import { dispatcherService, formatWorkOrderCode, formatServiceRequestCode } from "../../services/dispatcherService";
import { LIVE_AVAILABILITY_ZONES, extractZoneFromAddress } from "../../config/operationalReach";
import { stripLegacyLaborTag, cleanPartsDisplay } from "../../utils/completionReport";
import {
  PAYG_TECHNICIAN_FEE,
  calculateWorkOrderInvoiceTotal,
  getBillingPlanRuleLabel,
  isPayAsYouGoPlan,
  parseNonNegativeBdt,
} from "../../utils/billing";
import { useAuth } from "../../context/AuthContext";
import { DonutChart } from "../../components/charts/DonutChart";
import { HorizontalBarChart } from "../../components/charts/HorizontalBarChart";
import { MetricCard } from "../../components/MetricCard";
import { ZoneTradeMatchPanel } from "../../components/dispatcher/ZoneTradeMatchPanel";
import {
  WrenchIcon,
  AlertTriangleIcon,
  ClockIcon,
  ShieldCheckIcon,
  ArrowRightIcon,
  XIcon,
  CheckIcon,
} from "../../components/Icons";

export const DispatcherDashboard: FC = () => {
  const { user } = useAuth();
  const [metrics, setMetrics] = useState<DispatcherMetrics | null>(null);
  const [activeOrders, setActiveOrders] = useState<WorkOrder[]>([]);
  const [urgentRequests, setUrgentRequests] = useState<ServiceRequest[]>([]);
  const [recentEvents, setRecentEvents] = useState<DispatchEventLog[]>([]);
  const [isOffline, setIsOffline] = useState(true);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedBranch, setSelectedBranch] = useState<string>("ALL");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isStale, setIsStale] = useState(false);

  // Pending Completion Reviews State
  const [pendingReviews, setPendingReviews] = useState<WorkOrder[]>([]);
  const [reviewingOrder, setReviewingOrder] = useState<WorkOrder | null>(null);
  const [correctionReason, setCorrectionReason] = useState("");
  const [showCorrectionInput, setShowCorrectionInput] = useState(false);
  const [isReviewSubmitting, setIsReviewSubmitting] = useState(false);
  const [reviewActionSuccess, setReviewActionSuccess] = useState<string | null>(null);
  const [reviewError, setReviewError] = useState<string | null>(null);

  // Assignment Modal State (Zone + Trade Live Availability)
  const [selectedWorkOrder, setSelectedWorkOrder] = useState<WorkOrder | null>(null);
  const [assignZone, setAssignZone] = useState<string>(LIVE_AVAILABILITY_ZONES[0]);
  const [zoneAvailability, setZoneAvailability] = useState<TechnicianAvailabilityResponse | null>(null);
  const [isLoadingMatches, setIsLoadingMatches] = useState(false);
  const [availabilityError, setAvailabilityError] = useState<string | null>(null);
  const [assigningTechId, setAssigningTechId] = useState<string | null>(null);
  const [assignmentSuccess, setAssignmentSuccess] = useState<string | null>(null);

  // Compact 1-Row Zone Availability Strip State (Mirpur 1 & Mirpur 2)
  const [zoneSummary, setZoneSummary] = useState<
    Array<{ zone: string; available: number; busy: number }>
  >([]);

  const assignModalHeadingId = useId();

  const loadDashboardData = useCallback(async () => {
    try {
      const [metricsRes, ordersRes, requestsRes, eventsRes] = await Promise.all([
        dispatcherService.getMetrics(),
        dispatcherService.getWorkOrders(),
        dispatcherService.getServiceRequests(),
        dispatcherService.getDispatchEvents(),
      ]);

      setMetrics(metricsRes.data);
      setIsOffline(metricsRes.isOffline);
      setActiveOrders(
        ordersRes.data.filter((w) => w.status !== "COMPLETED").slice(0, 5)
      );
      setPendingReviews(
        ordersRes.data.filter((w) => w.status === "WORK_COMPLETED_AWAITING_CONFIRMATION")
      );
      const priorityRank: Record<string, number> = { URGENT: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };
      const incomingRequests = requestsRes.data
        .filter((r) => r.status !== "CONVERTED" && r.status !== "CANCELLED")
        .sort((a, b) => {
          const pDiff = (priorityRank[a.priority] ?? 9) - (priorityRank[b.priority] ?? 9);
          if (pDiff !== 0) return pDiff;
          return new Date(b.submittedAt || 0).getTime() - new Date(a.submittedAt || 0).getTime();
        });
      setUrgentRequests(incomingRequests.slice(0, 6));
      setRecentEvents(eventsRes.data.slice(0, 4));
      setErrorMessage(null);
      setIsStale(false);

      Promise.all(
        LIVE_AVAILABILITY_ZONES.map((z) =>
          dispatcherService
            .getTechnicianAvailability({ zone: z })
            .then((res) => ({
              zone: z as string,
              available: res.data.summary.availableCount,
              busy: res.data.summary.busyCount,
            }))
            .catch(() => null)
        )
      ).then((results) => {
        const valid = results.filter(
          (item): item is { zone: string; available: number; busy: number } => item !== null
        );
        if (valid.length > 0) setZoneSummary(valid);
      });
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to load dispatcher telemetry");
      setIsStale(true);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  const loadModalAvailability = useCallback(async (order: WorkOrder, targetZone: string) => {
    setIsLoadingMatches(true);
    setAvailabilityError(null);
    try {
      const availRes = await dispatcherService.getTechnicianAvailability({
        zone: targetZone,
        trade: order.category,
      });
      setZoneAvailability(availRes.data);
    } catch (err: any) {
      setZoneAvailability(null);
      setAvailabilityError(err?.message || "Failed to load zone availability.");
    } finally {
      setIsLoadingMatches(false);
    }
  }, []);

  const handleOpenAssignModal = async (order: WorkOrder) => {
    const resolvedZone =
      extractZoneFromAddress(order.facilityAddress, order.zone) || LIVE_AVAILABILITY_ZONES[0];
    setSelectedWorkOrder(order);
    setAssignZone(resolvedZone);
    setZoneAvailability(null);
    setAvailabilityError(null);
    setAssigningTechId(null);
    setAssignmentSuccess(null);
    await loadModalAvailability(order, resolvedZone);
  };

  const handleQuickAssign = async (tech: TechnicianAvailabilityItem, notes?: string) => {
    if (!selectedWorkOrder || assigningTechId) return;
    setAssigningTechId(tech.id);
    setAvailabilityError(null);

    try {
      const res = await dispatcherService.assignTechnician({
        workOrderId: selectedWorkOrder.id,
        technicianId: tech.id,
        dispatcherNotes: notes,
      });

      if (res.success) {
        const orderLabel = formatWorkOrderCode(selectedWorkOrder);
        setAssignmentSuccess(
          res.isOffline
            ? `[Local Demo] Dispatched ${tech.name} to ${orderLabel}.`
            : `Dispatched ${tech.name} to ${orderLabel}.`
        );
        await loadModalAvailability(selectedWorkOrder, assignZone);
        await loadDashboardData();
        setTimeout(() => {
          setSelectedWorkOrder(null);
          setAssignmentSuccess(null);
        }, 1200);
      }
    } catch (err: any) {
      setAvailabilityError(err?.message || "Assignment failed.");
    } finally {
      setAssigningTechId(null);
    }
  };

  const handleOpenReviewModal = (wo: WorkOrder) => {
    setReviewingOrder(wo);
    setCorrectionReason("");
    setShowCorrectionInput(false);
    setReviewError(null);
    setReviewActionSuccess(null);
  };

  const [confirmedExtraPartsDesc, setConfirmedExtraPartsDesc] = useState("");
  const [confirmedExtraPartsCost, setConfirmedExtraPartsCost] = useState<string>("0");
  const [confirmedLaborFee, setConfirmedLaborFee] = useState<string>(String(PAYG_TECHNICIAN_FEE));
  const [noteForCustomer, setNoteForCustomer] = useState("");

  useEffect(() => {
    if (reviewingOrder) {
      setConfirmedExtraPartsDesc(
        reviewingOrder.completionReport?.partsUsed ||
          reviewingOrder.completionReport?.materialsUsed ||
          ""
      );
      setConfirmedExtraPartsCost(
        String(parseNonNegativeBdt(reviewingOrder.completionReport?.extraPartsCost))
      );
      setConfirmedLaborFee(
        isPayAsYouGoPlan(reviewingOrder.coveragePlan) ? String(PAYG_TECHNICIAN_FEE) : "0"
      );
      setNoteForCustomer(reviewingOrder.completionReport?.noteForCustomer || "");
    }
  }, [reviewingOrder]);

  const reviewBillPreview = reviewingOrder
    ? calculateWorkOrderInvoiceTotal({
        coveragePlan: reviewingOrder.coveragePlan,
        extraPartsCost: confirmedExtraPartsCost,
        laborFee: isPayAsYouGoPlan(reviewingOrder.coveragePlan) ? confirmedLaborFee : 0,
      })
    : null;

  const handleApproveReport = async () => {
    if (!reviewingOrder) return;
    setIsReviewSubmitting(true);
    setReviewError(null);
    try {
      const isPayg = isPayAsYouGoPlan(reviewingOrder.coveragePlan);
      const res = await dispatcherService.approveCompletionReport(reviewingOrder.id, {
        dispatcherName: user?.name || "Dispatcher",
        extraPartsDescription: confirmedExtraPartsDesc.trim() || undefined,
        extraPartsCost: parseNonNegativeBdt(confirmedExtraPartsCost),
        ...(isPayg ? { laborFee: parseNonNegativeBdt(confirmedLaborFee) } : {}),
        noteForCustomer: noteForCustomer.trim() || undefined,
      });
      if (res.success) {
        setReviewActionSuccess(`Work Order ${formatWorkOrderCode(reviewingOrder)} approved and finalized as COMPLETED.`);
        setTimeout(() => {
          setReviewingOrder(null);
          setReviewActionSuccess(null);
          loadDashboardData();
        }, 1200);
      }
    } catch (err: any) {
      setReviewError(err.message || "Failed to approve completion report.");
    } finally {
      setIsReviewSubmitting(false);
    }
  };

  const handleRequestCorrection = async () => {
    if (!reviewingOrder) return;
    if (!correctionReason.trim()) {
      setReviewError("Please specify the correction reason before proceeding.");
      return;
    }
    setIsReviewSubmitting(true);
    setReviewError(null);
    try {
      const res = await dispatcherService.requestCompletionCorrection(reviewingOrder.id, correctionReason.trim());
      if (res.success) {
        setReviewActionSuccess(`Correction requested for Work Order ${formatWorkOrderCode(reviewingOrder)}. Returned to technician.`);
        setTimeout(() => {
          setReviewingOrder(null);
          setCorrectionReason("");
          setShowCorrectionInput(false);
          setReviewActionSuccess(null);
          loadDashboardData();
        }, 1200);
      }
    } catch (err: any) {
      setReviewError(err.message || "Failed to request correction.");
    } finally {
      setIsReviewSubmitting(false);
    }
  };

  const getPriorityBadge = (priority: string) => {
    switch (priority) {
      case "URGENT":
      case "HIGH":
        return "bg-rose-50 text-[#8a1858] border-rose-300 dark:bg-[#b8287a]/15 dark:text-[#e879b9] dark:border-[#b8287a]/30 font-bold";
      case "MEDIUM":
        return "bg-cyan-50 text-cyan-800 border-cyan-300 dark:bg-[#06b6d4]/15 dark:text-[#06b6d4] dark:border-[#06b6d4]/30 font-bold";
      default:
        return "bg-slate-100 text-slate-800 border-slate-300 dark:bg-zinc-800 dark:text-zinc-300 dark:border-white/10 font-bold";
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "UNASSIGNED":
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-bold bg-rose-50 text-[#8a1858] border border-rose-300 dark:bg-[#b8287a]/15 dark:text-[#e879b9] dark:border-[#b8287a]/30">
            <span className="w-1.5 h-1.5 rounded-full bg-[#b8287a] animate-pulse" />
            Unassigned
          </span>
        );
      case "TRAVELLING":
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-bold bg-cyan-50 text-cyan-800 border border-cyan-300 dark:bg-[#06b6d4]/15 dark:text-[#06b6d4] dark:border-[#06b6d4]/30">
            <span className="w-1.5 h-1.5 rounded-full bg-[#06b6d4]" />
            In Transit
          </span>
        );
      case "ON_SITE":
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-300 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20">
            On Site
          </span>
        );
      case "WORK_COMPLETED_AWAITING_CONFIRMATION":
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-bold bg-cyan-50 text-cyan-800 border border-cyan-300 dark:bg-[#06b6d4]/15 dark:text-[#06b6d4] dark:border-[#06b6d4]/30">
            <span className="w-1.5 h-1.5 rounded-full bg-[#06b6d4] animate-pulse" />
            Reported Complete
          </span>
        );
      case "ASSIGNED":
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-bold bg-sky-50 text-sky-800 border border-sky-300 dark:bg-sky-500/10 dark:text-sky-300 dark:border-sky-500/20">
            <span className="w-1.5 h-1.5 rounded-full bg-sky-500" />
            Assigned
          </span>
        );
      case "COMPLETED":
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-300 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20">
            Completed
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-800 border border-slate-300 dark:bg-zinc-800 dark:text-zinc-300 dark:border-white/10">
            <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
            {status}
          </span>
        );
    }
  };

  return (
    <Layout
      title="Dashboard"
      action={
        errorMessage && !metrics ? (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border border-rose-300 bg-rose-50 text-[#8a1858] dark:bg-[#b8287a]/15 dark:text-[#e879b9] dark:border-[#b8287a]/30">
            <span className="w-1.5 h-1.5 rounded-full bg-[#b8287a]" />
            Connection Error
          </span>
        ) : !isOffline ? (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border border-emerald-300 bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20">
            Live API
          </span>
        ) : undefined
      }
    >
      <div className="space-y-5 pb-24">
        {/* Error notification banner if request failed */}
        {errorMessage && (
          <div className="p-3 rounded-lg border border-rose-300 bg-rose-50 text-xs text-[#8a1858] dark:bg-[#b8287a]/15 dark:text-[#e879b9] dark:border-[#b8287a]/30 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangleIcon size={14} className="text-[#b8287a] shrink-0" />
              <span className="font-medium">{errorMessage}</span>
            </div>
            <button
              type="button"
              onClick={loadDashboardData}
              className="text-xs font-bold underline hover:no-underline shrink-0"
            >
              Retry
            </button>
          </div>
        )}

        {/* Clean Hub Filter */}
        <div className="flex items-center justify-end gap-2 pb-1">
          <label htmlFor="hub-select" className="text-xs font-bold text-slate-700 dark:text-zinc-300">
            Branch:
          </label>
          <select
            id="hub-select"
            value={selectedBranch}
            onChange={(e) => setSelectedBranch(e.target.value)}
            className="text-xs py-1.5 px-3 rounded-lg border border-slate-300 bg-white text-slate-900 font-bold shadow-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 dark:bg-zinc-900 dark:border-white/10 dark:text-zinc-50"
          >
            <option value="ALL">All Hubs (Dhaka Division)</option>
            <option value="Mirpur 1">Mirpur 1</option>
            <option value="Mirpur 2">Mirpur 2</option>
            <option value="EPZ">EPZ Industrial Core (DEPZ)</option>
            <option value="Gazipur">Gazipur Industrial Zone</option>
            <option value="Tejgaon">Tejgaon Commercial Hub</option>
          </select>
        </div>

        {/* ── 1. Telemetry Metric Cards Strip ──────────────── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Link to="/dispatcher/requests" className="block">
            <MetricCard
              label="Unassigned Requests"
              value={isLoading ? "—" : metrics?.unassignedRequests ?? 0}
              icon={AlertTriangleIcon}
              trend={
                (metrics?.unassignedRequests ?? 0) > 0
                  ? { direction: "down", label: "Action Needed" }
                  : { direction: "neutral", label: "Clear" }
              }
            />
          </Link>

          <Link to="/dispatcher/work-orders" className="block">
            <MetricCard
              label="Active Work Orders"
              value={isLoading ? "—" : metrics?.activeWorkOrders ?? 0}
              icon={WrenchIcon}
              trend={{ direction: "up", label: "Live Jobs" }}
            />
          </Link>

          <Link to="/dispatcher/technicians" className="block">
            <MetricCard
              label="Technicians On Duty"
              value={isLoading ? "—" : metrics?.techniciansOnDuty ?? 0}
              icon={ShieldCheckIcon}
              trend={{ direction: "neutral", label: "EPZ & Gazipur" }}
            />
          </Link>

          {metrics?.slaComplianceRate != null ? (
            <MetricCard
              label="SLA Compliance"
              value={isLoading ? "—" : `${metrics.slaComplianceRate}%`}
              icon={ClockIcon}
              alert={metrics.slaComplianceRate < 90}
              trend={
                metrics.slaComplianceRate >= 90
                  ? { direction: "up", label: "On Target" }
                  : { direction: "down", label: "Attention" }
              }
            />
          ) : (
            <MetricCard
              label="SLA Watch (Urgent)"
              value={isLoading ? "—" : metrics?.urgentSlaWatch ?? 0}
              icon={ClockIcon}
              alert={(metrics?.urgentSlaWatch ?? 0) > 0}
              trend={
                (metrics?.urgentSlaWatch ?? 0) > 0
                  ? { direction: "down", label: "Countdown Active" }
                  : { direction: "neutral", label: "Compliant" }
              }
            />
          )}
        </div>

        {/* ── Compact 1-Row Zone Status Strip ────────────────────────────── */}
        <div className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white shadow-xs dark:bg-zinc-900 dark:border-white/10 dark:shadow-none flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            {(zoneSummary.length > 0
              ? zoneSummary
              : LIVE_AVAILABILITY_ZONES.map((z) => ({ zone: z, available: 14, busy: 7 }))
            ).map((item, idx) => (
              <div key={item.zone} className="flex items-center gap-2">
                {idx > 0 && (
                  <span className="text-slate-300 dark:text-zinc-700 hidden sm:inline" aria-hidden="true">
                    |
                  </span>
                )}
                <span className="font-bold text-slate-900 dark:text-zinc-100">{item.zone}:</span>
                <span className="font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                  {item.available} free
                </span>
                <span className="text-slate-400 dark:text-zinc-600">·</span>
                <span className="font-mono font-semibold tabular-nums text-amber-700 dark:text-amber-400">
                  {item.busy} busy
                </span>
              </div>
            ))}
          </div>
          <Link
            to="/dispatcher/availability"
            className="inline-flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-400 hover:underline shrink-0"
          >
            <span>Open Zone Board</span>
            <ArrowRightIcon size={12} />
          </Link>
        </div>

        {/* ── Pending Completion Reviews Area ────────────────────────────── */}
        {pendingReviews.length > 0 && (
          <div className="rounded-xl border border-cyan-300 bg-cyan-50/70 p-3.5 sm:p-4 space-y-3 shadow-md dark:border-cyan-500/30 dark:bg-[#06b6d4]/10 dark:shadow-none">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[#06b6d4] animate-pulse" />
                <h3 className="text-xs font-bold text-cyan-950 dark:text-cyan-100 uppercase tracking-wide">
                  Pending completion reviews ({pendingReviews.length})
                </h3>
              </div>
              <span className="text-[11px] text-cyan-800 dark:text-cyan-300 font-semibold">
                Technician reports awaiting dispatcher verification
              </span>
            </div>

            <div className="divide-y divide-slate-300/80 border border-slate-300 rounded-xl bg-white shadow-xs overflow-hidden dark:divide-white/5 dark:border-white/10 dark:bg-zinc-900">
              {pendingReviews.map((order) => (
                <div
                  key={order.id}
                  className="p-3 sm:p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-emerald-50/40 dark:hover:bg-zinc-800/40 transition-colors"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono font-bold text-xs text-slate-950 dark:text-zinc-50">
                        {formatWorkOrderCode(order)}
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-cyan-50 text-cyan-800 border border-cyan-300 dark:bg-[#06b6d4]/15 dark:text-[#06b6d4] dark:border-[#06b6d4]/30">
                        Review Required
                      </span>
                      <span className="text-[11px] text-slate-600 dark:text-zinc-400 font-medium">
                        {order.category}
                      </span>
                    </div>

                    <div className="text-xs font-bold text-slate-950 dark:text-zinc-100 truncate">
                      {order.customerName} <span className="text-slate-300 dark:text-zinc-700 mx-1.5">|</span> <span className="font-medium text-slate-700 dark:text-zinc-300">{order.assetName}</span>
                    </div>

                    <div className="text-[11px] text-slate-600 dark:text-zinc-400 font-medium flex items-center gap-2">
                      <span>Technician: <strong className="text-slate-950 dark:text-zinc-100 font-bold">{order.assignedTechnicianName || "Assigned Technician"}</strong></span>
                      <span className="text-slate-300 dark:text-zinc-700">•</span>
                      <span>Submitted: {order.completionReport?.completedAt ? new Date(order.completionReport.completedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "Recently"}</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleOpenReviewModal(order)}
                    className="px-3.5 py-1.5 rounded-lg text-xs font-bold bg-[#10b981] hover:bg-[#059669] text-[#06090e] transition-all shrink-0 flex items-center justify-center gap-1.5 shadow-sm btn-press self-start sm:self-auto"
                  >
                    <span>Review report</span>
                    <ArrowRightIcon size={12} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── 2. Operational Overview: Work Order Distribution & Trade Capacity ── */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
          {/* Donut Chart: Lifecycle State Distribution */}
          <div className="lg:col-span-5 p-4 rounded-xl border border-slate-300 bg-white shadow-md dark:bg-zinc-900 dark:border-white/5 dark:shadow-none flex flex-col justify-between">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/10 pb-2.5 mb-2">
              <h3 className="text-xs font-bold text-slate-950 dark:text-zinc-50 uppercase tracking-wide">
                Work orders by status
              </h3>
              <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-slate-100 border border-slate-300 text-slate-700 dark:bg-zinc-800 dark:border-white/10 dark:text-zinc-300">
                Status
              </span>
            </div>

            <DonutChart
              data={[
                { label: "Assigned", value: 1, color: "#38bdf8" },
                { label: "In Transit", value: 1, color: "#06b6d4" },
                { label: "On Site", value: 1, color: "#10b981" },
                { label: "Unassigned", value: metrics?.unassignedRequests ?? 1, color: "#b8287a" },
                { label: "Completed", value: 1, color: "#64748b" },
              ]}
              totalLabel="Orders"
              size={125}
              strokeWidth={14}
            />

            {/* Quick Operational Telemetry Strip */}
            <div className="pt-2.5 mt-2 border-t border-slate-200 dark:border-white/10 grid grid-cols-3 gap-2 text-center">
              <div className="p-1.5 rounded-lg bg-slate-100/80 border border-slate-200 dark:bg-zinc-950 dark:border-white/10">
                <div className="text-[10px] font-medium text-slate-600 dark:text-zinc-400">In field</div>
                <div className="font-mono tabular-nums text-xs sm:text-sm font-bold text-cyan-800 dark:text-[#06b6d4]">2 Active</div>
              </div>
              <div className="p-1.5 rounded-lg bg-slate-100/80 border border-slate-200 dark:bg-zinc-950 dark:border-white/10">
                <div className="text-[10px] font-medium text-slate-600 dark:text-zinc-400">SLA target</div>
                <div className="font-mono tabular-nums text-xs sm:text-sm font-bold text-emerald-800 dark:text-emerald-400">100% Met</div>
              </div>
              <div className="p-1.5 rounded-lg bg-slate-100/80 border border-slate-200 dark:bg-zinc-950 dark:border-white/10">
                <div className="text-[10px] font-medium text-slate-600 dark:text-zinc-400">Avg transit</div>
                <div className="font-mono tabular-nums text-xs sm:text-sm font-bold text-slate-950 dark:text-zinc-50">18 min</div>
              </div>
            </div>
          </div>

          {/* Horizontal Bar Chart: 7 Canonical Service Trades Capacity */}
          <div className="lg:col-span-7 p-4 rounded-xl border border-slate-300 bg-white shadow-md dark:bg-zinc-900 dark:border-white/5 dark:shadow-none flex flex-col justify-between">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/10 pb-2.5 mb-2">
              <h3 className="text-xs font-bold text-slate-950 dark:text-zinc-50 uppercase tracking-wide">
                Trade capacity
              </h3>
              <Link to="/dispatcher/technicians" className="text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline">
                View roster
              </Link>
            </div>

            <div className="[&_[class*='bg-amber']]:!bg-cyan-500">
              <HorizontalBarChart
                data={
                  metrics?.tradeCoverage?.map((trade) => ({
                    label: trade.category,
                    value: trade.availableCount,
                    secondaryValue: trade.activeCount,
                    secondaryLabel: "busy",
                    color: "#10b981",
                    badge: trade.availableCount > 0 ? "Ready" : "Busy",
                  })) || []
                }
                valueSuffix=" avail"
              />
            </div>
          </div>
        </div>

        {/* ── 2. Urgent Emergency Action Queue (If Any) ──────────────────── */}
        {urgentRequests.length > 0 && (
          <div className="rounded-xl border border-rose-300 bg-rose-50/70 dark:border-[#b8287a]/30 dark:bg-[#b8287a]/10 p-3 sm:p-4 space-y-2.5 shadow-md dark:shadow-none">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[#b8287a] animate-ping" />
                <h3 className="text-xs font-bold text-[#8a1858] dark:text-[#e879b9] uppercase tracking-wide">
                  Incoming breakdown queue
                </h3>
              </div>
              <span className="text-xs text-[#8a1858] dark:text-[#e879b9] font-mono tabular-nums font-bold">
                {urgentRequests.length} incoming request{urgentRequests.length > 1 ? "s" : ""}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {urgentRequests.map((req) => (
                <div
                  key={req.id}
                  className="p-3 rounded-lg border border-rose-300 dark:border-[#b8287a]/30 bg-white dark:bg-zinc-900 shadow-xs flex flex-col justify-between gap-2"
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono tabular-nums font-bold text-[#8a1858] dark:text-[#e879b9]">{formatServiceRequestCode(req)}</span>
                      <span className="text-[10px] font-bold text-[#8a1858] dark:text-[#e879b9] bg-rose-100 dark:bg-[#b8287a]/20 border border-rose-300 dark:border-[#b8287a]/30 px-1.5 py-0.5 rounded">
                        {req.coveragePlan === "8hr"
                          ? "Plan A (Pay-As-You-Go)"
                          : req.coveragePlan === "247-standard"
                          ? "Plan B (Office Care)"
                          : req.coveragePlan === "custom"
                          ? "Plan D (Custom)"
                          : req.slaRemainingMinutes != null
                          ? `~${req.slaRemainingMinutes}m SLA`
                          : "30–40m SLA"}
                      </span>
                    </div>
                    <div className="text-xs font-bold text-slate-950 dark:text-zinc-50 truncate">{req.customerName || req.facilityAddress || "Customer Facility"}</div>
                    <div className="text-[11px] text-slate-600 dark:text-zinc-400 font-medium line-clamp-1">
                      {req.assetName ? `${req.assetName}: ${req.problemTitle}` : req.problemTitle}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-200 dark:border-white/10 flex items-center justify-between text-xs">
                    <span className="text-[10px] text-slate-600 dark:text-zinc-400 font-medium truncate max-w-[140px]">{req.category}</span>
                    <Link
                      to="/dispatcher/requests"
                      className="inline-flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-400 hover:underline text-[11px]"
                    >
                      Triage
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── 3. Active Work Orders Operational Ledger ─────────────────────── */}
        <div className="bg-white border border-slate-300 border-t-4 border-t-emerald-500 rounded-xl shadow-md overflow-hidden dark:bg-zinc-900 dark:border-white/5 dark:border-t-white/5 dark:shadow-none">
          <div className="p-3 sm:p-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-950 dark:text-zinc-50">Active Work Orders</h2>
            <Link
              to="/dispatcher/work-orders"
              className="text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline"
            >
              View all
            </Link>
          </div>

          <div className="w-full max-w-full overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-[13px]">
              <thead className="bg-slate-200/70 border-b-2 border-slate-300 text-slate-800 font-bold text-xs uppercase tracking-wider dark:bg-zinc-950/60 dark:border-white/5 dark:text-zinc-400">
                <tr>
                  <th className="py-2.5 px-3.5">Order ID</th>
                  <th className="py-2.5 px-3.5">Customer</th>
                  <th className="py-2.5 px-3.5">Trade & Asset</th>
                  <th className="py-2.5 px-3.5">Priority</th>
                  <th className="py-2.5 px-3.5">Status</th>
                  <th className="py-2.5 px-3.5">Assigned Technician</th>
                  <th className="py-2.5 px-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-300/80 dark:divide-white/5">
                {activeOrders.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-xs text-slate-600 dark:text-zinc-400">
                      No active work orders. Incoming requests will appear in the triage queue.
                    </td>
                  </tr>
                ) : (
                  activeOrders.map((wo) => (
                    <tr key={wo.id} className="odd:bg-white even:bg-slate-50/90 hover:bg-emerald-50/50 dark:odd:bg-zinc-900 dark:even:bg-zinc-900 dark:hover:bg-zinc-800/50 transition-colors">
                      <td className="py-3 px-3.5 font-mono font-bold text-slate-950 dark:text-zinc-50 tabular-nums">{formatWorkOrderCode(wo)}</td>
                      <td className="py-3 px-3.5 font-bold text-slate-950 dark:text-zinc-50">
                        {wo.customerName}
                      </td>
                      <td className="py-3 px-3.5">
                        <div className="font-semibold text-slate-950 dark:text-zinc-100">{wo.assetName}</div>
                        <div className="text-xs text-slate-600 dark:text-zinc-400 font-medium">{wo.category}</div>
                      </td>
                      <td className="py-3 px-3.5">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold border ${getPriorityBadge(
                            wo.priority
                          )}`}
                        >
                          {wo.priority}
                        </span>
                      </td>
                      <td className="py-3 px-3.5">{getStatusBadge(wo.status)}</td>
                      <td className="py-3 px-3.5">
                        {wo.assignedTechnicianName ? (
                          <div className="flex items-center gap-1.5">
                            <span className="w-5 h-5 rounded-full bg-slate-200 dark:bg-zinc-800 text-[10px] font-bold flex items-center justify-center shrink-0 text-slate-900 dark:text-zinc-200">
                              {wo.assignedTechnicianName.substring(0, 2).toUpperCase()}
                            </span>
                            <span className="font-bold text-slate-950 dark:text-zinc-50">{wo.assignedTechnicianName}</span>
                          </div>
                        ) : (
                          <span className="text-[#8a1858] dark:text-[#e879b9] font-bold italic">Unassigned</span>
                        )}
                      </td>
                      <td className="py-3 px-3.5 text-right">
                        {wo.status === "UNASSIGNED" ? (
                          <button
                            type="button"
                            onClick={() => handleOpenAssignModal(wo)}
                            className="px-3 py-1 rounded-lg text-xs font-bold bg-[#10b981] text-[#06090e] hover:bg-[#059669] transition-all shadow-xs btn-press"
                          >
                            Assign Tech
                          </button>
                        ) : (
                          <Link
                            to="/dispatcher/work-orders"
                            className="px-3 py-1 rounded-lg text-xs font-bold border border-slate-300 bg-white text-slate-800 hover:text-slate-950 hover:bg-slate-100 dark:border-white/10 dark:bg-zinc-800 dark:text-zinc-200 transition-all shadow-xs btn-press"
                          >
                            Inspect
                          </Link>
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

      {/* ── 5. Zone & Trade Technician Assignment Modal (Human Confirmed) ─ */}
      {selectedWorkOrder && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby={assignModalHeadingId}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in"
        >
          <div
            data-lenis-prevent
            className="w-full max-w-2xl rounded-2xl border border-slate-300 dark:border-white/10 bg-white dark:bg-zinc-900 p-5 sm:p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto"
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/10 pb-3">
              <h3 id={assignModalHeadingId} className="text-base font-bold text-slate-950 dark:text-zinc-50">
                Assign {formatWorkOrderCode(selectedWorkOrder)}
              </h3>
              <button
                type="button"
                onClick={() => setSelectedWorkOrder(null)}
                className="p-1 rounded-lg text-slate-500 hover:text-slate-950 hover:bg-slate-100 dark:text-zinc-400 dark:hover:text-zinc-50 dark:hover:bg-zinc-800"
              >
                <XIcon size={16} />
              </button>
            </div>

            {/* Compact Summary */}
            <div className="p-3 rounded-xl border border-slate-200 bg-slate-50 dark:bg-zinc-950 dark:border-white/10 text-xs space-y-0.5">
              <div className="font-semibold text-slate-950 dark:text-zinc-50">
                {(selectedWorkOrder.customerName || "Customer Facility")} · {selectedWorkOrder.category}
              </div>
              <div className="text-slate-600 dark:text-zinc-400 truncate">
                {selectedWorkOrder.problemSummary || selectedWorkOrder.assetName || "Service breakdown reported"}
              </div>
            </div>

            {assignmentSuccess && (
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-800 dark:bg-emerald-500/10 dark:border-emerald-500/30 dark:text-emerald-300 text-center font-bold text-xs">
                ✓ {assignmentSuccess}
              </div>
            )}

            <ZoneTradeMatchPanel
              zone={assignZone}
              trade={selectedWorkOrder.category}
              availability={zoneAvailability}
              isLoading={isLoadingMatches}
              error={availabilityError}
              onRetry={() => loadModalAvailability(selectedWorkOrder, assignZone)}
              onAssign={assignmentSuccess ? undefined : handleQuickAssign}
              assigningTechId={assigningTechId}
              zoneOptions={Array.from(
                new Set([
                  ...LIVE_AVAILABILITY_ZONES,
                  ...(extractZoneFromAddress(selectedWorkOrder.facilityAddress, selectedWorkOrder.zone)
                    ? [extractZoneFromAddress(selectedWorkOrder.facilityAddress, selectedWorkOrder.zone)!]
                    : []),
                ])
              )}
              onZoneChange={(nextZone) => {
                setAssignZone(nextZone);
                loadModalAvailability(selectedWorkOrder, nextZone);
              }}
            />

            {/* Modal Actions */}
            <div className="pt-3 border-t border-slate-200 dark:border-white/10 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setSelectedWorkOrder(null)}
                className="px-3.5 py-1.5 rounded-lg text-xs font-bold border border-slate-300 bg-white text-slate-800 hover:text-slate-950 hover:bg-slate-100 dark:border-white/10 dark:bg-zinc-800 dark:text-zinc-200 transition-colors btn-press shadow-xs"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Dispatcher Completion Report Review Modal ────────────────────── */}
      {reviewingOrder && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in"
        >
          <div
            data-lenis-prevent
            className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-300 dark:border-white/10 bg-white dark:bg-zinc-900 p-5 shadow-2xl space-y-4 text-slate-950 dark:text-zinc-50"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-white/10 pb-3">
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-bold font-heading text-slate-950 dark:text-zinc-50">
                  Review Completion · {formatWorkOrderCode(reviewingOrder)}
                </h3>
                <p className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5 font-medium truncate">
                  {reviewingOrder.customerName} · {reviewingOrder.assignedTechnicianName || "Assigned Technician"}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setReviewingOrder(null)}
                aria-label="Close review modal"
                className="p-1 rounded-md text-slate-500 hover:text-slate-950 hover:bg-slate-100 dark:text-zinc-400 dark:hover:text-zinc-50 dark:hover:bg-zinc-800 shrink-0"
              >
                <XIcon size={15} />
              </button>
            </div>

            {/* Error or Success Notice */}
            {reviewError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-xs text-[#8a1858] dark:bg-[#b8287a]/15 dark:text-[#e879b9] dark:border-[#b8287a]/30 flex items-center gap-2">
                <AlertTriangleIcon size={14} className="text-[#b8287a] shrink-0" />
                <span className="font-semibold">{reviewError}</span>
              </div>
            )}
            {reviewActionSuccess && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-300 text-xs text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300 dark:border-emerald-500/20 flex items-center gap-2 font-bold">
                <CheckIcon size={14} className="text-emerald-600 shrink-0" />
                <span>{reviewActionSuccess}</span>
              </div>
            )}

            {/* Scannable Report Fields */}
            <div className="space-y-3 text-xs">
              <div className="p-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-zinc-950 space-y-1">
                <span className="font-bold text-[11px] uppercase tracking-wider text-emerald-700 dark:text-emerald-400 block">
                  Work done
                </span>
                <p className="text-slate-900 dark:text-zinc-100 font-medium leading-relaxed">
                  {stripLegacyLaborTag(
                    reviewingOrder.completionReport?.workPerformed ||
                      reviewingOrder.completionReport?.notes ||
                      reviewingOrder.workNotes
                  ) || "Completed on site."}
                </p>
              </div>

              <div className="p-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-zinc-950 space-y-1">
                <span className="font-bold text-[11px] uppercase tracking-wider text-slate-600 dark:text-zinc-400 block">
                  Parts Used
                </span>
                <p className="text-xs text-slate-900 dark:text-zinc-100 font-medium">
                  {cleanPartsDisplay(
                    reviewingOrder.completionReport?.partsUsed ||
                      reviewingOrder.completionReport?.materialsUsed
                  ) || "None"}
                </p>
              </div>

              {/* Compact Final Bill Preview */}
              {reviewBillPreview && (
                <div className="p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-500/25 bg-emerald-50/50 dark:bg-zinc-950 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[11px] uppercase tracking-wider text-emerald-800 dark:text-emerald-400">
                      Final Bill Preview
                    </span>
                  </div>

                  <p className="text-[11px] font-medium text-slate-700 dark:text-zinc-300">
                    {getBillingPlanRuleLabel(reviewingOrder.coveragePlan)}
                  </p>

                  {reviewBillPreview.isPayAsYouGo && (
                    <div className="flex items-center justify-between gap-3">
                      <label
                        htmlFor="confirm-labor-fee"
                        className="text-xs font-semibold text-slate-700 dark:text-zinc-300"
                      >
                        Technician Fee (৳)
                      </label>
                      <input
                        id="confirm-labor-fee"
                        type="number"
                        min="0"
                        step="1"
                        inputMode="numeric"
                        value={confirmedLaborFee}
                        onChange={(e) => setConfirmedLaborFee(e.target.value)}
                        className="w-28 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-white/10 bg-white dark:bg-zinc-900 text-xs font-mono tabular-nums text-right text-slate-950 dark:text-zinc-50 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                      />
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-3">
                    <label
                      htmlFor="confirm-extra-cost"
                      className="text-xs font-semibold text-slate-700 dark:text-zinc-300"
                    >
                      Extra Parts Cost (৳)
                    </label>
                    <input
                      id="confirm-extra-cost"
                      type="number"
                      min="0"
                      step="1"
                      inputMode="numeric"
                      value={confirmedExtraPartsCost}
                      onChange={(e) => setConfirmedExtraPartsCost(e.target.value)}
                      className="w-28 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-white/10 bg-white dark:bg-zinc-900 text-xs font-mono tabular-nums text-right text-slate-950 dark:text-zinc-50 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                    />
                  </div>

                  <div className="pt-2 border-t border-emerald-200/80 dark:border-white/10 flex items-center justify-between text-xs font-bold text-slate-950 dark:text-zinc-50">
                    <span>Invoice Total</span>
                    <span className="font-mono tabular-nums text-sm text-emerald-700 dark:text-emerald-400">
                      ৳{reviewBillPreview.totalAmount.toLocaleString("en-BD")}
                    </span>
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="note-for-customer" className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                  Note for customer (optional)
                </label>
                <input
                  id="note-for-customer"
                  type="text"
                  value={noteForCustomer}
                  onChange={(e) => setNoteForCustomer(e.target.value)}
                  placeholder="Optional note shown on customer completion card..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-white/10 bg-slate-50 dark:bg-zinc-950 text-xs text-slate-950 dark:text-zinc-50 placeholder:text-slate-400 focus:bg-white dark:focus:bg-zinc-950 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>

              {/* Correction Reason Drawer */}
              {showCorrectionInput && (
                <div className="p-3 rounded-xl border border-cyan-300 bg-cyan-50/70 dark:border-cyan-500/30 dark:bg-[#06b6d4]/10 space-y-2 animate-fade-in">
                  <label htmlFor="correction-reason" className="font-bold text-cyan-950 dark:text-cyan-100 block text-xs">
                    Correction reason:
                  </label>
                  <textarea
                    id="correction-reason"
                    rows={2}
                    value={correctionReason}
                    onChange={(e) => setCorrectionReason(e.target.value)}
                    placeholder="Specify what needs to be updated..."
                    className="w-full p-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-950 placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-cyan-500 dark:bg-zinc-950 dark:border-white/10 dark:text-zinc-50"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowCorrectionInput(false)}
                      className="px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:text-slate-950 dark:text-zinc-300 dark:hover:text-zinc-100"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleRequestCorrection}
                      disabled={isReviewSubmitting}
                      className="px-3 py-1 rounded-lg bg-[#06b6d4] hover:bg-[#0891b2] text-white font-bold text-xs shadow-xs btn-press"
                    >
                      {isReviewSubmitting ? "Returning..." : "Send Back"}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Modal Actions */}
            <div className="pt-3 border-t border-slate-200 dark:border-white/10 flex items-center justify-between gap-2">
              <div>
                {!showCorrectionInput && (
                  <button
                    type="button"
                    onClick={() => setShowCorrectionInput(true)}
                    className="px-3 py-1.5 rounded-xl border border-cyan-300 text-cyan-800 bg-cyan-50 hover:bg-cyan-100 dark:border-cyan-500/30 dark:text-[#06b6d4] dark:bg-[#06b6d4]/15 text-xs font-bold transition-all shadow-xs btn-press"
                  >
                    Request Correction
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setReviewingOrder(null)}
                  className="px-3.5 py-1.5 rounded-xl text-xs font-bold border border-slate-300 bg-white text-slate-800 hover:text-slate-950 hover:bg-slate-100 dark:border-white/10 dark:bg-zinc-800 dark:text-zinc-200 transition-colors btn-press shadow-xs"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={handleApproveReport}
                  disabled={isReviewSubmitting}
                  className="px-4 py-1.5 rounded-xl text-xs font-bold bg-[#10b981] hover:bg-[#059669] text-[#06090e] transition-all shadow-sm flex items-center gap-1.5 disabled:opacity-50 btn-press"
                >
                  <CheckIcon size={13} />
                  <span>{isReviewSubmitting ? "Approving..." : "Approve & Complete"}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
};
