import React, { useState, useEffect } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import api from "../../api/axios";
import {
  COVERAGE_PLANS,
  getCoveragePlanPricing,
  formatBdt,
  CoveragePlanId,
} from "../../config/coveragePricing";
import { operationalStore } from "../../services/operationalStore";
import { customerService, normalizeCoveragePlanId, toCanonicalPlanKey } from "../../services/customerService";
import { clearPendingPlan, doesSubscriptionSupersedePending, getPendingPlan } from "../../utils/pendingPlan";
import { extractApiErrorMessage } from "../../utils/apiError";
import { CustomerPurchase } from "../../types";
import { DemonstrationReceiptModal } from "../../components/DemonstrationReceiptModal";
import { VoltOpsLoadingMark } from "../../components/VoltOpsLoadingMark";
import {
  CheckIcon,
  CheckCircleIcon,
  CreditCardIcon,
  ArrowRightIcon,
  BuildingIcon,
  ClockIcon,
  ZapIcon,
  PhoneIcon,
  MailIcon,
  LockIcon,
  XIcon,
} from "../../components/Icons";

type PaymentGatewayId = "bkash" | "nagad" | "rocket" | "sslcommerz";

interface PaymentGatewayOption {
  id: PaymentGatewayId;
  name: string;
  subtitle: string;
  badgeText: string;
  badgeBg: string;
  recommended?: boolean;
  merchantNumber: string;
  instructions: string[];
}

const PAYMENT_GATEWAYS: PaymentGatewayOption[] = [
  {
    id: "sslcommerz",
    name: "SSLCommerz (Visa / Mastercard / AMEX / bKash / Nagad)",
    subtitle: "Cards, Mobile Banking, Net Banking & Bangla QR Gateway",
    badgeText: "SSLCommerz",
    badgeBg: "bg-[#1F4B5B] text-white",
    recommended: true,
    merchantNumber: "01700-000000",
    instructions: [
      "Proceed directly to SSLCommerz Sandbox EasyCheckout to pay with Cards, Mobile Banking, or Net Banking.",
      "Authorize the exact Total Due in BDT (৳) including 5% VAT.",
      "Your subscription activates automatically upon sandbox confirmation.",
    ],
  },
  {
    id: "bkash",
    name: "bKash Payment",
    subtitle: "Instant MFS checkout via bKash App or *247#",
    badgeText: "bKash",
    badgeBg: "bg-[#E2136E] text-white",
    merchantNumber: "01700-000000",
    instructions: [
      "Open your bKash App and select Make Payment (or dial *247#).",
      "Enter Merchant Number 01700-000000 and the exact Total Due in BDT.",
      "Confirm with your bKash PIN and paste the Transaction ID below.",
    ],
  },
  {
    id: "nagad",
    name: "Nagad Payment",
    subtitle: "Fast merchant payment via Nagad App or *167#",
    badgeText: "Nagad",
    badgeBg: "bg-[#F26522] text-white",
    merchantNumber: "01700-000000",
    instructions: [
      "Open your Nagad App and tap Merchant Pay (or dial *167#).",
      "Send the exact Total Due to Merchant Number 01700-000000.",
      "Copy the confirmed Transaction ID and enter it below to verify.",
    ],
  },
  {
    id: "rocket",
    name: "Rocket",
    subtitle: "Dutch-Bangla Bank Rocket mobile banking",
    badgeText: "Rocket",
    badgeBg: "bg-[#8C3494] text-white",
    merchantNumber: "01700-000000",
    instructions: [
      "Open Rocket App or dial *322# and choose Merchant Pay.",
      "Enter VoltOps Merchant Number 01700-000000 and the exact BDT amount.",
      "Enter the generated Transaction ID below to complete verification.",
    ],
  },
];

const VALID_DEMO_TXN_REGEX = /^(VOLT|TXN)[A-Z0-9]{4,}$/i;
function isValidTransactionId(raw: string): boolean {
  const normalized = raw.trim().toUpperCase();
  if (!normalized) return false;
  if (normalized === "VOLT2026TXN" || normalized === "8N70O2M4RB") return true;
  return VALID_DEMO_TXN_REGEX.test(normalized);
}

export function Checkout() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const paymentStatusParam = (searchParams.get("payment") || "").toLowerCase();
  const isPaymentSuccess = paymentStatusParam === "success";
  const isPaymentCancelled = paymentStatusParam === "cancel" || paymentStatusParam === "cancelled";
  const isPaymentFailed = paymentStatusParam === "fail" || paymentStatusParam === "failed";
  const returnedTranId = searchParams.get("tran_id") || "";

  // Selected plan determination: URL query param -> pendingPlan storage -> default Plan C
  const rawPlan =
    searchParams.get("plan") ||
    searchParams.get("package") ||
    getPendingPlan() ||
    "247-priority";
  const [selectedPlanId, setSelectedPlanId] = useState<CoveragePlanId>(
    normalizeCoveragePlanId(rawPlan)
  );

  const planPricing = getCoveragePlanPricing(selectedPlanId);

  // Billing period state
  const [billingPeriod, setBillingPeriod] = useState<"Monthly" | "Annual">("Monthly");

  // Facility and contact info (pre-populated or editable)
  const [facilityName, setFacilityName] = useState(user?.company || "Apex Spinning & Weaving Mills, Savar");
  const [contactName, setContactName] = useState(user?.name || "Apex Facility Manager");
  const [contactEmail, setContactEmail] = useState(user?.email || "facility@apexmills.com");
  const [facilityAddress, setFacilityAddress] = useState("Plot 14-18, Sector 3, Savar DEPZ, Dhaka");
  const [contactPhone, setContactPhone] = useState("+880 1711-234567");

  // Payment processing lifecycle state
  const [selectedGatewayId, setSelectedGatewayId] = useState<PaymentGatewayId>("sslcommerz");
  const [isVerifyModalOpen, setIsVerifyModalOpen] = useState(false);
  const [sslcommerzRedirecting, setSslcommerzRedirecting] = useState(false);
  const [directActivating, setDirectActivating] = useState(false);
  const [gatewaySuccessNotice, setGatewaySuccessNotice] = useState<string | null>(
    isPaymentSuccess
      ? "SSLCommerz payment confirmed! Your coverage plan is now active."
      : null
  );
  const [gatewayNotice, setGatewayNotice] = useState<string | null>(
    isPaymentCancelled
      ? "SSLCommerz payment was cancelled. No charge was made — you can retry below."
      : isPaymentFailed
      ? "SSLCommerz payment failed or could not be verified. Please try again."
      : null
  );
  const [transactionIdInput, setTransactionIdInput] = useState("");
  const [txnError, setTxnError] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<"number" | "amount" | null>(null);
  const [checkoutStep, setCheckoutStep] = useState<"form" | "processing" | "success">(
    isPaymentSuccess ? "success" : "form"
  );
  const [completedPurchase, setCompletedPurchase] = useState<CustomerPurchase | null>(null);
  const [showReceiptModal, setShowReceiptModal] = useState(false);

  const selectedGateway =
    PAYMENT_GATEWAYS.find((g) => g.id === selectedGatewayId) || PAYMENT_GATEWAYS[0];

  const isPayAsYouGo = selectedPlanId === "8hr" || planPricing.monthlyBdtPrice === 0;

  // Arithmetic calculations in BDT
  const baseMonthlyPrice = planPricing.monthlyBdtPrice ?? 0;
  const multiplier = !isPayAsYouGo && billingPeriod === "Annual" ? 12 * 0.9 : 1; // 10% discount for annual on paid AMC/SLA plans
  const baseAmount = Math.round(baseMonthlyPrice * multiplier);
  const vatAmount = isPayAsYouGo ? 0 : Math.round(baseAmount * 0.05); // 5% VAT on monthly/annual plans
  const totalAmount = baseAmount + vatAmount;

  useEffect(() => {
    let active = true;
    if (isPaymentSuccess) {
      clearPendingPlan();
      setGatewaySuccessNotice("SSLCommerz payment confirmed! Your coverage plan is now active.");
      setGatewayNotice(null);
      setCheckoutStep("success");
    } else if (isPaymentCancelled) {
      setGatewayNotice("SSLCommerz payment was cancelled. No charge was made — you can retry below.");
    } else if (isPaymentFailed) {
      setGatewayNotice("SSLCommerz payment failed or could not be verified. Please try again.");
    }

    customerService.fetchLiveSubscription().then((liveSub) => {
      if (!active || !liveSub?.hasActiveSubscription) return;
      const pending = getPendingPlan();
      if (isPaymentSuccess || doesSubscriptionSupersedePending(liveSub.planId, pending)) {
        clearPendingPlan();
      }
      if (isPaymentSuccess && liveSub.planId) {
        const activePricing = getCoveragePlanPricing(liveSub.planId);
        const activeIsPayg = liveSub.planId === "8hr" || activePricing.monthlyBdtPrice === 0;
        const activeBase = activePricing.monthlyBdtPrice ?? baseAmount;
        const activeVat = activeIsPayg ? 0 : Math.round(activeBase * 0.05);
        setSelectedPlanId(liveSub.planId);
        setCompletedPurchase((prev) =>
          prev || {
            purchaseId: `PUR-${Date.now().toString().slice(-6)}`,
            receiptId: `REC-${activeIsPayg ? "PAYG" : "SSLCZ"}-${Date.now().toString().slice(-6)}`,
            date: new Date().toISOString(),
            customerId: user?.id || "cust-epz-01",
            customerName: user?.name || contactName,
            company: user?.company || facilityName,
            facilityAddress,
            planId: liveSub.planId!,
            planName: activePricing.name,
            includedVisits: activePricing.includedVisits ?? liveSub.includedVisits ?? null,
            arrivalSla: activePricing.arrivalSlaLabel,
            billingPeriod: activeIsPayg ? "Monthly" : billingPeriod,
            amount: activeBase,
            vatAmount: activeVat,
            totalAmount: activeBase + activeVat,
            currency: "BDT",
            paymentMethod: activeIsPayg ? "DIRECT_ACTIVATION" : "REAL_GATEWAY",
            paymentStatus: activeIsPayg ? "ACTIVE_FREE" : "DEMO_PAID",
            gatewayName: activeIsPayg ? "Direct Activation (৳0/mo)" : "SSLCommerz Sandbox",
            transactionId: returnedTranId || `${activeIsPayg ? "PAYG" : "SSLCZ"}-${Date.now().toString().slice(-6)}`,
          }
        );
      }
    });
    return () => {
      active = false;
    };
  }, [isPaymentSuccess, isPaymentCancelled, isPaymentFailed, returnedTranId]);

  function handleCopyValue(field: "number" | "amount", value: string) {
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(value).catch(() => {});
    }
    setCopiedField(field);
    setTimeout(() => setCopiedField((prev) => (prev === field ? null : prev)), 1800);
  }

  async function handleActivatePayAsYouGo() {
    if (checkoutStep !== "form" || completedPurchase || directActivating) return;
    setDirectActivating(true);
    setTxnError(null);
    setGatewayNotice(null);

    const suffix = Date.now().toString().slice(-6);
    let resolvedTranId = `PAYG-${suffix}`;

    try {
      const res = await api.post<{
        activated?: boolean;
        mode?: string;
        planCode?: string;
        tranId?: string;
        gatewayUrl?: string;
        data?: {
          activated?: boolean;
          mode?: string;
          tranId?: string;
          gatewayUrl?: string;
        };
      }>("/customers/subscription/sslcommerz/init", {
        plan: toCanonicalPlanKey(planPricing.id),
        billingCycle: "Monthly",
        facilityName: facilityName.trim() || user?.company || undefined,
        facilityAddress: facilityAddress.trim() || undefined,
        contactPhone: contactPhone.trim() || undefined,
      });

      const payload = res?.data?.data ?? res?.data;
      if (payload?.tranId) {
        resolvedTranId = payload.tranId;
      }

      // Live backend returns { activated: true, mode: "zero_fee_direct", ... } without external redirect
      if (payload?.mode === "zero_fee_direct" || payload?.activated) {
        setGatewaySuccessNotice(
          "Pay-As-You-Go activated! No monthly fee — submit breakdown requests anytime."
        );
      }
    } catch (err: any) {
      const isNetworkOrUnmounted =
        !err?.response || err?.code === "ERR_NETWORK" || err?.response?.status === 404;
      if (!isNetworkOrUnmounted) {
        setGatewayNotice(
          extractApiErrorMessage(err, "Failed to activate Pay-As-You-Go plan. Please try again.")
        );
        setDirectActivating(false);
        return;
      }
      // Graceful fallback when running against offline local preview
      setGatewaySuccessNotice(
        "Pay-As-You-Go activated! No monthly fee — pay per job with ৳350 inspection + Flat-Rate pricing."
      );
    }

    const newPurchase: CustomerPurchase = {
      purchaseId: `PUR-${suffix}`,
      receiptId: `REC-PAYG-${suffix}`,
      date: new Date().toISOString(),
      customerId: user?.id || "cust-epz-01",
      customerName: contactName.trim() || user?.name || "Commercial Facility Manager",
      company: facilityName.trim() || user?.company || "Apex Spinning & Weaving Mills",
      facilityAddress: facilityAddress.trim() || "Plot 14-18, Sector 3, Savar DEPZ, Dhaka",
      planId: "8hr",
      planName: planPricing.name,
      includedVisits: null,
      arrivalSla: planPricing.arrivalSlaLabel,
      billingPeriod: "Monthly",
      amount: 0,
      vatAmount: 0,
      totalAmount: 0,
      currency: "BDT",
      paymentMethod: "DIRECT_ACTIVATION",
      paymentStatus: "ACTIVE_FREE",
      gatewayName: "Direct Activation (৳0/mo)",
      transactionId: resolvedTranId,
    };

    operationalStore.addPurchase(newPurchase);
    clearPendingPlan();
    setCompletedPurchase(newPurchase);
    setCheckoutStep("success");
    setDirectActivating(false);
  }

  async function handleOpenPaymentModal() {
    if (isPayAsYouGo) {
      await handleActivatePayAsYouGo();
      return;
    }
    if (checkoutStep !== "form" || completedPurchase || sslcommerzRedirecting) return;
    setTxnError(null);
    setGatewayNotice(null);
    if (selectedGatewayId === "sslcommerz") {
      setSslcommerzRedirecting(true);
      try {
        const res = await api.post<{
          activated?: boolean;
          mode?: string;
          tranId?: string;
          gatewayUrl?: string;
          data?: { activated?: boolean; mode?: string; tranId?: string; gatewayUrl?: string };
        }>("/customers/subscription/sslcommerz/init", {
          plan: toCanonicalPlanKey(planPricing.id),
          billingCycle: billingPeriod,
          facilityName: facilityName.trim() || user?.company || undefined,
          facilityAddress: facilityAddress.trim() || undefined,
          contactPhone: contactPhone.trim() || undefined,
        });
        const payload = res?.data?.data ?? res?.data;
        if (payload?.mode === "zero_fee_direct" || payload?.activated) {
          clearPendingPlan();
          setGatewaySuccessNotice("Your coverage plan is now active.");
          setCheckoutStep("success");
          return;
        }
        const gatewayUrl = payload?.gatewayUrl;
        if (gatewayUrl) {
          window.location.assign(gatewayUrl);
          return;
        }
        setGatewayNotice("SSLCommerz did not return a gateway URL. Please try again.");
      } catch (err: unknown) {
        setGatewayNotice(
          extractApiErrorMessage(err, "Failed to initialize SSLCommerz Sandbox session. Please try again.")
        );
      } finally {
        setSslcommerzRedirecting(false);
      }
      return;
    }
    setIsVerifyModalOpen(true);
  }

  async function handleVerifyAndCompletePayment(e: React.FormEvent) {
    e.preventDefault();
    if (checkoutStep === "processing" || completedPurchase) return;

    const normalizedTxn = transactionIdInput.trim().toUpperCase();
    if (!normalizedTxn) {
      setTxnError("Transaction ID is required to verify your payment.");
      return;
    }
    if (!isValidTransactionId(normalizedTxn)) {
      setTxnError(
        "Invalid Transaction ID. Enter VOLT2026TXN, 8N70O2M4RB, or a valid VOLT/TXN reference code."
      );
      return;
    }

    setTxnError(null);
    setIsVerifyModalOpen(false);
    setCheckoutStep("processing");

    const suffix = Date.now().toString().slice(-6);
    const purchaseId = `PUR-${suffix}`;
    const receiptId = `REC-${selectedGateway.id.toUpperCase()}-${suffix}`;

    try {
      await api.post("/customers/subscription/activate", {
        plan: toCanonicalPlanKey(planPricing.id),
        billingCycle: billingPeriod,
        transactionId: normalizedTxn,
        facilityName: facilityName.trim() || user?.company || undefined,
        address: facilityAddress.trim() || undefined,
      });
      clearPendingPlan();
    } catch (err: unknown) {
      const msg = extractApiErrorMessage(err, "Failed to activate subscription. Please try again.");
      setTxnError(msg);
      setCheckoutStep("form");
      setIsVerifyModalOpen(true);
      return;
    }

    try {
      await api.post("/webhooks/payment", {
        purchaseId,
        transactionId: normalizedTxn,
        gateway: selectedGateway.name,
        planId: planPricing.id,
        billingPeriod,
        amount: totalAmount,
        currency: "BDT",
      });
    } catch {
      // Graceful receipt confirmation when webhook endpoint is offline or in demo mode
    }

    const newPurchase: CustomerPurchase = {
      purchaseId,
      receiptId,
      date: new Date().toISOString(),
      customerId: user?.id || "cust-epz-01",
      customerName: contactName.trim() || user?.name || "Apex Facility Manager",
      company: facilityName.trim() || user?.company || "Apex Spinning & Weaving Mills",
      facilityAddress: facilityAddress.trim() || "Plot 14-18, Sector 3, Savar DEPZ, Dhaka",
      planId: planPricing.id,
      planName: planPricing.name,
      includedVisits: planPricing.includedVisits,
      arrivalSla: planPricing.arrivalSlaLabel,
      billingPeriod,
      amount: baseAmount,
      vatAmount,
      totalAmount,
      currency: "BDT",
      paymentMethod: "DEMO_PAYMENT",
      paymentStatus: "DEMO_PAID",
      gatewayName: selectedGateway.name,
      transactionId: normalizedTxn,
    };

    clearPendingPlan();
    setTimeout(() => {
      operationalStore.addPurchase(newPurchase);
      clearPendingPlan();
      setCompletedPurchase(newPurchase);
      setCheckoutStep("success");
    }, 650);
  }

  return (
    <div
      className="min-h-screen py-10 px-4 sm:px-6 lg:px-8 selection:bg-emerald-500 selection:text-slate-950 font-sans"
      style={{ background: "var(--bg-base)", color: "var(--text-primary)" }}
    >
      <div className="max-w-5xl mx-auto space-y-8">
        {/* Navigation Breadcrumb */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="text-xl font-bold tracking-tight text-[var(--text-primary)] hover:text-emerald-500 transition-colors"
            >
              VoltOps
            </Link>
            <span className="text-[var(--text-muted)]">/</span>
            <span className="text-xs font-semibold text-[var(--text-muted)]">Subscription Checkout</span>
          </div>

          <Link
            to="/customer"
            className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors flex items-center gap-1"
          >
            <span>Customer Portal</span>
            <ArrowRightIcon size={12} />
          </Link>
        </div>

        {/* Page Title & Status */}
        <div className="border-b border-[var(--border)] pb-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl sm:text-3xl font-heading font-extrabold text-[var(--text-primary)]">
                Confirm Coverage Plan
              </h1>
              <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-1">
                Establish commercial maintenance coverage and physical arrival SLA for your facility.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <span className="px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 flex items-center gap-1.5">
                <span>Plan Selection Verified</span>
              </span>
            </div>
          </div>
        </div>

        {/* Main Grid: Plan & Details (Left) + Order Summary & Payment (Right) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column (7 cols): Plan Selector & Facility Information */}
          <div className="lg:col-span-7 space-y-6">
            {/* 1. Plan Switcher Tabs */}
            <div
              className="rounded-3xl border border-[var(--border)] p-6 shadow-sm space-y-4"
              style={{ background: "var(--bg-surface)" }}
            >
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  1. Coverage Plan
                </h2>
                <span className="text-xs text-[var(--text-muted)]">Select or modify</span>
              </div>

              {/* 3 Standard Plan Selection Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-stretch">
                {(["8hr", "247-standard", "247-priority"] as CoveragePlanId[]).map((pid) => {
                  const p = COVERAGE_PLANS[pid];
                  const isSelected = selectedPlanId === pid;
                  return (
                    <button
                      key={pid}
                      type="button"
                      onClick={() => setSelectedPlanId(pid)}
                      className={`p-4 rounded-2xl border text-left transition-all relative flex flex-col justify-between ${
                        isSelected
                          ? "border-emerald-500 bg-emerald-500/10 shadow-sm"
                          : "border-[var(--border)] hover:border-emerald-500/50 bg-[var(--bg-surface-2)]"
                      }`}
                    >
                      {p.isPopular && (
                        <span className="absolute -top-2.5 right-3 px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[9px] font-bold uppercase">
                          Fastest
                        </span>
                      )}
                      {pid === "8hr" && (
                        <span className="absolute -top-2.5 right-3 px-2 py-0.5 rounded-full bg-teal-600 text-white text-[9px] font-bold uppercase">
                          ৳0 / mo
                        </span>
                      )}
                      <div>
                        <span className="text-[10px] font-bold uppercase text-[var(--text-muted)] block">
                          {p.code}
                        </span>
                        <h3 className="font-bold text-xs text-[var(--text-primary)] mt-0.5">
                          {p.name}
                        </h3>
                        <div className="text-[11px] text-[var(--text-secondary)] mt-1">
                          {pid === "8hr"
                            ? p.inspectionFeeLabel
                            : pid === "247-standard"
                            ? `${p.includedVisitsLabel} · 10% off`
                            : p.includedVisitsLabel}
                        </div>
                      </div>

                      <div className="mt-3 pt-2 border-t border-[var(--border)]">
                        <div className="font-mono font-bold text-sm text-[var(--text-primary)]">
                          {p.formattedPrice}
                          <span className="text-[10px] text-[var(--text-muted)] font-normal">/mo</span>
                        </div>
                        <div className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium truncate mt-0.5">
                          {pid === "8hr"
                            ? "Pay per job · Flat-Rate"
                            : pid === "247-standard"
                            ? p.preventiveCheckupsLabel
                            : p.arrivalSlaLabel}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Selected Plan Details & Included Trade Capabilities */}
              <div className="pt-4 border-t border-[var(--border)] space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                    <ZapIcon size={14} className="text-emerald-500" />
                    <span>{isPayAsYouGo ? "Billing Model:" : "Arrival Commitment:"}</span>
                  </span>
                  <span className="font-bold text-emerald-700 dark:text-emerald-400">
                    {isPayAsYouGo
                      ? "৳0/mo · ৳350 inspection + Flat-Rate tasks"
                      : planPricing.arrivalSlaLabel}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                    <ClockIcon size={14} className="text-emerald-500" />
                    <span>Coverage Schedule:</span>
                  </span>
                  <span className="text-[var(--text-secondary)] font-medium">
                    {planPricing.coverageWindow}
                  </span>
                </div>
                {!isPayAsYouGo && (
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[var(--text-primary)]">
                      Preventive Checkups &amp; Allowance:
                    </span>
                    <span className="text-[var(--text-secondary)] font-medium">
                      {planPricing.preventiveCheckupsLabel} · {planPricing.includedVisitsLabel}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* 2. Billing Period Selector (Only for Paid AMC / Priority SLA Plans) */}
            {!isPayAsYouGo ? (
              <div
                className="rounded-xl border border-[var(--border)] p-5 shadow-xs space-y-3"
                style={{ background: "var(--bg-surface)" }}
              >
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  2. Billing schedule
                </h2>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => setBillingPeriod("Monthly")}
                    className={`p-3.5 rounded-xl border text-left transition-all ${
                      billingPeriod === "Monthly"
                        ? "border-emerald-500 bg-emerald-500/10 font-bold"
                        : "border-[var(--border)] bg-[var(--bg-surface-2)] font-medium"
                    }`}
                  >
                    <div className="text-[var(--text-primary)]">Monthly Billing</div>
                    <div className="text-[11px] text-[var(--text-muted)] mt-0.5">Cancel or modify anytime</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setBillingPeriod("Annual")}
                    className={`p-3.5 rounded-xl border text-left transition-all ${
                      billingPeriod === "Annual"
                        ? "border-emerald-500 bg-emerald-500/10 font-bold"
                        : "border-[var(--border)] bg-[var(--bg-surface-2)] font-medium"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[var(--text-primary)]">Annual Commitment</span>
                      <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-600 font-bold">10% OFF</span>
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)] mt-0.5">12 months continuous coverage</div>
                  </button>
                </div>
              </div>
            ) : (
              <div
                className="rounded-xl border border-teal-500/30 bg-teal-500/[0.06] p-4 text-xs space-y-1.5"
              >
                <div className="font-bold text-teal-800 dark:text-teal-300">
                  Zero Monthly Retainer — Pay Per Job
                </div>
                <p className="text-[var(--text-secondary)] leading-relaxed">
                  Pay-As-You-Go activates immediately at <strong>৳0/mo</strong> with no payment gateway step required today. When you book a job, you pay a <strong>৳350 inspection/visit fee</strong> plus standard Flat-Rate task pricing (with our <strong>7-Day Free Rework</strong> guarantee).
                </p>
              </div>
            )}

            {/* 3. Facility & Contact Details */}
            <div
              className="rounded-xl border border-[var(--border)] p-5 shadow-xs space-y-4"
              style={{ background: "var(--bg-surface)" }}
            >
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                3. Facility deployment location
              </h2>

              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-semibold text-[var(--text-secondary)] block mb-1">
                      Facility Name / Company
                    </label>
                    <div className="relative">
                      <BuildingIcon size={14} className="absolute left-3 top-2.5 text-[var(--text-muted)]" />
                      <input
                        type="text"
                        value={facilityName}
                        onChange={(e) => setFacilityName(e.target.value)}
                        className="w-full pl-8 pr-3 py-2 border rounded-xl"
                        style={{ background: "var(--bg-surface-2)", borderColor: "var(--border)", color: "var(--text-primary)" }}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] font-semibold text-[var(--text-secondary)] block mb-1">
                      Facility Manager Name
                    </label>
                    <input
                      type="text"
                      value={contactName}
                      onChange={(e) => setContactName(e.target.value)}
                      className="w-full px-3 py-2 border rounded-xl"
                      style={{ background: "var(--bg-surface-2)", borderColor: "var(--border)", color: "var(--text-primary)" }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-semibold text-[var(--text-secondary)] block mb-1">
                      Contact Email
                    </label>
                    <div className="relative">
                      <MailIcon size={14} className="absolute left-3 top-2.5 text-[var(--text-muted)]" />
                      <input
                        type="email"
                        value={contactEmail}
                        onChange={(e) => setContactEmail(e.target.value)}
                        className="w-full pl-8 pr-3 py-2 border rounded-xl"
                        style={{ background: "var(--bg-surface-2)", borderColor: "var(--border)", color: "var(--text-primary)" }}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] font-semibold text-[var(--text-secondary)] block mb-1">
                      Direct Dispatch Hotline Phone
                    </label>
                    <div className="relative">
                      <PhoneIcon size={14} className="absolute left-3 top-2.5 text-[var(--text-muted)]" />
                      <input
                        type="text"
                        value={contactPhone}
                        onChange={(e) => setContactPhone(e.target.value)}
                        className="w-full pl-8 pr-3 py-2 border rounded-xl"
                        style={{ background: "var(--bg-surface-2)", borderColor: "var(--border)", color: "var(--text-primary)" }}
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-[var(--text-secondary)] block mb-1">
                    Facility Physical Address
                  </label>
                  <input
                    type="text"
                    value={facilityAddress}
                    onChange={(e) => setFacilityAddress(e.target.value)}
                    className="w-full px-3 py-2 border rounded-xl"
                    style={{ background: "var(--bg-surface-2)", borderColor: "var(--border)", color: "var(--text-primary)" }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Right Column (5 cols): Order Summary & Payment Gateway Boundaries */}
          <div className="lg:col-span-5 space-y-6">
            {/* Order Summary Card */}
            <div
              className="rounded-3xl border border-[var(--border)] p-6 shadow-sm space-y-4"
              style={{ background: "var(--bg-surface)" }}
            >
              <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Order Summary
              </h2>

              <div className="border-b border-[var(--border)] pb-4 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[var(--text-primary)]">
                    {planPricing.name} ({planPricing.code})
                  </span>
                  <span className="font-mono font-bold text-[var(--text-primary)]">
                    {formatBdt(baseAmount)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                  <span>{isPayAsYouGo ? "Billing: Pay Per Job" : `Schedule: ${billingPeriod}`}</span>
                  <span>{planPricing.includedVisitsLabel}</span>
                </div>
                {isPayAsYouGo ? (
                  <div className="flex items-center justify-between text-[11px] text-teal-700 dark:text-teal-400">
                    <span>Inspection / Visit Fee:</span>
                    <span className="font-bold">৳350 / job (+ Flat-Rate)</span>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center justify-between text-[11px] text-emerald-600 dark:text-emerald-400">
                      <span>Commitment:</span>
                      <span className="font-bold">{planPricing.arrivalSlaLabel}</span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                      <span>Preventive Checkups:</span>
                      <span className="font-semibold">{planPricing.preventiveCheckupsLabel}</span>
                    </div>
                    {planPricing.flatRateDiscountPct > 0 && (
                      <div className="flex items-center justify-between text-[11px] text-emerald-600 dark:text-emerald-400">
                        <span>Member Benefit:</span>
                        <span className="font-bold">{planPricing.flatRateDiscountLabel}</span>
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* Price Calculation */}
              <div className="space-y-2 text-xs text-[var(--text-secondary)]">
                <div className="flex items-center justify-between">
                  <span>Subtotal</span>
                  <span className="font-mono">{formatBdt(baseAmount)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>VAT / Regulatory Fee (5%)</span>
                  <span className="font-mono">{formatBdt(vatAmount)}</span>
                </div>
                <div className="pt-2 border-t border-[var(--border)] flex items-center justify-between font-bold text-sm text-[var(--text-primary)]">
                  <span>{isPayAsYouGo ? "Total Due Today" : "Total Amount"}</span>
                  <span className="font-mono text-base text-emerald-600 dark:text-emerald-400">
                    {formatBdt(totalAmount)}
                  </span>
                </div>
              </div>
            </div>

            {/* Payment & Checkout Panel */}
            <div
              className="rounded-3xl border border-[var(--border)] p-6 shadow-sm space-y-4"
              style={{ background: "var(--bg-surface)" }}
            >
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Payment &amp; Checkout
                </h2>
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                  <LockIcon size={12} />
                  <span>BDT Gateway</span>
                </span>
              </div>

              {gatewaySuccessNotice && (
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-300 font-medium">
                  {gatewaySuccessNotice}
                </div>
              )}

              {gatewayNotice && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-300 font-medium">
                  {gatewayNotice}
                </div>
              )}

              {checkoutStep === "processing" ? (
                <div className="p-8 rounded-3xl border-2 border-emerald-500/40 bg-emerald-500/[0.04] text-center space-y-4 shadow-lg backdrop-blur-sm animate-in fade-in duration-150">
                  <VoltOpsLoadingMark size="lg" message={`Verifying ${selectedGateway.name}...`} />
                  <div className="space-y-1.5 pt-2">
                    <p className="text-xs font-bold text-[var(--text-primary)]">
                      Confirming Transaction {transactionIdInput.trim().toUpperCase()}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)] max-w-xs mx-auto leading-relaxed">
                      Activating {planPricing.name} ({planPricing.includedVisitsLabel}, {planPricing.arrivalSlaLabel})...
                    </p>
                  </div>
                </div>
              ) : checkoutStep === "success" && (completedPurchase || isPaymentSuccess) ? (
                <div className="p-6 sm:p-7 rounded-3xl border-2 border-emerald-500 bg-emerald-500/10 text-center space-y-5 shadow-xl animate-in fade-in zoom-in-95 duration-200">
                  <div className="w-16 h-16 rounded-full bg-emerald-500/20 border-2 border-emerald-500 flex items-center justify-center text-emerald-500 mx-auto shadow-[0_0_24px_rgba(16,185,129,0.35)]">
                    <CheckCircleIcon size={34} />
                  </div>

                  <div className="space-y-1">
                    <span className="text-[10px] font-mono font-bold tracking-wider uppercase text-emerald-600 dark:text-emerald-400 bg-emerald-500/20 px-2.5 py-0.5 rounded-full">
                      {completedPurchase?.paymentMethod === "DIRECT_ACTIVATION"
                        ? "ACTIVATED • NO MONTHLY FEE"
                        : `PAID • ${completedPurchase?.gatewayName || "SSLCOMMERZ SANDBOX"}`}
                    </span>
                    <h3 className="text-xl font-heading font-extrabold text-[var(--text-primary)] pt-1">
                      {completedPurchase?.paymentMethod === "DIRECT_ACTIVATION"
                        ? "Pay-As-You-Go Activated"
                        : "Payment Receipt Confirmed"}
                    </h3>
                    <p className="text-xs text-[var(--text-muted)]">
                      Coverage active for {completedPurchase?.company || facilityName}
                    </p>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border)] text-left space-y-2 text-xs">
                    <div className="flex justify-between items-center pb-2 border-b border-[var(--border)]">
                      <span className="text-[var(--text-muted)]">
                        {completedPurchase?.totalAmount === 0
                          ? "Monthly Subscription Fee"
                          : "Total Paid (incl. 5% VAT)"}
                      </span>
                      <span className="font-extrabold text-sm text-[var(--text-primary)]">
                        {formatBdt(completedPurchase?.totalAmount ?? totalAmount)}
                      </span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-[var(--text-muted)]">Reference ID</span>
                      <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                        {completedPurchase?.transactionId || returnedTranId || completedPurchase?.receiptId || "CONFIRMED"}
                      </span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-[var(--text-muted)]">Active Plan</span>
                      <span className="font-semibold text-[var(--text-primary)]">
                        {completedPurchase?.planName || planPricing.name}
                      </span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-[var(--text-muted)]">Activation Method</span>
                      <span className="font-semibold text-[var(--text-primary)]">
                        {completedPurchase?.gatewayName || "SSLCommerz Sandbox"}
                      </span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-[var(--text-muted)]">Coverage Terms</span>
                      <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                        {completedPurchase?.arrivalSla || planPricing.arrivalSlaLabel}
                      </span>
                    </div>
                    {completedPurchase?.receiptId && (
                      <div className="flex justify-between items-center pt-1 text-[10px] font-mono text-[var(--text-muted)]">
                        <span>Receipt Reference</span>
                        <span>{completedPurchase.receiptId}</span>
                      </div>
                    )}
                  </div>

                  <div className="space-y-2 pt-1">
                    {completedPurchase && (
                      <button
                        type="button"
                        onClick={() => setShowReceiptModal(true)}
                        className="w-full py-3 px-4 rounded-xl text-xs font-bold text-slate-950 bg-emerald-400 hover:bg-emerald-300 dark:bg-emerald-500 dark:hover:bg-emerald-400 transition-all flex items-center justify-center gap-2 shadow-md active:scale-[0.99]"
                      >
                        <CreditCardIcon size={16} />
                        <span>View Confirmation Receipt</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => navigate("/customer")}
                      className="w-full py-2.5 px-4 rounded-xl text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface)] border border-[var(--border)] transition-all flex items-center justify-center gap-1.5"
                    >
                      <span>Open Customer Portal</span>
                      <ArrowRightIcon size={13} />
                    </button>
                  </div>
                </div>
              ) : isPayAsYouGo ? (
                <div className="space-y-4">
                  <div className="p-4 rounded-2xl border border-teal-500/30 bg-teal-500/[0.06] space-y-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-teal-800 dark:text-teal-300">
                        Instant Pay-As-You-Go Activation
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-500/15 text-teal-800 dark:text-teal-300">
                        NO MONTHLY FEE
                      </span>
                    </div>
                    <ul className="space-y-1.5 text-[11px] text-[var(--text-secondary)]">
                      <li className="flex items-center gap-2">
                        <CheckIcon size={13} className="text-teal-600 dark:text-teal-400 shrink-0" />
                        <span>৳0/mo subscription — no upfront payment gateway required</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckIcon size={13} className="text-teal-600 dark:text-teal-400 shrink-0" />
                        <span>৳350 inspection/visit fee + Standard Flat-Rate task pricing</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckIcon size={13} className="text-teal-600 dark:text-teal-400 shrink-0" />
                        <span>Unbounded pay-per-job requests across all 7 trades (08:00–17:00)</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckIcon size={13} className="text-teal-600 dark:text-teal-400 shrink-0" />
                        <span>Includes 7-Day Free Rework guarantee on every completed repair</span>
                      </li>
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={handleActivatePayAsYouGo}
                    disabled={directActivating}
                    className="w-full py-3.5 px-4 rounded-xl text-xs font-bold text-white bg-[#1F4B5B] hover:bg-[#153742] dark:bg-emerald-500 dark:hover:bg-emerald-400 dark:text-slate-950 transition-all flex items-center justify-center gap-2 shadow-md active:scale-[0.99] disabled:opacity-50"
                  >
                    <CheckCircleIcon size={15} />
                    <span>
                      {directActivating
                        ? "Activating Pay-As-You-Go..."
                        : "Activate Pay-As-You-Go (৳0/mo — Pay Per Job)"}
                    </span>
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <div role="radiogroup" aria-label="Bangladeshi Payment Methods" className="space-y-2.5">
                    {PAYMENT_GATEWAYS.map((gw) => {
                      const isSelected = selectedGatewayId === gw.id;
                      return (
                        <label
                          key={gw.id}
                          className={`flex items-center justify-between gap-3 p-3.5 rounded-2xl border cursor-pointer transition-all ${
                            isSelected
                              ? "border-emerald-500 bg-emerald-500/10 shadow-xs"
                              : "border-[var(--border)] bg-[var(--bg-surface-2)] hover:border-emerald-500/40"
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <input
                              type="radio"
                              name="paymentGateway"
                              value={gw.id}
                              checked={isSelected}
                              onChange={() => setSelectedGatewayId(gw.id)}
                              className="h-4 w-4 accent-emerald-600 shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-xs font-bold text-[var(--text-primary)]">
                                  {gw.name}
                                </span>
                                {gw.recommended && (
                                  <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">
                                    Recommended
                                  </span>
                                )}
                              </div>
                              <p className="text-[10px] text-[var(--text-muted)] truncate mt-0.5">
                                {gw.subtitle}
                              </p>
                            </div>
                          </div>

                          <span
                            className={`shrink-0 px-2.5 py-1 rounded-lg text-[10px] font-extrabold tracking-tight ${gw.badgeBg}`}
                          >
                            {gw.badgeText}
                          </span>
                        </label>
                      );
                    })}
                  </div>

                  <div className="pt-2 border-t border-[var(--border)] space-y-3">
                    <div className="p-3 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border)] space-y-1 text-[11px]">
                      <div className="flex items-center justify-between text-[var(--text-secondary)]">
                        <span>{planPricing.code} Base ({billingPeriod})</span>
                        <span className="font-mono">{formatBdt(baseAmount)}</span>
                      </div>
                      <div className="flex items-center justify-between text-[var(--text-secondary)]">
                        <span>VAT / Regulatory Fee (5%)</span>
                        <span className="font-mono">{formatBdt(vatAmount)}</span>
                      </div>
                      <div className="pt-1.5 border-t border-[var(--border)] flex items-center justify-between text-xs">
                        <span className="text-[var(--text-primary)] font-bold">
                          Total Payable (incl. 5% VAT)
                        </span>
                        <span className="font-mono font-extrabold text-base text-emerald-600 dark:text-emerald-400">
                          {formatBdt(totalAmount)}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleOpenPaymentModal}
                      disabled={checkoutStep !== "form" || sslcommerzRedirecting}
                      className="w-full py-3.5 px-4 rounded-xl text-xs font-bold text-white bg-[#1F4B5B] hover:bg-[#153742] dark:bg-emerald-500 dark:hover:bg-emerald-400 dark:text-slate-950 transition-all flex items-center justify-center gap-2 shadow-md active:scale-[0.99] disabled:opacity-50"
                    >
                      <LockIcon size={15} />
                      <span>
                        {sslcommerzRedirecting
                          ? "Redirecting to SSLCommerz Sandbox..."
                          : `Pay Now — ${formatBdt(totalAmount)}`}
                      </span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Interactive BDT Payment Verification Modal */}
      {isVerifyModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="payment-verify-modal-title"
        >
          <div
            className="w-full max-w-md rounded-3xl border border-[var(--border)] shadow-2xl p-6 space-y-5 relative"
            style={{ background: "var(--bg-surface)", color: "var(--text-primary)" }}
          >
            <button
              type="button"
              onClick={() => setIsVerifyModalOpen(false)}
              className="absolute top-5 right-5 p-2 rounded-full hover:bg-[var(--bg-surface-2)] text-[var(--text-muted)] transition-colors"
              aria-label="Close payment verification"
            >
              <XIcon size={16} />
            </button>

            <div className="space-y-1.5 pr-8">
              <div className="flex items-center gap-2">
                <span className={`px-2.5 py-0.5 rounded-lg text-[10px] font-extrabold ${selectedGateway.badgeBg}`}>
                  {selectedGateway.badgeText}
                </span>
                <span className="text-[10px] font-mono uppercase text-[var(--text-muted)]">
                  Payment Verification
                </span>
              </div>
              <h3 id="payment-verify-modal-title" className="text-lg font-heading font-extrabold text-[var(--text-primary)]">
                VoltOps Commercial
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                Complete payment via <strong className="text-[var(--text-primary)]">{selectedGateway.name}</strong> and submit your Transaction ID.
              </p>
            </div>

            {/* Merchant Number & Exact Amount Copy Box */}
            <div className="p-4 rounded-2xl border border-[var(--border)] bg-[var(--bg-surface-2)] space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] uppercase font-bold text-[var(--text-muted)] block">
                    Merchant Payment Number
                  </span>
                  <span className="font-mono font-bold text-sm text-[var(--text-primary)]">
                    {selectedGateway.merchantNumber}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopyValue("number", selectedGateway.merchantNumber)}
                  className="px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] text-[11px] font-semibold hover:border-emerald-500 transition-colors"
                >
                  {copiedField === "number" ? "Copied!" : "Copy"}
                </button>
              </div>

              <div className="pt-2.5 border-t border-[var(--border)] flex items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] uppercase font-bold text-[var(--text-muted)] block">
                    Exact Total Due (BDT)
                  </span>
                  <span className="font-mono font-extrabold text-base text-emerald-600 dark:text-emerald-400">
                    {formatBdt(totalAmount)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopyValue("amount", String(totalAmount))}
                  className="px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] text-[11px] font-semibold hover:border-emerald-500 transition-colors"
                >
                  {copiedField === "amount" ? "Copied!" : "Copy"}
                </button>
              </div>
            </div>

            {/* Gateway Instructions */}
            <ol className="space-y-1.5 text-[11px] text-[var(--text-secondary)] list-decimal list-inside">
              {selectedGateway.instructions.map((step, idx) => (
                <li key={idx} className="leading-relaxed">
                  {step}
                </li>
              ))}
            </ol>

            {/* Transaction ID Form */}
            <form onSubmit={handleVerifyAndCompletePayment} className="space-y-3">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label
                    htmlFor="transaction-id-input"
                    className="text-xs font-semibold text-[var(--text-primary)]"
                  >
                    Enter Transaction ID <span className="text-rose-500">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setTransactionIdInput("VOLT2026TXN");
                      if (txnError) setTxnError(null);
                    }}
                    className="text-[11px] font-semibold px-2 py-0.5 rounded-md border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 transition-colors"
                  >
                    Use Demo ID (VOLT2026TXN)
                  </button>
                </div>
                <input
                  id="transaction-id-input"
                  type="text"
                  value={transactionIdInput}
                  onChange={(e) => {
                    setTransactionIdInput(e.target.value);
                    if (txnError) setTxnError(null);
                  }}
                  placeholder="e.g. VOLT2026TXN"
                  className="w-full px-3.5 py-2.5 border rounded-xl text-xs font-mono uppercase focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                  style={{ background: "var(--bg-surface-2)", borderColor: txnError ? "#ef4444" : "var(--border)", color: "var(--text-primary)" }}
                />
                {txnError ? (
                  <p className="text-[11px] text-rose-500 font-medium mt-1.5">{txnError}</p>
                ) : (
                  <p className="text-[10px] text-[var(--text-muted)] mt-1">
                    Demo test IDs: <code className="font-mono font-semibold">VOLT2026TXN</code> or <code className="font-mono font-semibold">8N70O2M4RB</code>
                  </p>
                )}
              </div>

              <button
                type="submit"
                className="w-full py-3 px-4 rounded-xl text-xs font-bold text-white bg-[#1F4B5B] hover:bg-[#153742] dark:bg-emerald-500 dark:hover:bg-emerald-400 dark:text-slate-950 transition-all flex items-center justify-center gap-2 shadow-md"
              >
                <CheckIcon size={15} />
                <span>Verify &amp; Complete Payment</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Demonstration Receipt Modal upon demand or trigger */}
      {showReceiptModal && completedPurchase && (
        <DemonstrationReceiptModal
          purchase={completedPurchase}
          onClose={() => setShowReceiptModal(false)}
          onContinueToPortal={() => navigate("/customer")}
        />
      )}
    </div>
  );
}
export default Checkout;
