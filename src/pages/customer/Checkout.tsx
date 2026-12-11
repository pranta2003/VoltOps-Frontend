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
import { normalizeCoveragePlanId, toCanonicalPlanKey } from "../../services/customerService";
import { CustomerPurchase } from "../../types";
import { DemonstrationReceiptModal } from "../../components/DemonstrationReceiptModal";
import { VoltOpsLoadingMark } from "../../components/VoltOpsLoadingMark";
import {
  ShieldCheckIcon,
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
    id: "bkash",
    name: "bKash Payment",
    subtitle: "Instant MFS checkout via bKash App or *247#",
    badgeText: "bKash",
    badgeBg: "bg-[#E2136E] text-white",
    recommended: true,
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
  {
    id: "sslcommerz",
    name: "SSLCommerz (Visa / Mastercard / AMEX / Bangla QR)",
    subtitle: "Cards, Internet Banking & Bangla QR Gateway",
    badgeText: "SSLCommerz",
    badgeBg: "bg-[#1F4B5B] text-white",
    merchantNumber: "01700-000000",
    instructions: [
      "Select Card / Bangla QR on SSLCommerz or transfer to Merchant ID 01700-000000.",
      "Authorize the exact Total Due in BDT (৳) with 3D-Secure / OTP.",
      "Paste your SSLCommerz Transaction ID (e.g. VOLT2026TXN) below.",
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

  // Selected plan determination: URL query param -> sessionStorage -> default Plan C
  const rawPlan = searchParams.get("plan") || searchParams.get("package") || sessionStorage.getItem("voltops_pending_plan") || "247-priority";
  const [selectedPlanId, setSelectedPlanId] = useState<CoveragePlanId>(
    normalizeCoveragePlanId(rawPlan)
  );

  useEffect(() => {
    sessionStorage.setItem("voltops_pending_plan", selectedPlanId);
  }, [selectedPlanId]);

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
  const [selectedGatewayId, setSelectedGatewayId] = useState<PaymentGatewayId>("bkash");
  const [isVerifyModalOpen, setIsVerifyModalOpen] = useState(false);
  const [isSslcommerzOpen, setIsSslcommerzOpen] = useState(false);
  const [sslcommerzTab, setSslcommerzTab] = useState<"cards" | "mobile" | "netbanking">("cards");
  const [sslcommerzProcessing, setSslcommerzProcessing] = useState(false);
  const [gatewayNotice, setGatewayNotice] = useState<string | null>(null);
  const [transactionIdInput, setTransactionIdInput] = useState("");
  const [txnError, setTxnError] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<"number" | "amount" | null>(null);
  const [checkoutStep, setCheckoutStep] = useState<"form" | "processing" | "success">("form");
  const [completedPurchase, setCompletedPurchase] = useState<CustomerPurchase | null>(null);
  const [showReceiptModal, setShowReceiptModal] = useState(false);

  const selectedGateway =
    PAYMENT_GATEWAYS.find((g) => g.id === selectedGatewayId) || PAYMENT_GATEWAYS[0];

  // Arithmetic calculations in BDT
  const baseMonthlyPrice = planPricing.monthlyBdtPrice || 4000;
  const multiplier = billingPeriod === "Annual" ? 12 * 0.9 : 1; // 10% discount for annual
  const baseAmount = Math.round(baseMonthlyPrice * multiplier);
  const vatAmount = Math.round(baseAmount * 0.05); // 5% illustrative prototype VAT
  const totalAmount = baseAmount + vatAmount;

  function handleCopyValue(field: "number" | "amount", value: string) {
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(value).catch(() => {});
    }
    setCopiedField(field);
    setTimeout(() => setCopiedField((prev) => (prev === field ? null : prev)), 1800);
  }

  function handleOpenPaymentModal() {
    if (checkoutStep !== "form" || completedPurchase) return;
    setTxnError(null);
    setGatewayNotice(null);
    if (selectedGatewayId === "sslcommerz") {
      setIsSslcommerzOpen(true);
      return;
    }
    setIsVerifyModalOpen(true);
  }

  async function handleSslcommerzSuccess() {
    const sslTxnId = `SSLCZ-${Date.now()}`;
    setSslcommerzProcessing(true);
    setTxnError(null);
    try {
      await api.post("/customers/subscription/activate", {
        plan: toCanonicalPlanKey(planPricing.id),
        billingCycle: billingPeriod,
        transactionId: sslTxnId,
        paymentMethod: "SSLCOMMERZ",
        facilityName: facilityName.trim() || user?.company || undefined,
        address: facilityAddress.trim() || undefined,
      });
      sessionStorage.removeItem("voltops_pending_plan");
      setIsSslcommerzOpen(false);
      navigate("/customer");
    } catch (err: unknown) {
      const e = err as { response?: { data?: { error?: string } }; message?: string };
      setTxnError(
        e?.response?.data?.error ||
          e?.message ||
          "SSLCommerz sandbox activation failed. Please try again."
      );
    } finally {
      setSslcommerzProcessing(false);
    }
  }

  function handleSslcommerzCancel() {
    setIsSslcommerzOpen(false);
    setGatewayNotice("SSLCommerz sandbox payment was cancelled. No charge was made.");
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
    } catch (err: unknown) {
      const e = err as { response?: { data?: { error?: string } }; message?: string };
      const msg =
        e?.response?.data?.error ||
        e?.message ||
        "Failed to activate subscription. Please try again.";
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
      includedVisits: planPricing.includedVisits || 30,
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

    setTimeout(() => {
      operationalStore.addPurchase(newPurchase);
      sessionStorage.removeItem("voltops_pending_plan");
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
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
                          Popular
                        </span>
                      )}
                      <div>
                        <span className="text-[10px] font-bold uppercase text-[var(--text-muted)] block">
                          {p.code}
                        </span>
                        <h3 className="font-bold text-xs text-[var(--text-primary)] mt-0.5">
                          {p.name.split(" Coverage")[0]}
                        </h3>
                        <div className="text-[11px] text-[var(--text-secondary)] mt-1">
                          {p.includedVisitsLabel}
                        </div>
                      </div>

                      <div className="mt-3 pt-2 border-t border-[var(--border)]">
                        <div className="font-mono font-bold text-sm text-[var(--text-primary)]">
                          {p.formattedPrice}
                          <span className="text-[10px] text-[var(--text-muted)] font-normal">/mo</span>
                        </div>
                        <div className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium truncate mt-0.5">
                          {p.arrivalSlaLabel}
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
                    <span>Arrival Commitment:</span>
                  </span>
                  <span className="font-bold text-emerald-700 dark:text-emerald-400">
                    {planPricing.arrivalSlaLabel}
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
              </div>
            </div>

            {/* 2. Billing Period Selector */}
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
                  <span className="font-semibold text-[var(--text-primary)]">{planPricing.name}</span>
                  <span className="font-mono font-bold text-[var(--text-primary)]">
                    {formatBdt(baseAmount)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                  <span>Schedule: {billingPeriod}</span>
                  <span>{planPricing.includedVisitsLabel}</span>
                </div>
                <div className="flex items-center justify-between text-[11px] text-emerald-600 dark:text-emerald-400">
                  <span>Guaranteed SLA:</span>
                  <span className="font-bold">{planPricing.arrivalSlaLabel}</span>
                </div>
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
                  <span>Total Amount</span>
                  <span className="font-mono text-base text-emerald-600 dark:text-emerald-400">
                    {formatBdt(totalAmount)}
                  </span>
                </div>
              </div>

              {/* Prototype Pricing Disclaimer */}
              <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-800 dark:text-amber-300 space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <ShieldCheckIcon size={14} className="text-amber-600" />
                  <span>Prototype Demonstration Rates</span>
                </div>
                <p className="text-[10px] leading-relaxed text-amber-900/80 dark:text-amber-300/80">
                  Prices displayed above are illustrative prototype rates for Sunday demonstration and evaluation. They are not approved commercial rates.
                </p>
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

              {gatewayNotice && (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-800 dark:text-amber-300 font-medium">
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
                      Activating {planPricing.name} ({planPricing.includedVisits || 30} visits, {planPricing.arrivalSlaLabel})...
                    </p>
                  </div>
                </div>
              ) : checkoutStep === "success" && completedPurchase ? (
                <div className="p-6 sm:p-7 rounded-3xl border-2 border-emerald-500 bg-emerald-500/10 text-center space-y-5 shadow-xl animate-in fade-in zoom-in-95 duration-200">
                  <div className="w-16 h-16 rounded-full bg-emerald-500/20 border-2 border-emerald-500 flex items-center justify-center text-emerald-500 mx-auto shadow-[0_0_24px_rgba(16,185,129,0.35)]">
                    <CheckCircleIcon size={34} />
                  </div>

                  <div className="space-y-1">
                    <span className="text-[10px] font-mono font-bold tracking-wider uppercase text-emerald-600 dark:text-emerald-400 bg-emerald-500/20 px-2.5 py-0.5 rounded-full">
                      PAID • {completedPurchase.gatewayName || "BDT GATEWAY"}
                    </span>
                    <h3 className="text-xl font-heading font-extrabold text-[var(--text-primary)] pt-1">
                      Payment Receipt Confirmed
                    </h3>
                    <p className="text-xs text-[var(--text-muted)]">
                      Subscription active for {completedPurchase.company}
                    </p>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border)] text-left space-y-2 text-xs">
                    <div className="flex justify-between items-center pb-2 border-b border-[var(--border)]">
                      <span className="text-[var(--text-muted)]">Total Paid (incl. 5% VAT)</span>
                      <span className="font-extrabold text-sm text-[var(--text-primary)]">{formatBdt(completedPurchase.totalAmount)}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-[var(--text-muted)]">Transaction ID</span>
                      <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                        {completedPurchase.transactionId || completedPurchase.receiptId}
                      </span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-[var(--text-muted)]">Subscribed Plan</span>
                      <span className="font-semibold text-[var(--text-primary)]">{completedPurchase.planName}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-[var(--text-muted)]">Payment Method</span>
                      <span className="font-semibold text-[var(--text-primary)]">{completedPurchase.gatewayName || "bKash Payment"}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-[var(--text-muted)]">Guaranteed Arrival</span>
                      <span className="font-semibold text-emerald-600 dark:text-emerald-400">{completedPurchase.arrivalSla}</span>
                    </div>
                    <div className="flex justify-between items-center pt-1 text-[10px] font-mono text-[var(--text-muted)]">
                      <span>Receipt Reference</span>
                      <span>{completedPurchase.receiptId}</span>
                    </div>
                  </div>

                  <div className="space-y-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowReceiptModal(true)}
                      className="w-full py-3 px-4 rounded-xl text-xs font-bold text-slate-950 bg-emerald-400 hover:bg-emerald-300 dark:bg-emerald-500 dark:hover:bg-emerald-400 transition-all flex items-center justify-center gap-2 shadow-md active:scale-[0.99]"
                    >
                      <CreditCardIcon size={16} />
                      <span>View Official Receipt</span>
                    </button>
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
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[var(--text-secondary)] font-medium">
                        Total Payable (incl. 5% VAT)
                      </span>
                      <span className="font-mono font-extrabold text-base text-emerald-600 dark:text-emerald-400">
                        {formatBdt(totalAmount)}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={handleOpenPaymentModal}
                      disabled={checkoutStep !== "form"}
                      className="w-full py-3.5 px-4 rounded-xl text-xs font-bold text-white bg-[#1F4B5B] hover:bg-[#153742] dark:bg-emerald-500 dark:hover:bg-emerald-400 dark:text-slate-950 transition-all flex items-center justify-center gap-2 shadow-md active:scale-[0.99] disabled:opacity-50"
                    >
                      <LockIcon size={15} />
                      <span>Pay Now — {formatBdt(totalAmount)}</span>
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

      {/* Dedicated SSLCommerz Sandbox Payment Gateway Screen */}
      {isSslcommerzOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sslcommerz-gateway-title"
        >
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-zinc-950 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* SSLCommerz Sandbox Header */}
            <div className="bg-[#0B2E59] text-white px-6 py-4 flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-base font-extrabold tracking-tight">SSLCommerz</span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-400 text-slate-950">
                    Sandbox
                  </span>
                </div>
                <p className="text-[11px] text-slate-300 mt-0.5">
                  Merchant: <span className="font-semibold text-white">VoltOps Commercial</span>
                </p>
              </div>
              <div className="text-right">
                <div className="text-[10px] uppercase tracking-wider text-slate-300">Order Amount</div>
                <div id="sslcommerz-gateway-title" className="text-lg font-extrabold text-emerald-300">
                  {formatBdt(totalAmount)} BDT
                </div>
              </div>
            </div>

            {/* Payment Method Tabs */}
            <div className="grid grid-cols-3 border-b border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-zinc-900/60 text-xs font-semibold">
              {[
                { id: "cards", label: "Cards (Visa / MC / AMEX)" },
                { id: "mobile", label: "Mobile Banking" },
                { id: "netbanking", label: "Net Banking" },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSslcommerzTab(tab.id as "cards" | "mobile" | "netbanking")}
                  className={`py-3 px-2 text-center transition-colors border-b-2 ${
                    sslcommerzTab === tab.id
                      ? "border-[#0B2E59] dark:border-emerald-400 text-[#0B2E59] dark:text-emerald-300 bg-white dark:bg-zinc-950"
                      : "border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Gateway Body */}
            <div className="p-6 space-y-4">
              {sslcommerzTab === "cards" && (
                <div className="space-y-3">
                  <div className="p-3.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-zinc-900/50 space-y-2.5">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      <span>Demo Sandbox Card (Pre-filled)</span>
                      <span className="text-emerald-600 dark:text-emerald-400">VISA / MASTERCARD</span>
                    </div>
                    <div className="grid grid-cols-1 gap-2 text-xs">
                      <input
                        type="text"
                        readOnly
                        value="4532 •••• •••• 8910"
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-zinc-950 font-mono text-slate-800 dark:text-slate-200"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          readOnly
                          value="12/28"
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-zinc-950 font-mono text-slate-800 dark:text-slate-200"
                        />
                        <input
                          type="text"
                          readOnly
                          value="CVV 424"
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-zinc-950 font-mono text-slate-800 dark:text-slate-200"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {sslcommerzTab === "mobile" && (
                <div className="p-4 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-zinc-900/50 text-xs text-slate-600 dark:text-slate-300 space-y-1">
                  <div className="font-bold text-slate-900 dark:text-white">Sandbox MFS Wallet</div>
                  <p>bKash, Nagad, Rocket, and Upay sandbox wallets are pre-authorized for instant test settlement.</p>
                </div>
              )}

              {sslcommerzTab === "netbanking" && (
                <div className="p-4 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-zinc-900/50 text-xs text-slate-600 dark:text-slate-300 space-y-1">
                  <div className="font-bold text-slate-900 dark:text-white">Sandbox Net Banking</div>
                  <p>City Bank, BRAC Bank, Dutch-Bangla, and EBL sandbox portals are ready for test authorization.</p>
                </div>
              )}

              {txnError && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-300 font-medium">
                  {txnError}
                </div>
              )}

              <div className="pt-2 space-y-2.5">
                <button
                  type="button"
                  disabled={sslcommerzProcessing}
                  onClick={handleSslcommerzSuccess}
                  className="w-full py-3 px-4 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 transition-all flex items-center justify-center gap-2 shadow-md"
                >
                  <CheckIcon size={15} />
                  <span>
                    {sslcommerzProcessing
                      ? "Completing Sandbox Payment..."
                      : "Success — Complete Sandbox Payment"}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={sslcommerzProcessing}
                  onClick={handleSslcommerzCancel}
                  className="w-full py-2.5 px-4 rounded-xl text-xs font-semibold text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-500/30 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-all"
                >
                  Cancel / Fail Payment
                </button>
              </div>
            </div>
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
