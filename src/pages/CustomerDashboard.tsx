import { useState, useEffect, useMemo } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Layout } from "../components/Layout";
import { useAuth } from "../context/AuthContext";
import {
  ServiceRequest,
  PriorityLevel,
  ServiceCategory,
  CoveragePlanId,
  CANONICAL_SERVICE_CATEGORIES,
  WorkOrderCompletionReport,
  CustomerPurchase,
  DispatcherContactSummary,
  Invoice,
} from "../types";
import { customerService } from "../services/customerService";
import { formatServiceRequestCode } from "../services/dispatcherService";
import { operationalStore } from "../services/operationalStore";
import {
  SubscriptionEntitlement,
} from "../services/subscriptionService";
import { formatBdt } from "../config/coveragePricing";
import { clearPendingPlan, doesSubscriptionSupersedePending, getPendingPlan } from "../utils/pendingPlan";
import { DemonstrationReceiptModal } from "../components/DemonstrationReceiptModal";
import { CustomerFeedbackModal } from "../components/CustomerFeedbackModal";
import { FairBillingPolicy } from "../components/FairBillingPolicy";
import { notificationService } from "../services/notificationService";
import { getMessagesRouteForRole } from "../services/messageService";
import { extractCompletedWorkCardDetails } from "../utils/completionReport";
import { calculateWorkOrderInvoiceTotal } from "../utils/billing";
import {
  ClockIcon,
  CheckCircleIcon,
  ArrowRightIcon,
  XIcon,
  SearchIcon,
  RefreshCwIcon,
  ShieldCheckIcon,
  StarIcon,
  SendIcon,
  PhoneIcon,
  MessageSquareIcon,
} from "../components/Icons";

export interface CustomerViewRequest {
  id: string;
  displayCode: string;
  category: ServiceCategory;
  asset: string;
  facilityAddress?: string;
  problem: string;
  description: string;
  priority: PriorityLevel;
  coveragePlan?: CoveragePlanId;
  displayStatus:
    | "NEW"
    | "REVIEWING"
    | "ASSIGNED"
    | "TRAVELLING"
    | "ON_SITE"
    | "WORK_COMPLETED_AWAITING_CONFIRMATION"
    | "COMPLETED"
    | "CANCELLED";
  submittedDate: string;
  rawSubmittedAt: string;
  arrivalSlaWindow?: string;
  assignedTech?: string;
  assignedTechStatus?: string;
  dispatcher?: DispatcherContactSummary;
  workOrderId?: string;
  workNotes?: string;
  completionReport?: WorkOrderCompletionReport;
}

const DEFAULT_DISPATCH_DESK: DispatcherContactSummary = {
  id: null,
  name: "VoltOps Dispatch Desk",
  role: "DISPATCHER",
  phone: "+880 1700-000100",
  email: "dispatch@voltops.io",
  channel: "DISPATCH_DESK",
};

function formatTechnicianStatusLabel(status?: string, fallbackDisplayStatus?: string): string {
  const s = (status || fallbackDisplayStatus || "").toUpperCase();
  if (s === "TRAVELLING") return "En Route";
  if (s === "ON_SITE" || s === "ON_JOB") return "On Site";
  if (s === "COMPLETED" || s === "WORK_COMPLETED_AWAITING_CONFIRMATION") return "Completed";
  if (s === "AVAILABLE") return "Assigned";
  return "Assigned";
}

interface CustomerDashboardProps {
  initialView?: "recent" | "all";
}

export function CustomerDashboard({ initialView }: CustomerDashboardProps) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const viewParam = searchParams.get("view");

  const [requests, setRequests] = useState<CustomerViewRequest[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedRequest, setSelectedRequest] = useState<CustomerViewRequest | null>(null);

  // Auto-select first active request by default when loaded
  useEffect(() => {
    if (!selectedRequest && requests.length > 0) {
      const firstActive = requests.find(
        (r) => r.displayStatus !== "COMPLETED" && r.displayStatus !== "CANCELLED"
      );
      setSelectedRequest(firstActive || requests[0]);
    }
  }, [requests, selectedRequest]);

  // View state: 'active' (default operational screen) vs 'history' (progressive disclosure archive)
  const [showHistory, setShowHistory] = useState<boolean>(
    initialView === "all" || viewParam === "all"
  );

  // Filter States for Service History
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [priorityFilter, setPriorityFilter] = useState<string>("ALL");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");

  // Subscription Credit State (populated from live GET /api/customers/subscription)
  const [subscription, setSubscription] = useState<SubscriptionEntitlement>({
    hasActiveSubscription: false,
    planId: null,
    planName: "Loading Plan...",
    includedVisits: 0,
    usedVisits: 0,
    remainingVisits: 0,
    billingCycleResetDate: new Date().toISOString(),
    isExhausted: false,
    isNegotiated: false,
    needsConfiguration: false,
    statusMessage: "Checking subscription status...",
    eligibleWorkOrderIds: [],
  });

  // Purchases & Receipts State
  const [purchases, setPurchases] = useState<CustomerPurchase[]>(() =>
    operationalStore.getPurchases(user?.id)
  );
  const [activeReceipt, setActiveReceipt] = useState<CustomerPurchase | null>(null);

  // Extra service pack quote modal state
  const [showQuotationModal, setShowQuotationModal] = useState(false);
  const [quotationRequested, setQuotationRequested] = useState(false);
  const [showFairBillingModal, setShowFairBillingModal] = useState(false);

  // Dedicated Modals State
  const [activeFeedbackOrder, setActiveFeedbackOrder] = useState<CustomerViewRequest | null>(null);
  const [dispatcherCallModal, setDispatcherCallModal] = useState<DispatcherContactSummary | null>(null);
  const paymentParam = (searchParams.get("payment") || "").toLowerCase();
  const [paymentStatusBanner, setPaymentStatusBanner] = useState<{
    tone: "success" | "error" | "warning";
    text: string;
  } | null>(null);

  // Persistent dismissed feedback tracking
  const [dismissedFeedbackWos, setDismissedFeedbackWos] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem("voltops_dismissed_feedback_wos");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  // Inline star-only rating state persisted per request ID
  const [starRatings, setStarRatings] = useState<Record<string, number>>(() => {
    try {
      const raw = localStorage.getItem("voltops_star_ratings_v1");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") return parsed;
      }
    } catch {}
    return {};
  });
  const [hoverStar, setHoverStar] = useState<number | null>(null);

  const handleRateStar = (req: CustomerViewRequest, rating: number) => {
    setStarRatings((prev) => {
      const next = { ...prev, [req.id]: rating };
      try {
        localStorage.setItem("voltops_star_ratings_v1", JSON.stringify(next));
      } catch {}
      return next;
    });
    const feedbackKey = req.workOrderId || req.id;
    notificationService.submitFeedback({
      workOrderId: feedbackKey,
      rating,
      comment: "",
      submittedAt: new Date().toISOString(),
      customerName: user?.name,
    });
  };

  const handleDismissFeedback = (workOrderId?: string) => {
    if (workOrderId) {
      setDismissedFeedbackWos((prev) => {
        const next = Array.from(new Set([...prev, workOrderId]));
        try {
          localStorage.setItem("voltops_dismissed_feedback_wos", JSON.stringify(next));
        } catch {}
        return next;
      });
    }
    setActiveFeedbackOrder(null);
  };

  // Global keyboard accessibility: Escape closes any open modal
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setActiveFeedbackOrder(null);
        setShowQuotationModal(false);
        setShowFairBillingModal(false);
        setActiveReceipt(null);
        setDispatcherCallModal(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  useEffect(() => {
    if (paymentParam === "success") {
      clearPendingPlan();
      setPaymentStatusBanner({
        tone: "success",
        text: "Payment confirmed! Your coverage plan is now active.",
      });
      loadCustomerData();
    } else if (paymentParam === "fail" || paymentParam === "failed") {
      setPaymentStatusBanner({
        tone: "error",
        text: "SSLCommerz payment failed or could not be verified. Please try again from Billing or Checkout.",
      });
    } else if (paymentParam === "cancel" || paymentParam === "cancelled") {
      setPaymentStatusBanner({
        tone: "warning",
        text: "Payment was cancelled. No charge was made.",
      });
    }
  }, [paymentParam]);

  const openDispatcherMessage = (dispatcher?: DispatcherContactSummary | null, refCode?: string | null) => {
    navigate(getMessagesRouteForRole("CUSTOMER", dispatcher?.id, refCode));
  };

  function loadCustomerData() {
    setIsLoading(true);
    setError(null);

    customerService
      .getInvoices(user?.id)
      .then((invRes) => {
        setInvoices(invRes.data);
      })
      .catch(() => {});

    customerService.fetchLiveSubscription().then((liveSub) => {
      if (liveSub) {
        setSubscription(liveSub);
        if (
          liveSub.hasActiveSubscription &&
          doesSubscriptionSupersedePending(liveSub.planId, getPendingPlan())
        ) {
          clearPendingPlan();
        }
      } else {
        setSubscription({
          hasActiveSubscription: false,
          planId: null,
          planName: "No Active Plan",
          includedVisits: 0,
          usedVisits: 0,
          remainingVisits: 0,
          billingCycleResetDate: new Date().toISOString(),
          isExhausted: true,
          isNegotiated: false,
          needsConfiguration: false,
          statusMessage: "No active subscription found",
          eligibleWorkOrderIds: [],
        });
      }
    });

    customerService
      .getRequests(user?.id)
      .then((res) => {
        const rawRequests: ServiceRequest[] = res.data;
        const workOrders = operationalStore.getWorkOrders();

        const mapped: CustomerViewRequest[] = rawRequests.map((r) => {
          const linkedOrder =
            (r as any).workOrder ||
            workOrders.find((w) => w.id === r.workOrderId || w.requestId === r.id);

          let displayStatus: CustomerViewRequest["displayStatus"] = "NEW";
          let arrivalSlaWindow = "Pending review";
          let assignedTech: string | undefined = undefined;
          let assignedTechStatus: string | undefined = undefined;
          let dispatcher: DispatcherContactSummary | undefined = undefined;
          let workNotes: string | undefined = undefined;

          if (linkedOrder) {
            displayStatus = linkedOrder.status as CustomerViewRequest["displayStatus"];
            assignedTech =
              linkedOrder.assignedTechnicianName ||
              linkedOrder.assignedTechnician?.user?.name ||
              linkedOrder.assignedTechnician?.fullName ||
              linkedOrder.assignedTechnician?.name ||
              undefined;
            assignedTechStatus =
              linkedOrder.assignedTechnicianStatus ||
              linkedOrder.assignedTechnician?.status ||
              undefined;
            dispatcher = linkedOrder.dispatcher || undefined;
            workNotes = linkedOrder.workNotes;

            switch (linkedOrder.status) {
              case "UNASSIGNED":
                arrivalSlaWindow = "Work order created · Dispatching";
                displayStatus = "REVIEWING";
                break;
              case "ASSIGNED":
                arrivalSlaWindow = "Technician assigned";
                break;
              case "TRAVELLING":
                if (r.coveragePlan === "247-priority") {
                  arrivalSlaWindow = "En route · 30–40m SLA";
                } else if (r.coveragePlan === "247-standard") {
                  arrivalSlaWindow = "En route · Office Care";
                } else if (r.coveragePlan === "8hr") {
                  arrivalSlaWindow = "En route · Pay-As-You-Go";
                } else {
                  arrivalSlaWindow = "En route";
                }
                break;
              case "ON_SITE":
                arrivalSlaWindow = "On site";
                break;
              case "WORK_COMPLETED_AWAITING_CONFIRMATION":
                arrivalSlaWindow = "Work complete · Dispatcher reviewing";
                break;
              case "COMPLETED":
                arrivalSlaWindow = "Completed & verified";
                break;
              case "CANCELLED":
                arrivalSlaWindow = "Cancelled";
                break;
            }
          } else {
            const rawStatus = r.status as string;
            if (rawStatus === "COMPLETED" || rawStatus === "RESOLVED") {
              displayStatus = "COMPLETED";
              arrivalSlaWindow = "Completed & verified";
            } else if (rawStatus === "CANCELLED") {
              displayStatus = "CANCELLED";
              arrivalSlaWindow = "Cancelled";
            } else if (rawStatus === "CONVERTED" || rawStatus === "REVIEWING") {
              displayStatus = "REVIEWING";
              arrivalSlaWindow = "Reviewing candidates";
            } else {
              displayStatus = "NEW";
              if (r.coveragePlan === "247-priority") {
                arrivalSlaWindow = "30–40m SLA (Pending)";
              } else if (r.coveragePlan === "247-standard") {
                arrivalSlaWindow = "Office Care (08:00–17:00)";
              } else if (r.coveragePlan === "8hr") {
                arrivalSlaWindow = "Pay-As-You-Go (08:00–17:00)";
              } else {
                arrivalSlaWindow = "Pending review";
              }
            }
          }

          const rawDateStr =
            r.submittedAt ||
            (r as unknown as { createdAt?: string }).createdAt ||
            (r as unknown as { updatedAt?: string }).updatedAt ||
            "";
          let formattedDate = "Just now";
          if (rawDateStr) {
            const parsed = new Date(rawDateStr);
            if (!Number.isNaN(parsed.getTime())) {
              formattedDate = parsed.toLocaleDateString("en-GB", {
                day: "numeric",
                month: "short",
                hour: "2-digit",
                minute: "2-digit",
              });
            }
          }

          return {
            id: r.id,
            displayCode: formatServiceRequestCode(r),
            category: r.category,
            asset: r.assetName,
            facilityAddress: r.facilityAddress,
            problem: r.problemTitle,
            description: r.problemDescription,
            priority: r.priority,
            coveragePlan: r.coveragePlan,
            displayStatus,
            submittedDate: formattedDate,
            rawSubmittedAt: rawDateStr,
            arrivalSlaWindow,
            assignedTech,
            assignedTechStatus,
            dispatcher,
            workOrderId: linkedOrder?.id || r.workOrderId,
            workNotes,
            completionReport: linkedOrder?.completionReport
              ? {
                  ...linkedOrder.completionReport,
                  extraPartsCost:
                    linkedOrder.completionReport.extraPartsCost ??
                    (linkedOrder as any).extraPartsCost,
                  noteForCustomer:
                    linkedOrder.completionReport.noteForCustomer ??
                    linkedOrder.completionReport.dispatcherNote ??
                    (linkedOrder as any).noteForCustomer ??
                    (linkedOrder as any).dispatcherNote,
                  dispatcherApprovedBy:
                    linkedOrder.completionReport.dispatcherApprovedBy ??
                    linkedOrder.dispatcherApprovedBy ??
                    (linkedOrder as any).approvedByName,
                }
              : undefined,
          };
        });

        setRequests(mapped);

        // Auto-select first active request or refresh currently selected request
        const active = mapped.filter((r) => r.displayStatus !== "COMPLETED" && r.displayStatus !== "CANCELLED");
        setSelectedRequest((prev) => {
          if (prev) {
            const refreshed = mapped.find((m) => m.id === prev.id);
            if (refreshed) return refreshed;
          }
          return active[0] || mapped[0] || null;
        });

        // Update purchases
        setPurchases(operationalStore.getPurchases(user?.id));
      })
      .catch((err) => {
        setError(err.message || "Failed to load service requests.");
      })
      .finally(() => {
        setIsLoading(false);
      });
  }

  useEffect(() => {
    loadCustomerData();
    const unsubscribe = operationalStore.subscribe(() => {
      loadCustomerData();
    });
    return unsubscribe;
  }, [user?.id]);

  useEffect(() => {
    if (viewParam === "all") {
      setShowHistory(true);
    }
  }, [viewParam]);

  const invoicesByWorkOrder = useMemo(() => {
    const map = new Map<string, Invoice>();
    for (const inv of invoices) {
      if (inv.workOrderId) {
        map.set(inv.workOrderId, inv);
      }
    }
    return map;
  }, [invoices]);

  // Active / Ongoing Incidents
  const activeRequests = useMemo(() => {
    return requests.filter(
      (r) => r.displayStatus !== "COMPLETED" && r.displayStatus !== "CANCELLED"
    );
  }, [requests]);

  // Filtered requests for the progressive disclosure archive
  const filteredRequests = useMemo(() => {
    return requests.filter((r) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matches =
          r.id.toLowerCase().includes(q) ||
          r.displayCode.toLowerCase().includes(q) ||
          r.asset.toLowerCase().includes(q) ||
          r.problem.toLowerCase().includes(q) ||
          (r.assignedTech && r.assignedTech.toLowerCase().includes(q)) ||
          (r.workOrderId && r.workOrderId.toLowerCase().includes(q));
        if (!matches) return false;
      }

      if (statusFilter !== "ALL") {
        if (statusFilter === "ACTIVE") {
          if (r.displayStatus === "COMPLETED" || r.displayStatus === "CANCELLED") return false;
        } else if (r.displayStatus !== statusFilter) {
          return false;
        }
      }

      if (priorityFilter !== "ALL" && r.priority !== priorityFilter) {
        return false;
      }

      if (categoryFilter !== "ALL" && r.category !== categoryFilter) {
        return false;
      }

      return true;
    });
  }, [requests, searchQuery, statusFilter, priorityFilter, categoryFilter]);

  // Single Actionable Notification Identification
  const pendingFeedbackRequest = useMemo(() => {
    return requests.find(
      (r) =>
        r.displayStatus === "COMPLETED" &&
        r.workOrderId &&
        !notificationService.hasProvidedFeedback(r.workOrderId) &&
        !dismissedFeedbackWos.includes(r.workOrderId)
    );
  }, [requests, dismissedFeedbackWos]);

  const clearFilters = () => {
    setSearchQuery("");
    setStatusFilter("ALL");
    setPriorityFilter("ALL");
    setCategoryFilter("ALL");
  };

  // Helper for timeline progress calculation
  const getTimelineStepIndex = (status: CustomerViewRequest["displayStatus"]) => {
    switch (status) {
      case "NEW":
        return 0; // Logged
      case "REVIEWING":
      case "ASSIGNED":
        return 1; // Triaged & Assigned
      case "TRAVELLING":
        return 2; // En Route
      case "ON_SITE":
      case "WORK_COMPLETED_AWAITING_CONFIRMATION":
        return 3; // On Site / Awaiting Confirmation
      case "COMPLETED":
        return 4; // All steps completed & green
      case "CANCELLED":
      default:
        return 0;
    }
  };

  // High-Contrast Status Badges: VoltOps Commercial Field-Service Standards (NO YELLOW)
  const renderStatusBadge = (status: CustomerViewRequest["displayStatus"], isSelected: boolean = false) => {
    switch (status) {
      case "COMPLETED":
        return (
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
              isSelected
                ? "bg-zinc-950 text-[#10b981]"
                : "bg-emerald-50 text-emerald-800 border-emerald-300 dark:bg-[#10b981]/15 dark:text-[#10b981] dark:border-[#10b981]/30 border"
            }`}
          >
            COMPLETED
          </span>
        );
      case "TRAVELLING":
        return (
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
              isSelected
                ? "bg-zinc-950 text-[#10b981]"
                : "bg-sky-50 text-sky-800 border-sky-300 dark:bg-sky-500/15 dark:text-sky-400 dark:border-sky-500/30 border"
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-current animate-ping inline-block" />
            EN ROUTE
          </span>
        );
      case "ON_SITE":
        return (
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
              isSelected
                ? "bg-zinc-950 text-[#10b981]"
                : "bg-emerald-100 text-emerald-900 border-emerald-300 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/30 border"
            }`}
          >
            ON SITE
          </span>
        );
      case "WORK_COMPLETED_AWAITING_CONFIRMATION":
        return (
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
              isSelected
                ? "bg-zinc-950 text-[#10b981]"
                : "bg-emerald-100 text-emerald-900 border-emerald-300 dark:bg-[#10b981]/20 dark:text-[#10b981] dark:border-[#10b981]/30 border font-extrabold"
            }`}
          >
            SIGN-OFF
          </span>
        );
      case "ASSIGNED":
      case "REVIEWING":
        return (
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
              isSelected
                ? "bg-zinc-950 text-[#10b981]"
                : "bg-indigo-50 text-indigo-800 border-indigo-300 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30 border font-bold"
            }`}
          >
            ASSIGNED
          </span>
        );
      case "NEW":
      default:
        return (
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
              isSelected
                ? "bg-zinc-950 text-[#06b6d4]"
                : "bg-cyan-50 text-cyan-800 border-cyan-300 dark:bg-[#06b6d4]/15 dark:text-[#06b6d4] dark:border-[#06b6d4]/30 border font-bold"
            }`}
          >
            LOGGED
          </span>
        );
    }
  };

  const renderPriorityBadge = (priority: PriorityLevel) => {
    switch (priority) {
      case "URGENT":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-rose-50 text-rose-800 border border-rose-300 dark:bg-rose-500/20 dark:text-rose-300 dark:border-rose-500/30">
            <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
            URGENT
          </span>
        );
      case "MEDIUM":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-sky-50 text-sky-800 border border-sky-300 dark:bg-sky-500/20 dark:text-sky-300 dark:border-sky-500/30">
            MEDIUM
          </span>
        );
      case "LOW":
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-zinc-100 text-zinc-700 border border-zinc-300 dark:bg-slate-500/20 dark:text-slate-300 dark:border-transparent">
            LOW
          </span>
        );
    }
  };

  const activeRequestObj = selectedRequest || activeRequests[0] || requests[0];
  const activeStep = activeRequestObj ? getTimelineStepIndex(activeRequestObj.displayStatus) : 0;
  const timelineSteps = [
    { label: "Logged" },
    { label: "Triaged" },
    { label: "En Route" },
    { label: activeRequestObj?.displayStatus === "COMPLETED" ? "Completed" : "On Site" },
  ];

  // ── Single Active Request Rule & Telemetry Metrics ──
  const isPayAsYouGo = Boolean(subscription.isPayAsYouGo || subscription.planId === "8hr");
  const remainingVisits = subscription.remainingVisits ?? 0;
  const includedVisits = subscription.includedVisits ?? 0;
  const allowancePct =
    includedVisits > 0
      ? Math.min(100, Math.max(0, Math.round((remainingVisits / includedVisits) * 100)))
      : 0;

  const slaLabel = useMemo(() => {
    switch (subscription.planId) {
      case "247-priority":
        return "30–40 min Arrival SLA · 2 Checkups/mo";
      case "247-standard":
        return "Office Care AMC · 1 Checkup/mo · 10% off";
      case "8hr":
        return "৳350 visit fee · Pay per job";
      default:
        return "Custom Enterprise SLA";
    }
  }, [subscription.planId]);

  const completedIncidentsCount = useMemo(
    () => requests.filter((r) => r.displayStatus === "COMPLETED").length,
    [requests]
  );
  const activeIncidentsCount = activeRequests.length;

  return (
    <Layout
      title="Facility Operations"
      action={
        <Link
          to="/customer/new-request"
          className="px-4 py-2.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white dark:bg-[#10b981] dark:hover:bg-[#059669] dark:text-zinc-950 transition-all shadow-sm dark:shadow-md flex items-center gap-1.5 active:scale-[0.98]"
        >
          <span className="font-extrabold text-sm">+</span>
          <span>New Request</span>
        </Link>
      }
    >
      <div className="space-y-6 max-w-6xl">
        {paymentStatusBanner && (
          <div
            className={`rounded-xl border px-4 py-3 text-xs flex items-center justify-between gap-3 ${
              paymentStatusBanner.tone === "success"
                ? "bg-emerald-50 border-emerald-200 text-emerald-900 dark:bg-emerald-500/10 dark:border-emerald-500/25 dark:text-emerald-300"
                : paymentStatusBanner.tone === "warning"
                ? "bg-amber-50 border-amber-200 text-amber-900 dark:bg-amber-500/10 dark:border-amber-500/25 dark:text-amber-300"
                : "bg-rose-50 border-rose-200 text-rose-900 dark:bg-rose-500/10 dark:border-rose-500/25 dark:text-rose-300"
            }`}
          >
            <span className="font-semibold">{paymentStatusBanner.text}</span>
            <button
              type="button"
              onClick={() => {
                setPaymentStatusBanner(null);
                if (searchParams.has("payment")) {
                  const next = new URLSearchParams(searchParams);
                  next.delete("payment");
                  next.delete("plan");
                  next.delete("tran_id");
                  setSearchParams(next, { replace: true });
                }
              }}
              aria-label="Dismiss payment status"
              className="p-0.5 rounded hover:bg-black/5 dark:hover:bg-white/10"
            >
              <XIcon size={14} />
            </button>
          </div>
        )}

        {/* ── 1. Sleek 2-Card Visual Strip (Truthful VoltOps Telemetry) ── */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Card 1: Visit Allowance Gauge / Pay-As-You-Go Card */}
          <div className="bg-white dark:bg-zinc-900 rounded-xl p-5 border border-slate-300 dark:border-white/5 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.10)] dark:shadow-md flex items-center gap-5 border-l-4 border-l-emerald-500">
            {subscription.hasActiveSubscription && isPayAsYouGo ? (
              <div className="w-16 h-16 shrink-0 rounded-2xl bg-teal-50 dark:bg-teal-500/15 border border-teal-200 dark:border-teal-500/30 flex flex-col items-center justify-center text-center">
                <span className="text-base font-extrabold font-mono text-teal-800 dark:text-teal-300 leading-none">
                  ৳0
                </span>
                <span className="text-[10px] font-semibold text-teal-700 dark:text-teal-400 mt-0.5">
                  /mo
                </span>
              </div>
            ) : (
              /* Animated SVG Ring Gauge */
              <div className="relative w-20 h-20 shrink-0 flex items-center justify-center">
                <svg className="w-full h-full -rotate-90" viewBox="0 0 84 84">
                  <circle
                    cx="42"
                    cy="42"
                    r="34"
                    fill="none"
                    stroke="currentColor"
                    className="text-slate-200 dark:text-white/10"
                    strokeWidth="7"
                  />
                  <circle
                    cx="42"
                    cy="42"
                    r="34"
                    fill="none"
                    stroke="#10b981"
                    strokeWidth="7"
                    strokeLinecap="round"
                    strokeDasharray={213.63}
                    strokeDashoffset={213.63 - (allowancePct / 100) * 213.63}
                    className="transition-all duration-700 ease-out"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-base font-extrabold text-slate-950 dark:text-white leading-none tracking-tight">
                    {remainingVisits}
                  </span>
                  <span className="text-[9px] font-semibold text-slate-600 dark:text-zinc-500 mt-0.5">
                    /{includedVisits} left
                  </span>
                </div>
              </div>
            )}

            {/* Plan Info & SLA Window */}
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                {subscription.hasActiveSubscription && isPayAsYouGo ? (
                  <span className="text-sm font-bold text-slate-950 dark:text-white tracking-tight truncate">
                    Pay-As-You-Go
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-[#10b981]/15 dark:text-[#10b981] dark:border-[#10b981]/30 truncate">
                    {subscription.planName || "No Active Plan"}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setShowFairBillingModal(true)}
                  className="text-[11px] font-semibold text-emerald-700 dark:text-[#10b981] hover:underline shrink-0"
                >
                  Rates &rarr;
                </button>
              </div>
              {subscription.hasActiveSubscription ? (
                isPayAsYouGo ? (
                  <div className="text-xs text-slate-600 dark:text-zinc-400 font-medium truncate">
                    {slaLabel}
                  </div>
                ) : (
                  <>
                    <div className="text-sm font-bold text-slate-950 dark:text-white tracking-tight">
                      {subscription.includedVisits === null
                        ? "Negotiated Visit Allowance"
                        : `${remainingVisits} of ${includedVisits} Visits Remaining`}
                    </div>
                    <div className="text-xs text-slate-700 dark:text-zinc-400 flex items-center gap-1.5 font-medium">
                      <ClockIcon size={12} className="text-[#10b981] shrink-0" />
                      <span className="truncate">{slaLabel}</span>
                    </div>
                  </>
                )
              ) : (
                <>
                  <div className="text-sm font-bold text-slate-950 dark:text-white tracking-tight">
                    {subscription.planName === "Loading Plan..." ? "Loading subscription..." : "No Active Plan"}
                  </div>
                  {subscription.planName !== "Loading Plan..." && (
                    <Link
                      to="/checkout?plan=8hr"
                      className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-[#10b981] hover:underline"
                    >
                      Activate a Coverage Plan →
                    </Link>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Card 2: Facility Service Breakdown */}
          <div className="bg-white dark:bg-zinc-900 rounded-xl p-5 border border-slate-300 dark:border-white/5 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.10)] dark:shadow-md flex flex-col justify-between space-y-3 border-l-4 border-l-cyan-500">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-950 dark:text-white tracking-tight">Facility Service Breakdown</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-cyan-50 text-cyan-700 border border-cyan-200 dark:bg-cyan-500/10 dark:text-cyan-400 dark:border-transparent tabular-nums">{requests.length} Total Incidents</span>
            </div>

            {/* Segmented Proportional Bar */}
            <div className="space-y-1.5">
              <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-zinc-800 flex overflow-hidden gap-0.5">
                {activeIncidentsCount > 0 && (
                  <div
                    className="bg-[#06b6d4] h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${(activeIncidentsCount / (requests.length || 1)) * 100}%`,
                    }}
                    title={`${activeIncidentsCount} Active`}
                  />
                )}
                {completedIncidentsCount > 0 && (
                  <div
                    className="bg-[#10b981] h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${(completedIncidentsCount / (requests.length || 1)) * 100}%`,
                    }}
                    title={`${completedIncidentsCount} Completed`}
                  />
                )}
              </div>

              {/* Legend & Status Counts */}
              <div className="flex items-center justify-between text-[11px] text-zinc-700 dark:text-zinc-400 pt-1 font-medium">
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#06b6d4]" />
                  <span>Active ({activeIncidentsCount})</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#10b981]" />
                  <span>Completed ({completedIncidentsCount})</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-zinc-400 dark:bg-zinc-600" />
                  <span>Total Logged ({requests.length})</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ── Actionable Alerts (When Genuinely Required) ── */}
        {pendingFeedbackRequest && (
          <div className="rounded-xl border border-emerald-200 dark:border-white/5 bg-emerald-50 dark:bg-[#b8287a]/20 px-5 py-3.5 text-xs flex items-center justify-between gap-3 text-slate-900 dark:text-zinc-100 shadow-sm dark:shadow-md animate-fade-in">
            <div className="flex items-center gap-3 min-w-0">
              <StarIcon size={18} className="text-emerald-700 dark:text-[#10b981] shrink-0" fill="currentColor" />
              <span className="truncate">
                Service completed on <strong className="font-bold text-emerald-800 dark:text-emerald-400">{pendingFeedbackRequest.asset}</strong> ({pendingFeedbackRequest.displayCode}).
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleDismissFeedback(pendingFeedbackRequest.workOrderId)}
                className="text-xs font-semibold text-slate-700 hover:text-slate-950 dark:text-zinc-300 dark:hover:text-white px-2.5 py-1"
              >
                Dismiss
              </button>
              <button
                type="button"
                onClick={() => setActiveFeedbackOrder(pendingFeedbackRequest)}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white dark:bg-[#10b981] dark:text-zinc-950 transition-all shadow-sm dark:shadow-md"
              >
                Rate service
              </button>
            </div>
          </div>
        )}

        {/* ── 2. Unified Single-Page Workspace: Service Requests (35%) & Work Order Detail (65%) ── */}
        <div className="flex flex-col lg:flex-row gap-6 items-start">
          {/* ── Left Column: Service Requests List (35% width) ── */}
          <div className="w-full lg:w-[35%] space-y-4 shrink-0">
            <div className="bg-white dark:bg-zinc-900 rounded-xl p-5 space-y-4 border border-slate-300 dark:border-white/5 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.10)] dark:shadow-md">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-extrabold text-slate-950 dark:text-white tracking-tight">
                  Service Requests
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    const next = !showHistory;
                    setShowHistory(next);
                    setSearchParams(next ? { view: "all" } : {});
                  }}
                  className="text-xs font-bold text-emerald-700 dark:text-[#10b981] hover:underline flex items-center gap-1"
                >
                  <span>{showHistory ? "Hide Table" : "Archive Table"}</span>
                  <ArrowRightIcon size={12} className={showHistory ? "rotate-90 transition-transform" : "transition-transform"} />
                </button>
              </div>

              {/* Search Bar with Filter Icon */}
              <div className="relative">
                <SearchIcon size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
                <input
                  type="text"
                  placeholder="Search requests..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-9 py-2.5 rounded-lg bg-slate-50 border border-slate-300 text-slate-950 placeholder:text-slate-500 focus:bg-white focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20 dark:bg-zinc-800 dark:border-white/5 dark:text-white dark:placeholder:text-zinc-500 text-xs shadow-xs focus:outline-none transition-all"
                />
                {searchQuery ? (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  >
                    <XIcon size={13} />
                  </button>
                ) : (
                  <div className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <line x1="4" y1="21" x2="4" y2="14" />
                      <line x1="4" y1="10" x2="4" y2="3" />
                      <line x1="12" y1="21" x2="12" y2="12" />
                      <line x1="12" y1="8" x2="12" y2="3" />
                      <line x1="20" y1="21" x2="20" y2="16" />
                      <line x1="20" y1="12" x2="20" y2="3" />
                      <line x1="1" y1="14" x2="7" y2="14" />
                      <line x1="9" y1="8" x2="15" y2="8" />
                      <line x1="17" y1="16" x2="23" y2="16" />
                    </svg>
                  </div>
                )}
              </div>

              {/* Request Cards List */}
              <div className="space-y-2.5 pt-1">
                {isLoading ? (
                  <div className="p-8 text-center text-xs text-slate-500 dark:text-zinc-400">
                    <RefreshCwIcon size={16} className="inline animate-spin mr-2 text-[#10b981]" />
                    Loading requests...
                  </div>
                ) : filteredRequests.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500 dark:text-zinc-400">
                    No requests match filter.
                  </div>
                ) : (
                  filteredRequests.map((req) => {
                    const isSelected = activeRequestObj?.id === req.id;
                    return (
                      <div
                        key={req.id}
                        onClick={() => setSelectedRequest(req)}
                        className={`rounded-xl p-3 cursor-pointer transition-all duration-150 select-none border ${
                          isSelected
                            ? "bg-emerald-50/70 border-2 border-emerald-500 text-slate-900 shadow-sm dark:bg-[#10b981] dark:text-zinc-950 dark:border-[#10b981] dark:shadow-md dark:shadow-emerald-500/10"
                            : "bg-slate-50/70 hover:bg-slate-100 border border-slate-300 text-slate-900 dark:bg-zinc-800/60 dark:hover:bg-zinc-800 dark:text-white dark:border-white/5"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`font-mono text-xs font-bold tracking-tight ${
                              isSelected ? "text-emerald-950 dark:text-zinc-950" : "text-slate-800 dark:text-zinc-300"
                            }`}
                          >
                            {req.displayCode}
                          </span>
                          {renderStatusBadge(req.displayStatus, isSelected)}
                        </div>

                        <div
                          className={`text-xs font-medium truncate mt-1 ${
                            isSelected ? "text-emerald-950 dark:text-zinc-950 font-semibold" : "text-slate-900 dark:text-zinc-300"
                          }`}
                          title={req.problem}
                        >
                          {req.problem}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {/* ── Right Column: Operational Work Order Workspace (65% width) ── */}
          <div className="w-full lg:w-[65%] space-y-4 min-w-0">
            {activeRequestObj ? (
              <>
                {/* ── Detail Card 1: Request ID, Facility & 4-Step Lifecycle Timeline ── */}
                <div className="bg-white dark:bg-zinc-900 rounded-xl p-5 space-y-5 border border-slate-300 dark:border-white/5 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.10)] dark:shadow-md">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-base font-extrabold text-slate-950 dark:text-white">
                        Request {activeRequestObj.displayCode}
                      </h3>
                      {(activeRequestObj.asset || activeRequestObj.facilityAddress) && (
                        <div className="text-xs text-slate-700 dark:text-zinc-400 mt-0.5 font-medium">
                          {[activeRequestObj.asset, activeRequestObj.facilityAddress].filter(Boolean).join(" · ")}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          openDispatcherMessage(
                            activeRequestObj.dispatcher || DEFAULT_DISPATCH_DESK,
                            activeRequestObj.displayCode
                          )
                        }
                        className="w-8 h-8 rounded-lg bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 shadow-xs dark:bg-zinc-800 dark:text-[#10b981] dark:hover:bg-zinc-700 dark:border-white/5 flex items-center justify-center transition-all"
                        title="Message Dispatcher"
                        aria-label="Message Dispatcher"
                      >
                        <SendIcon size={13} />
                      </button>
                    </div>
                  </div>

                  {/* Date & Destination Banner */}
                  <div className="flex items-center justify-between text-xs pt-1">
                    <div>
                      <div className="text-[11px] text-slate-700 dark:text-zinc-400 font-medium">{activeRequestObj.submittedDate}</div>
                    </div>

                    <div className="text-center">
                      {renderStatusBadge(activeRequestObj.displayStatus)}
                    </div>

                    <div className="text-right">
                      <div className="text-[11px] text-slate-600 dark:text-zinc-400 font-medium">Target Arrival / Window</div>
                      <div className="font-extrabold text-emerald-700 dark:text-[#10b981] text-sm">
                        {activeRequestObj.arrivalSlaWindow ||
                          (subscription.planId === "247-priority" ? "30–40m Target" : "08:00–17:00 Window")}
                      </div>
                    </div>
                  </div>

                  {/* Connected Horizontal Timeline Node Stepper: Logged -> Triaged -> En Route -> On Site */}
                  <div className="relative pt-3 pb-2">
                    {/* Background Bar */}
                    <div className="absolute top-5 left-4 right-4 h-1 bg-slate-200 dark:bg-zinc-800 -translate-y-1/2 z-0 rounded-full" />
                    {/* Active Emerald Line */}
                    <div
                      className="absolute top-5 left-4 h-1 bg-[#10b981] -translate-y-1/2 z-0 rounded-full transition-all duration-500"
                      style={{
                        width: `${Math.min(94, (Math.min(activeStep, timelineSteps.length - 1) / (timelineSteps.length - 1)) * 92)}%`,
                      }}
                    />

                    {/* Nodes */}
                    <div className="relative z-10 flex justify-between">
                      {timelineSteps.map((step, idx) => {
                        const isCompleted = idx < activeStep;
                        const isCurrent = idx === activeStep;
                        return (
                          <div key={step.label} className="flex flex-col items-center text-center">
                            <div
                              className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-extrabold transition-all ${
                                isCompleted
                                  ? "bg-[#10b981] text-zinc-950 shadow-md shadow-emerald-500/20"
                                  : isCurrent
                                  ? "bg-white text-emerald-700 ring-4 ring-emerald-500 shadow-md shadow-emerald-500/20 animate-pulse dark:bg-zinc-900 dark:text-[#10b981] dark:ring-[#10b981]"
                                  : "bg-slate-200 text-slate-700 dark:bg-zinc-800 dark:text-zinc-500"
                              }`}
                            >
                              {isCompleted ? "✓" : idx + 1}
                            </div>
                            <span
                              className={`mt-2 text-[10px] font-bold tracking-wider ${
                                isCurrent
                                  ? "text-emerald-700 dark:text-[#10b981]"
                                  : isCompleted
                                  ? "text-slate-950 dark:text-white"
                                  : "text-slate-600 dark:text-zinc-500"
                              }`}
                            >
                              {step.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* ── Prominent Work Completed & Verified Card (immediately below progress bar) ── */}
                {activeRequestObj.displayStatus === "COMPLETED" && (() => {
                  const savedRating =
                    starRatings[activeRequestObj.id] ??
                    notificationService.getFeedback(activeRequestObj.workOrderId || activeRequestObj.id)?.rating ??
                    0;
                  const techName =
                    activeRequestObj.completionReport?.technicianName || activeRequestObj.assignedTech;
                  const completedDetails = extractCompletedWorkCardDetails(
                    activeRequestObj.completionReport,
                    activeRequestObj.workNotes
                  );
                  const matchedInvoice = activeRequestObj.workOrderId
                    ? invoicesByWorkOrder.get(activeRequestObj.workOrderId)
                    : undefined;
                  const fallbackBill = calculateWorkOrderInvoiceTotal({
                    coveragePlan: activeRequestObj.coveragePlan || subscription.planId,
                    extraPartsCost: completedDetails.extraPartsCost,
                  });
                  const isPaidInvoice = matchedInvoice?.status === "PAID";
                  const balanceDue = matchedInvoice
                    ? isPaidInvoice
                      ? 0
                      : matchedInvoice.totalAmount
                    : fallbackBill.totalAmount;
                  const invoiceHref = activeRequestObj.workOrderId
                    ? `/customer/invoices?workOrderId=${encodeURIComponent(activeRequestObj.workOrderId)}`
                    : "/customer/invoices";

                  return (
                    <div className="bg-emerald-50/80 dark:bg-zinc-900 rounded-xl p-5 space-y-3 border border-emerald-300 dark:border-[#10b981]/35 shadow-sm dark:shadow-md">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-800 dark:text-[#10b981] flex items-center gap-1.5">
                          <CheckCircleIcon size={15} />
                          <span>Work Completed &amp; Verified</span>
                        </div>
                        <div className="flex items-center gap-2">
                          {isPaidInvoice && (
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 dark:bg-emerald-500/15 dark:text-[#10b981] dark:border-emerald-500/30">
                              Paid
                            </span>
                          )}
                          {techName && (
                            <span className="text-xs font-semibold text-slate-800 dark:text-zinc-200">
                              {techName}
                            </span>
                          )}
                        </div>
                      </div>

                      <p className="text-xs text-slate-900 dark:text-zinc-200 font-medium leading-relaxed">
                        {completedDetails.workDone}
                      </p>

                      {completedDetails.partsUsed && (
                        <div className="text-xs text-slate-800 dark:text-zinc-300">
                          <span className="font-semibold text-slate-600 dark:text-zinc-400">Parts used: </span>
                          <span className="font-medium">{completedDetails.partsUsed}</span>
                        </div>
                      )}

                      {!isPaidInvoice && balanceDue > 0 && (
                        <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-white dark:bg-zinc-950 border border-slate-200 dark:border-white/10">
                          <span className="text-xs font-bold text-slate-950 dark:text-zinc-100 font-mono tabular-nums">
                            Balance due: ৳{balanceDue.toLocaleString("en-BD")}
                          </span>
                          <Link
                            to={invoiceHref}
                            className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white dark:bg-[#10b981] dark:hover:bg-[#34d399] dark:text-zinc-950 transition-colors shadow-xs"
                          >
                            <span>Pay Invoice</span>
                            <span aria-hidden="true">&rarr;</span>
                          </Link>
                        </div>
                      )}

                      {isPaidInvoice && matchedInvoice && (
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700 dark:text-zinc-300">
                          <span className="font-mono tabular-nums font-semibold">
                            Settled: ৳{matchedInvoice.totalAmount.toLocaleString("en-BD")}
                          </span>
                          <Link
                            to={invoiceHref}
                            className="font-semibold text-emerald-700 dark:text-[#10b981] hover:underline"
                          >
                            Receipt &rarr;
                          </Link>
                        </div>
                      )}

                      {completedDetails.dispatcherNote && (
                        <div className="text-xs text-slate-700 dark:text-zinc-300">
                          <span className="font-semibold text-slate-600 dark:text-zinc-400">Dispatcher note: </span>
                          <span>{completedDetails.dispatcherNote}</span>
                        </div>
                      )}

                      {completedDetails.approvedBy && (
                        <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                          Approved by {completedDetails.approvedBy}
                        </div>
                      )}

                      {/* Star-Only Feedback Control */}
                      <div className="pt-2 border-t border-emerald-200/80 dark:border-white/10 flex items-center justify-between gap-3">
                        {savedRating > 0 ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-900 border border-emerald-300 dark:bg-[#10b981]/20 dark:text-[#10b981] dark:border-[#10b981]/30">
                            Thank you — Rated {savedRating}/5 ★
                          </span>
                        ) : (
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-400">
                              Rate service:
                            </span>
                            <div
                              className="flex items-center gap-1"
                              onMouseLeave={() => setHoverStar(null)}
                            >
                              {[1, 2, 3, 4, 5].map((star) => {
                                const active = (hoverStar ?? 0) >= star;
                                return (
                                  <button
                                    key={star}
                                    type="button"
                                    onMouseEnter={() => setHoverStar(star)}
                                    onClick={() => handleRateStar(activeRequestObj, star)}
                                    aria-label={`Rate ${star} out of 5 stars`}
                                    className={`text-lg leading-none transition-transform hover:scale-110 focus:outline-none ${
                                      active
                                        ? "text-amber-500"
                                        : "text-slate-300 dark:text-zinc-600 hover:text-amber-400"
                                    }`}
                                  >
                                    ★
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {/* ── Detail Card 2: Assigned Technician (hidden once completed or cancelled) ── */}
                {activeRequestObj.assignedTech &&
                  activeRequestObj.displayStatus !== "COMPLETED" &&
                  activeRequestObj.displayStatus !== "CANCELLED" && (
                  <div className="bg-white dark:bg-zinc-900 rounded-xl p-5 flex items-center justify-between gap-3 border border-slate-300 dark:border-white/5 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.10)] dark:shadow-md">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-11 h-11 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold text-sm shadow-xs dark:bg-zinc-800 dark:border-[#10b981]/30 dark:text-[#10b981] flex items-center justify-center shrink-0">
                        {activeRequestObj.assignedTech
                          .split(" ")
                          .map((n) => n[0])
                          .join("")
                          .slice(0, 2)
                          .toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-extrabold text-slate-950 dark:text-white truncate">
                          {activeRequestObj.assignedTech}
                        </div>
                        <div className="text-xs text-slate-700 dark:text-zinc-400 mt-0.5 font-medium truncate">
                          {activeRequestObj.category}
                        </div>
                      </div>
                    </div>

                    <span className="shrink-0 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-50 text-emerald-800 border border-emerald-300 dark:bg-emerald-500/15 dark:text-[#10b981] dark:border-emerald-500/30">
                      {formatTechnicianStatusLabel(
                        activeRequestObj.assignedTechStatus,
                        activeRequestObj.displayStatus
                      )}
                    </span>
                  </div>
                )}

                {/* ── Sleek Dispatcher Contact Card ── */}
                {(() => {
                  const activeDispatcher = activeRequestObj.dispatcher || DEFAULT_DISPATCH_DESK;
                  const dispatcherInitials = activeDispatcher.name
                    .split(" ")
                    .filter(Boolean)
                    .map((n) => n[0])
                    .join("")
                    .slice(0, 2)
                    .toUpperCase();
                  return (
                    <div className="bg-white dark:bg-zinc-900 rounded-xl p-4 sm:p-5 flex items-center justify-between gap-3 border border-slate-300 dark:border-white/5 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.10)] dark:shadow-md">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold text-xs dark:bg-zinc-800 dark:border-[#10b981]/30 dark:text-[#10b981] flex items-center justify-center shrink-0">
                          {dispatcherInitials || "VD"}
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-slate-950 dark:text-white truncate">
                            {activeDispatcher.name}
                          </div>
                          <div className="text-xs text-slate-600 dark:text-zinc-400 font-medium">
                            Dispatcher
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setDispatcherCallModal(activeDispatcher)}
                          aria-label="Call Dispatcher"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 shadow-xs dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700 dark:border-white/10 transition-all"
                        >
                          <PhoneIcon size={13} />
                          <span>Call</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            openDispatcherMessage(activeDispatcher, activeRequestObj.displayCode)
                          }
                          aria-label="Message Dispatcher"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white dark:bg-[#10b981] dark:text-zinc-950 dark:hover:bg-[#34d399] transition-all shadow-xs"
                        >
                          <MessageSquareIcon size={13} />
                          <span>Message</span>
                        </button>
                      </div>
                    </div>
                  );
                })()}

                {/* ── Detail Card 3: Incident Details ── */}
                <div className="bg-white dark:bg-zinc-900 rounded-xl p-5 space-y-4 border border-slate-300 dark:border-white/5 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.10)] dark:shadow-md">
                  <h4 className="text-sm font-extrabold text-slate-950 dark:text-white">Incident Details</h4>

                  <div className="space-y-3 text-xs">
                    <div className="pb-3 border-b border-slate-200 dark:border-white/[0.06]">
                      <div className="font-bold text-slate-950 dark:text-white text-xs">{activeRequestObj.problem}</div>
                      <div className="text-slate-700 dark:text-zinc-400 text-[11px] mt-0.5">{activeRequestObj.description || "Routine breakdown maintenance and electrical diagnostics."}</div>
                    </div>

                    <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-white/[0.06]">
                      <div className="text-slate-600 dark:text-zinc-400 font-medium">Trade Specialty</div>
                      <div className="font-bold text-slate-950 dark:text-white">{activeRequestObj.category}</div>
                    </div>

                    <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-white/[0.06]">
                      <div className="text-slate-600 dark:text-zinc-400 font-medium">Priority Tier</div>
                      <div>{renderPriorityBadge(activeRequestObj.priority)}</div>
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <div className="font-bold text-slate-950 dark:text-white">Billing / Visit Credit</div>
                      <div className="font-extrabold text-emerald-700 dark:text-[#10b981] text-sm">
                        {isPayAsYouGo ? (
                          <span>Pay-Per-Job <span className="text-slate-600 dark:text-zinc-400 font-normal">(৳350 inspection + Flat-Rate)</span></span>
                        ) : (
                          <span>1 Visit Deducted <span className="text-slate-600 dark:text-zinc-400 font-normal">({remainingVisits} left)</span></span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <div className="bg-white dark:bg-zinc-900 rounded-xl p-12 text-center text-slate-500 dark:text-zinc-400 space-y-2 border border-slate-300 dark:border-white/5 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.10)] dark:shadow-md">
                <CheckCircleIcon size={24} className="mx-auto text-[#10b981]" />
                <div className="text-sm font-bold text-slate-900 dark:text-white">No Request Selected</div>
                <p className="text-xs">Select a request from the left list to view live tracking.</p>
              </div>
            )}
          </div>
        </div>

        {/* ── 3. Progressive Disclosure: Service History Table (When Toggled) ── */}
        {showHistory && (
          <div className="bg-white dark:bg-zinc-900 rounded-xl overflow-hidden shadow-[0_2px_10px_-3px_rgba(15,23,42,0.10)] dark:shadow-md space-y-4 p-5 border border-slate-300 dark:border-white/5 animate-fade-in">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-950 dark:text-white">Facility Service History Archive</h3>
                <p className="text-xs text-slate-700 dark:text-zinc-400">Complete historical audit trail of all logged facility requests.</p>
              </div>
              <button
                type="button"
                onClick={clearFilters}
                className="text-xs font-semibold text-slate-600 hover:text-slate-950 dark:text-zinc-400 dark:hover:text-white"
              >
                Clear all filters
              </button>
            </div>

            {/* Filter Pills */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 border border-slate-300 text-slate-950 placeholder:text-slate-500 focus:bg-white focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20 dark:bg-zinc-800 dark:border-white/5 dark:text-white text-xs shadow-xs"
              >
                <option value="ALL">All Statuses</option>
                <option value="ACTIVE">All Active</option>
                <option value="NEW">New</option>
                <option value="REVIEWING">Reviewing</option>
                <option value="ASSIGNED">Assigned</option>
                <option value="TRAVELLING">Travelling</option>
                <option value="ON_SITE">On Site</option>
                <option value="WORK_COMPLETED_AWAITING_CONFIRMATION">Awaiting Confirmation</option>
                <option value="COMPLETED">Completed</option>
                <option value="CANCELLED">Cancelled</option>
              </select>

              <select
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 border border-slate-300 text-slate-950 placeholder:text-slate-500 focus:bg-white focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20 dark:bg-zinc-800 dark:border-white/5 dark:text-white text-xs shadow-xs"
              >
                <option value="ALL">All Priorities</option>
                <option value="URGENT">Urgent</option>
                <option value="HIGH">High</option>
                <option value="MEDIUM">Medium</option>
                <option value="LOW">Low</option>
              </select>

              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 border border-slate-300 text-slate-950 placeholder:text-slate-500 focus:bg-white focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20 dark:bg-zinc-800 dark:border-white/5 dark:text-white text-xs shadow-xs"
              >
                <option value="ALL">All Categories</option>
                {CANONICAL_SERVICE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            {/* Archive Table */}
            <div className="overflow-x-auto pt-2">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-300/80 bg-slate-100 text-slate-700 font-semibold dark:border-white/[0.08] dark:bg-transparent dark:text-zinc-400">
                    <th className="py-2.5 px-3">Request ID</th>
                    <th className="py-2.5 px-3">Asset / Problem</th>
                    <th className="py-2.5 px-3">Category</th>
                    <th className="py-2.5 px-3">Priority</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Submitted</th>
                    <th className="py-2.5 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-white/[0.04]">
                  {filteredRequests.map((req) => (
                    <tr key={req.id} className="hover:bg-slate-50 dark:hover:bg-white/[0.02] text-slate-800 dark:text-zinc-200">
                      <td className="py-3 px-3 font-mono font-bold text-slate-950 dark:text-white">{req.displayCode}</td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-950 dark:text-white">{req.problem}</div>
                        <div className="text-[11px] text-slate-700 dark:text-zinc-400 font-medium">{req.asset}</div>
                      </td>
                      <td className="py-3 px-3 text-slate-700 dark:text-zinc-300 font-medium">{req.category}</td>
                      <td className="py-3 px-3">{renderPriorityBadge(req.priority)}</td>
                      <td className="py-3 px-3">{renderStatusBadge(req.displayStatus)}</td>
                      <td className="py-3 px-3 text-slate-700 dark:text-zinc-400 tabular-nums">{req.submittedDate}</td>
                      <td className="py-3 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedRequest(req);
                            window.scrollTo({ top: 0, behavior: "smooth" });
                          }}
                          className="text-xs font-bold text-emerald-700 dark:text-[#10b981] hover:underline"
                        >
                          View In Workspace
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ── 4. Compact Facility Footer Bar ── */}
        <div className="pt-2 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-600 dark:text-zinc-500 gap-3 border-t border-slate-200 dark:border-white/[0.06]">
          <div className="flex items-center gap-2">
            <ShieldCheckIcon size={14} className="text-[#10b981]" />
            <span className="font-medium">VoltOps Commercial Operations Platform</span>
          </div>

          <div className="flex items-center gap-4 flex-wrap">
            <button
              type="button"
              onClick={() => setShowFairBillingModal(true)}
              className="text-slate-700 hover:text-slate-950 dark:text-zinc-400 dark:hover:text-white transition-colors font-medium"
            >
              Fair Billing Policy
            </button>
            <Link
              to="/customer/invoices"
              className="text-slate-700 hover:text-slate-950 dark:text-zinc-400 dark:hover:text-white transition-colors font-medium"
            >
              Invoices & Billing &rarr;
            </Link>
            <button
              type="button"
              onClick={() =>
                openDispatcherMessage(
                  activeRequestObj?.dispatcher || DEFAULT_DISPATCH_DESK,
                  activeRequestObj?.displayCode || null
                )
              }
              className="text-slate-700 hover:text-slate-950 dark:text-zinc-400 dark:hover:text-white transition-colors font-medium"
            >
              Contact Dispatcher
            </button>
          </div>
        </div>
      </div>

      {/* ── All Modals (Preserved 100% Functionality) ── */}
      {activeReceipt && (
        <DemonstrationReceiptModal
          purchase={activeReceipt}
          onClose={() => setActiveReceipt(null)}
        />
      )}

      {showFairBillingModal && (
        <div
          data-lenis-prevent
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Fair Billing Policy and Sample Flat-Rate Guide"
        >
          <div className="bg-slate-50 dark:bg-zinc-950 rounded-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto p-5 sm:p-6 shadow-2xl border border-slate-300 dark:border-white/10 space-y-4">
            <div className="flex items-center justify-end">
              <button
                type="button"
                onClick={() => setShowFairBillingModal(false)}
                aria-label="Close Fair Billing Policy"
                className="p-1.5 rounded-lg text-slate-600 hover:text-slate-950 hover:bg-slate-200 dark:text-zinc-400 dark:hover:text-white dark:hover:bg-zinc-800 transition-colors"
              >
                <XIcon size={16} />
              </button>
            </div>
            <FairBillingPolicy variant="portal" defaultGuideOpen />
          </div>
        </div>
      )}

      {showQuotationModal && (
        <div data-lenis-prevent className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#1c1d22] rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-zinc-200 dark:border-white/[0.08]">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-zinc-900 dark:text-white">Purchase On-Demand Visits</h3>
              <button
                type="button"
                onClick={() => setShowQuotationModal(false)}
                className="text-zinc-400 hover:text-zinc-600 dark:hover:text-white"
              >
                <XIcon size={16} />
              </button>
            </div>
            {quotationRequested ? (
              <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-[#10b981]/15 text-zinc-900 dark:text-white text-xs space-y-2 text-center border border-emerald-200 dark:border-transparent">
                <CheckCircleIcon size={22} className="mx-auto text-[#10b981]" />
                <div className="font-bold">Quotation Request Submitted</div>
                <p className="text-zinc-600 dark:text-zinc-300">
                  A VoltOps accounts manager will contact your facility desk within 2 business hours.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setQuotationRequested(false);
                    setShowQuotationModal(false);
                  }}
                  className="mt-3 px-5 py-2 rounded-xl text-xs font-bold bg-[#10b981] text-zinc-950"
                >
                  Done
                </button>
              </div>
            ) : (
              <div className="space-y-4 text-xs">
                <p className="text-zinc-600 dark:text-zinc-300">
                  Your contract tier includes {subscription.includedVisits} routine breakdown visits per month. You may purchase supplementary visit blocks at the standardized tariff.
                </p>
                <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-[#26272e] border border-zinc-200 dark:border-transparent flex items-center justify-between">
                  <span className="text-zinc-500 dark:text-zinc-400">5-Visit Supplemental Pack</span>
                  <span className="font-bold text-zinc-900 dark:text-white">{formatBdt(25000)}</span>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowQuotationModal(false)}
                    className="px-4 py-2 rounded-xl text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuotationRequested(true)}
                    className="px-4 py-2 rounded-xl text-xs font-bold bg-[#10b981] text-zinc-950 hover:bg-[#059669]"
                  >
                    Request Quotation
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {activeFeedbackOrder && (
        <CustomerFeedbackModal
          isOpen={Boolean(activeFeedbackOrder)}
          onClose={(dismissId) => handleDismissFeedback(dismissId || activeFeedbackOrder.workOrderId)}
          workOrderId={activeFeedbackOrder.workOrderId || activeFeedbackOrder.id}
          technicianName={activeFeedbackOrder.assignedTech}
          assetName={activeFeedbackOrder.asset}
          onSubmitSuccess={() => {
            loadCustomerData();
            setActiveFeedbackOrder(null);
          }}
        />
      )}

      {dispatcherCallModal && (
        <div data-lenis-prevent className="fixed inset-0 z-[9999] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-slate-900 p-5 shadow-2xl space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/10 pb-2.5">
              <div>
                <h3 className="font-heading font-bold text-sm text-slate-950 dark:text-zinc-50">
                  Call Dispatcher
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  {dispatcherCallModal.name} ·{" "}
                  {dispatcherCallModal.channel === "ASSIGNED_DISPATCHER"
                    ? "Assigned Dispatcher"
                    : "VoltOps Dispatch Desk"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDispatcherCallModal(null)}
                className="text-xs font-semibold text-slate-500 hover:text-slate-900 dark:text-zinc-400"
              >
                Close
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-white/10 flex items-center justify-between">
                <span className="text-slate-600 dark:text-zinc-400">Dispatch Hotline</span>
                <span className="font-mono font-bold text-slate-950 dark:text-zinc-50">
                  {dispatcherCallModal.phone}
                </span>
              </div>
              <a
                href={`tel:${dispatcherCallModal.phone.replace(/[^+\d]/g, "")}`}
                className="block w-full text-center py-2 rounded-lg bg-emerald-600 text-white font-semibold hover:bg-emerald-700"
              >
                Dial {dispatcherCallModal.phone}
              </a>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}
