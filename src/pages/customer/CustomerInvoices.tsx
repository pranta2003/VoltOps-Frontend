import { useState, useEffect, useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Layout } from "../../components/Layout";
import { useAuth } from "../../context/AuthContext";
import { Invoice } from "../../types";
import { customerService } from "../../services/customerService";
import { operationalStore } from "../../services/operationalStore";
import { clearPendingPlan } from "../../utils/pendingPlan";
import { extractApiErrorMessage } from "../../utils/apiError";
import api from "../../api/axios";
import {
  CheckCircleIcon,
  ArrowRightIcon,
  PrinterIcon,
  XIcon,
} from "../../components/Icons";

const formatBDT = (amount: number) =>
  `৳${amount.toLocaleString("en-BD", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

const isInvoiceUnpaid = (status: Invoice["status"]) =>
  status === "UNPAID" || status === "PAYMENT_DUE";

const getDisplayInvoiceRef = (inv: Invoice) => inv.invoiceCode || inv.id;
const getDisplayWorkOrderRef = (inv: Invoice) => inv.workOrderCode || inv.workOrderId;

export function CustomerInvoices() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [paySuccess, setPaySuccess] = useState(false);
  const [paymentBanner, setPaymentBanner] = useState<{
    tone: "success" | "error" | "warning";
    text: string;
  } | null>(null);
  const [isPaying, setIsPaying] = useState(false);
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [payMethod, setPayMethod] = useState<"bKash" | "Nagad" | "Rocket" | "SSLCommerz">("bKash");
  const [payerReference, setPayerReference] = useState("");
  const [payError, setPayError] = useState<string | null>(null);
  const [receiptInvoice, setReceiptInvoice] = useState<Invoice | null>(null);
  const [activePlanName, setActivePlanName] = useState<string>("Loading plan...");
  const [hasActivePlan, setHasActivePlan] = useState<boolean>(false);

  function loadInvoices() {
    setIsLoading(true);
    setError(null);
    customerService
      .getInvoices(user?.id)
      .then((res) => {
        setInvoices(res.data);
        if (res.data.length > 0) {
          setSelectedInvoice((prev) => {
            if (prev) {
              const updated = res.data.find((i) => i.id === prev.id);
              if (updated) return updated;
            }
            return res.data[0];
          });
        } else {
          setSelectedInvoice(null);
        }
      })
      .catch((err) => {
        setError(err.message || "Failed to load invoices.");
      })
      .finally(() => {
        setIsLoading(false);
      });
  }

  const paymentParam = (searchParams.get("payment") || "").toLowerCase();

  useEffect(() => {
    if (paymentParam === "success") {
      clearPendingPlan();
      setPaymentBanner({
        tone: "success",
        text: "Payment confirmed! Your billing and subscription records have been refreshed.",
      });
    } else if (paymentParam === "fail" || paymentParam === "failed") {
      setPaymentBanner({
        tone: "error",
        text: "SSLCommerz payment failed or could not be verified. Please try again.",
      });
    } else if (paymentParam === "cancel" || paymentParam === "cancelled") {
      setPaymentBanner({
        tone: "warning",
        text: "SSLCommerz payment was cancelled. No charge was made.",
      });
    }
  }, [paymentParam]);

  useEffect(() => {
    loadInvoices();
    customerService
      .fetchLiveSubscription()
      .then((sub) => {
        if (sub && sub.planName) {
          setActivePlanName(sub.planName);
          setHasActivePlan(sub.hasActiveSubscription);
          if (sub.hasActiveSubscription) {
            clearPendingPlan();
          }
        } else {
          setActivePlanName("No Active Plan");
          setHasActivePlan(false);
        }
      })
      .catch(() => {
        setActivePlanName("No Active Plan");
        setHasActivePlan(false);
      });
    const unsubscribe = operationalStore.subscribe(() => {
      loadInvoices();
    });
    return unsubscribe;
  }, [user?.id, paymentParam]);

  const handlePayNow = (invoice?: Invoice) => {
    const target = invoice || selectedInvoice;
    if (!target || isPaying) return;
    setSelectedInvoice(target);
    setPayError(null);
    setPayerReference("");
    setPayModalOpen(true);
  };

  const handleConfirmPayment = async () => {
    if (!selectedInvoice || isPaying) return;
    if (payMethod !== "SSLCommerz" && !payerReference.trim()) {
      setPayError(`Enter your ${payMethod} wallet number (e.g. 01711000000).`);
      return;
    }
    setIsPaying(true);
    setPayError(null);
    try {
      const refValue =
        payMethod === "SSLCommerz"
          ? payerReference.trim() || "SSLCOMMERZ-GATEWAY"
          : payerReference.trim();
      const res = await customerService.payInvoice(selectedInvoice, {
        paymentMethod: payMethod,
        payerReference: refValue,
      });
      const paidInvoice = res.data;
      setInvoices((prev) =>
        prev.map((inv) => (inv.id === paidInvoice.id ? paidInvoice : inv))
      );
      setSelectedInvoice(paidInvoice);
      setPayModalOpen(false);
      setReceiptInvoice(paidInvoice);
      setPaySuccess(true);
      setTimeout(() => setPaySuccess(false), 3500);
    } catch (err: any) {
      setPayError(extractApiErrorMessage(err, "Payment failed. Please try again."));
    } finally {
      setIsPaying(false);
    }
  };

  const getStatusBadge = (status: Invoice["status"]) => {
    switch (status) {
      case "PAID":
        return "bg-emerald-50 text-emerald-800 border-emerald-300 dark:bg-emerald-500/10 dark:text-[#10b981] dark:border-emerald-500/20 font-semibold";
      case "PAYMENT_PENDING":
        return "bg-cyan-50 text-cyan-800 border-cyan-300 dark:bg-cyan-500/10 dark:text-cyan-400 dark:border-cyan-500/20 font-semibold";
      case "PAYMENT_DUE":
      default:
        return "bg-rose-50 text-[#8a1858] border-rose-300 dark:bg-rose-500/10 dark:text-rose-400 dark:border-rose-500/20 font-semibold";
    }
  };

  // Top Strip Metrics
  const outstandingBalance = useMemo(() => {
    return invoices
      .filter((inv) => inv.status !== "PAID")
      .reduce((sum, inv) => sum + inv.totalAmount, 0);
  }, [invoices]);

  const dueInvoicesCount = useMemo(() => {
    return invoices.filter((inv) => inv.status !== "PAID").length;
  }, [invoices]);

  return (
    <Layout title="Invoices">
      <div className="space-y-6 max-w-6xl mx-auto pb-24">
        {paymentBanner && (
          <div
            className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-3 ${
              paymentBanner.tone === "success"
                ? "bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-500/10 dark:border-emerald-500/25 dark:text-emerald-300"
                : paymentBanner.tone === "warning"
                ? "bg-amber-50 border-amber-200 text-amber-900 dark:bg-amber-500/10 dark:border-amber-500/25 dark:text-amber-300"
                : "bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-500/10 dark:border-rose-500/25 dark:text-rose-300"
            }`}
          >
            <span className="font-semibold">{paymentBanner.text}</span>
            <button
              type="button"
              onClick={() => {
                setPaymentBanner(null);
                if (searchParams.has("payment")) {
                  const next = new URLSearchParams(searchParams);
                  next.delete("payment");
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

        {error && (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 dark:bg-rose-500/10 dark:border-rose-500/20 dark:text-rose-400 text-xs flex items-center justify-between">
            <span>{error}</span>
            <button
              type="button"
              onClick={loadInvoices}
              className="font-bold underline hover:no-underline"
            >
              Retry
            </button>
          </div>
        )}

        {/* Compact Billing Summary Strip (Outstanding Balance + Active Plan) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {/* Card 1: Outstanding Balance */}
          <div className="p-4 rounded-xl border border-slate-300 dark:border-white/5 bg-white dark:bg-zinc-900 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.10)] dark:shadow-sm flex items-center justify-between gap-4 border-l-4 border-l-rose-500">
            <div>
              <span className="text-slate-600 dark:text-zinc-400 text-[11px] font-semibold block">
                Outstanding Balance
              </span>
              <div className="text-2xl font-bold font-heading tabular-nums text-slate-950 dark:text-zinc-100 mt-0.5">
                {formatBDT(outstandingBalance)}
              </div>
            </div>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-500/10 dark:text-rose-400 dark:border-transparent shrink-0">
              {dueInvoicesCount > 0 ? `${dueInvoicesCount} Due` : "Settled"}
            </span>
          </div>

          {/* Card 2: Active Plan */}
          <div className="p-4 rounded-xl border border-slate-300 dark:border-white/5 bg-white dark:bg-zinc-900 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.10)] dark:shadow-sm flex items-center justify-between gap-4 border-l-4 border-l-emerald-500">
            <div className="min-w-0">
              <span className="text-slate-600 dark:text-zinc-400 text-[11px] font-semibold block">
                Active Plan
              </span>
              <div className="text-lg font-bold font-heading text-slate-950 dark:text-zinc-100 truncate mt-0.5">
                {activePlanName}
              </div>
            </div>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-500/10 dark:text-[#10b981] dark:border-transparent shrink-0">
              {hasActivePlan ? "Active" : "Inactive"}
            </span>
          </div>
        </div>

        {isLoading ? (
          <div className="p-12 text-center text-xs text-slate-600 bg-white dark:bg-zinc-900 rounded-xl border border-slate-200/90 dark:border-white/5">
            Loading invoices…
          </div>
        ) : invoices.length === 0 ? (
          <div className="p-12 text-center text-xs text-slate-600 bg-white dark:bg-zinc-900 rounded-xl border border-slate-200/90 dark:border-white/5 space-y-3">
            <div className="text-base font-bold text-slate-950 dark:text-zinc-100">No Invoices Yet</div>
            <p className="max-w-md mx-auto text-slate-700 dark:text-zinc-400 font-medium">
              No invoices yet — your subscription receipts and work-order invoices will appear here.
            </p>
            <Link
              to="/customer"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white dark:bg-[#10b981] dark:text-zinc-950 shadow-sm"
            >
              <span>View Service Requests</span>
              <ArrowRightIcon size={12} />
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left: Invoice Listing (Master) */}
            <div className="lg:col-span-4 space-y-2.5">
              <div className="text-xs font-semibold text-slate-700 dark:text-zinc-400 flex items-center justify-between px-1">
                <span>Invoices</span>
                <span className="font-mono tabular-nums text-xs font-bold text-emerald-700 dark:text-[#10b981]">
                  {invoices.length} Total
                </span>
              </div>

              <div className="space-y-2">
                {invoices.map((inv) => {
                  const isSelected = selectedInvoice?.id === inv.id;
                  const unpaid = isInvoiceUnpaid(inv.status);
                  return (
                    <button
                      key={inv.id}
                      type="button"
                      onClick={() => setSelectedInvoice(inv)}
                      className={`w-full text-left p-3.5 rounded-xl border transition-all ${
                        isSelected
                          ? "bg-emerald-50/70 border-2 border-emerald-500 text-slate-900 shadow-sm dark:border-[#10b981] dark:bg-zinc-900 dark:shadow-sm dark:ring-1 dark:ring-[#10b981]"
                          : "border border-slate-300 bg-slate-50/70 hover:bg-slate-100 text-slate-800 dark:bg-zinc-900/60 dark:border-white/10 dark:text-zinc-400 dark:hover:border-white/20 dark:hover:text-zinc-200 shadow-2xs"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono tabular-nums font-bold text-xs text-slate-950 dark:text-zinc-100 truncate">
                          {getDisplayInvoiceRef(inv)}
                        </span>
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border shrink-0 ${getStatusBadge(
                            inv.status
                          )}`}
                        >
                          {inv.status === "PAID"
                            ? "Paid"
                            : inv.status === "PAYMENT_PENDING"
                            ? "Pending"
                            : "Unpaid"}
                        </span>
                      </div>
                      <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-zinc-400">
                        <span className="truncate">{inv.billingDate}</span>
                        <span className="font-mono font-bold text-xs text-slate-950 dark:text-zinc-100 tabular-nums shrink-0">
                          {formatBDT(inv.totalAmount)}
                        </span>
                      </div>
                      {unpaid && (
                        <div className="mt-1 text-[10px] font-mono text-slate-500 dark:text-zinc-500 truncate">
                          {getDisplayWorkOrderRef(inv)}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right: Full Itemized Invoice Detail */}
            {selectedInvoice && (
              <div className="lg:col-span-8 p-6 sm:p-7 rounded-xl border border-slate-300 dark:border-white/5 bg-white dark:bg-zinc-900 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.10)] space-y-6">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-white/5 pb-5">
                  <div>
                    <h2 className="font-heading font-extrabold text-xl text-slate-950 dark:text-zinc-50 tracking-tight font-mono tabular-nums">
                      {getDisplayInvoiceRef(selectedInvoice)}
                    </h2>
                    <div className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5 font-medium tabular-nums">
                      {selectedInvoice.billingDate} · {getDisplayWorkOrderRef(selectedInvoice)}
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-bold border ${getStatusBadge(
                        selectedInvoice.status
                      )}`}
                    >
                      {selectedInvoice.status === "PAID"
                        ? "Paid"
                        : selectedInvoice.status === "PAYMENT_PENDING"
                        ? "Pending"
                        : "Unpaid"}
                    </span>

                    {selectedInvoice.status === "PAID" ? (
                      <button
                        type="button"
                        onClick={() => setReceiptInvoice(selectedInvoice)}
                        className="px-3.5 py-1.5 rounded-lg text-xs font-semibold border border-emerald-300 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-500/20 transition-all flex items-center gap-1.5"
                      >
                        <PrinterIcon size={13} />
                        <span>Receipt</span>
                      </button>
                    ) : isInvoiceUnpaid(selectedInvoice.status) ? (
                      <button
                        type="button"
                        onClick={() => handlePayNow(selectedInvoice)}
                        disabled={isPaying}
                        className="px-4 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white dark:bg-[#10b981] dark:text-zinc-950 dark:hover:bg-[#34d399] transition-all shadow-sm disabled:opacity-50"
                      >
                        {isPaying ? "Processing…" : "Pay Now"}
                      </button>
                    ) : (
                      <span className="text-[11px] text-cyan-800 dark:text-cyan-400 font-semibold">
                        Awaiting Confirmation
                      </span>
                    )}
                  </div>
                </div>

                {paySuccess && (
                  <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 dark:bg-emerald-500/10 dark:border-emerald-500/20 dark:text-emerald-300 text-xs font-semibold flex items-center gap-2 animate-fade-in">
                    <CheckCircleIcon size={16} />
                    <span>Payment confirmed. Invoice marked as Paid.</span>
                  </div>
                )}

                {/* Itemized Table */}
                <div className="border border-slate-300 dark:border-white/5 rounded-xl overflow-hidden bg-slate-50/50 dark:bg-zinc-950/40">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="text-slate-700 dark:text-zinc-400 border-b border-slate-300/80 dark:border-white/5 bg-slate-100 dark:bg-zinc-950/80 text-[11px] font-semibold">
                        <th className="py-3 px-4">Description</th>
                        <th className="py-3 px-3 text-center w-20">Qty</th>
                        <th className="py-3 px-3 text-right w-28">Unit Price</th>
                        <th className="py-3 px-4 text-right w-28">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-white/5">
                      {selectedInvoice.items.map((item) => (
                        <tr key={item.id} className="hover:bg-slate-100/70 dark:hover:bg-zinc-800/20 transition-colors">
                          <td className="py-3.5 px-4 font-medium text-slate-950 dark:text-zinc-200">{item.description}</td>
                          <td className="py-3.5 px-3 text-center text-slate-700 dark:text-zinc-400 font-medium tabular-nums">{item.quantity}</td>
                          <td className="py-3.5 px-3 text-right text-slate-700 dark:text-zinc-400 font-medium tabular-nums">
                            {formatBDT(item.unitPrice)}
                          </td>
                          <td className="py-3.5 px-4 text-right font-bold text-slate-950 dark:text-zinc-100 tabular-nums">
                            {formatBDT(item.totalPrice)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Totals Breakdown */}
                <div className="flex flex-col items-end text-xs space-y-2 pt-1">
                  <div className="flex justify-between w-64 text-slate-700 dark:text-zinc-400">
                    <span className="font-medium">Subtotal:</span>
                    <span className="font-mono tabular-nums font-semibold text-slate-950 dark:text-zinc-200">
                      {formatBDT(selectedInvoice.subtotal)}
                    </span>
                  </div>
                  <div className="flex justify-between w-64 text-slate-700 dark:text-zinc-400">
                    <span className="font-medium">VAT ({(selectedInvoice.taxRate * 100).toFixed(0)}%):</span>
                    <span className="font-mono tabular-nums font-semibold text-slate-950 dark:text-zinc-200">
                      {formatBDT(selectedInvoice.taxAmount)}
                    </span>
                  </div>
                  <div className="flex justify-between w-64 font-heading font-extrabold text-base text-slate-950 dark:text-zinc-100 border-t border-slate-200 dark:border-white/10 pt-2.5">
                    <span>Total:</span>
                    <span className="text-emerald-700 dark:text-[#10b981] font-mono tabular-nums">
                      {formatBDT(selectedInvoice.totalAmount)}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {payModalOpen && selectedInvoice && (
        <div className="fixed inset-0 z-[9999] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-slate-900 p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/10 pb-3">
              <div>
                <h3 className="font-heading font-bold text-sm text-slate-950 dark:text-zinc-50">
                  Pay Invoice {selectedInvoice.id}
                </h3>
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  Amount Due: {formatBDT(selectedInvoice.totalAmount)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPayModalOpen(false)}
                className="text-xs font-semibold text-slate-500 hover:text-slate-900 dark:text-zinc-400"
              >
                Close
              </button>
            </div>

            {payError && (
              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 dark:bg-rose-500/10 dark:border-rose-500/20 dark:text-rose-300 text-xs">
                {payError}
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              {(["bKash", "Nagad", "Rocket", "SSLCommerz"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setPayMethod(m)}
                  className={`py-2 px-2 rounded-lg border font-semibold transition-all ${
                    payMethod === m
                      ? "border-emerald-600 bg-emerald-50 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300"
                      : "border-slate-200 dark:border-white/10 text-slate-700 dark:text-zinc-300"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>

            {payMethod !== "SSLCommerz" ? (
              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <label className="font-semibold text-slate-700 dark:text-zinc-300">
                    {payMethod} Transaction ID
                  </label>
                  <button
                    type="button"
                    onClick={() => setTxnId(`TXN-${payMethod.toUpperCase()}-9012`)}
                    className="text-[11px] font-semibold text-emerald-600 hover:underline"
                  >
                    Use Demo ID
                  </button>
                </div>
                <input
                  type="text"
                  value={txnId}
                  onChange={(e) => setTxnId(e.target.value)}
                  placeholder="Enter Transaction ID..."
                  className="w-full p-2 rounded-lg border border-slate-300 dark:border-white/10 bg-white dark:bg-zinc-950 text-slate-950 dark:text-zinc-50 font-mono"
                />
              </div>
            ) : (
              <p className="text-xs text-slate-600 dark:text-zinc-400">
                You will be redirected to SSLCommerz EasyCheckout to complete payment.
              </p>
            )}

            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPayModalOpen(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-zinc-300"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isPaying}
                onClick={handleConfirmPayment}
                className="px-4 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-50"
              >
                {isPaying ? "Processing..." : payMethod === "SSLCommerz" ? "Continue to SSLCommerz" : "Verify & Pay"}
              </button>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}
