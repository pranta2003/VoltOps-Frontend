import React, { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import api from "../../api/axios";
import { useAuth } from "../../context/AuthContext";

type GatewayTab = "cards" | "mobile" | "netbanking";

const MOBILE_BANKS = ["bKash", "Nagad", "Rocket", "Upay"] as const;
const NET_BANKS = ["City Bank", "BRAC Bank", "DBBL", "EBL"] as const;

export function SslcommerzGateway() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const amount = searchParams.get("amount") || "2,625.00";
  const plan = searchParams.get("plan") || "standard";
  const billingCycle = searchParams.get("billingCycle") || "Monthly";
  const tranId = searchParams.get("tran_id") || `SSLCZ-${Date.now()}`;
  const userId = searchParams.get("userId") || user?.id || "";
  const invoiceId = searchParams.get("invoiceId") || "";

  const [activeTab, setActiveTab] = useState<GatewayTab>("cards");
  const [selectedMobile, setSelectedMobile] = useState<string>("bKash");
  const [selectedBank, setSelectedBank] = useState<string>("City Bank");
  const [cardNumber, setCardNumber] = useState("4532 8900 1234 8910");
  const [cardExpiry, setCardExpiry] = useState("12/28");
  const [cardCvv, setCardCvv] = useState("424");
  const [cardHolder, setCardHolder] = useState(user?.name || "VoltOps Commercial Client");
  const [rememberMe, setRememberMe] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(true);
  const [authorizing, setAuthorizing] = useState(false);

  const apiBaseUrl = (api.defaults.baseURL || "http://localhost:5000/api").replace(/\/+$/, "");

  function handlePay() {
    if (authorizing || (activeTab === "cards" && !acceptedTerms)) return;
    setAuthorizing(true);
    const cardType =
      activeTab === "mobile"
        ? `${selectedMobile.toUpperCase()}-${selectedMobile}`
        : activeTab === "netbanking"
        ? `NETBANK-${selectedBank}`
        : "CARD-VISA";
    const params = new URLSearchParams({
      tran_id: tranId,
      userId,
      plan,
      billingCycle,
      amount,
      card_type: cardType,
      status: "VALID",
      val_id: "SANDBOX_VALIDATED",
    });
    const successEndpoint = invoiceId
      ? `${apiBaseUrl}/customers/invoices/${encodeURIComponent(invoiceId)}/sslcommerz/success`
      : `${apiBaseUrl}/customers/subscription/sslcommerz/success`;
    window.location.assign(`${successEndpoint}?${params.toString()}`);
  }

  function handleCancel() {
    if (invoiceId) {
      navigate(`/customer/invoices?payment=cancel`);
      return;
    }
    navigate(`/checkout?plan=${encodeURIComponent(plan)}&payment=cancel`);
  }

  return (
    <div
      className="min-h-screen w-full flex items-center justify-center px-4 py-12"
      style={{ backgroundColor: "#e5e7eb" }}
    >
      <div className="relative w-full max-w-md pt-10">
        {/* Top Overlapping Circular SSLCommerz Sandbox Badge */}
        <div className="absolute left-1/2 -top-1 -translate-x-1/2 z-10 flex flex-col items-center">
          <div className="w-20 h-20 rounded-full bg-[#1d4ed8] border-4 border-white shadow-lg flex flex-col items-center justify-center text-white">
            <span className="text-[11px] font-extrabold tracking-tight leading-none">SSLCommerz</span>
            <span className="mt-1 px-1.5 py-0.5 rounded bg-amber-400 text-[8px] font-extrabold uppercase tracking-wider text-slate-950">
              SANDBOX
            </span>
          </div>
        </div>

        {/* Crisp White Gateway Card */}
        <div className="bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden text-slate-800">
          {/* Merchant Header */}
          <div className="pt-12 pb-4 px-6 text-center border-b border-slate-100">
            <h1 className="text-base font-bold text-slate-900">VoltOps Commercial</h1>
            <div className="mt-2 flex items-center justify-center gap-5 text-[11px] font-medium text-slate-500">
              <span className="inline-flex items-center gap-1 hover:text-blue-600 cursor-pointer">
                <span>Support</span>
              </span>
              <span className="inline-flex items-center gap-1 hover:text-blue-600 cursor-pointer">
                <span>FAQ</span>
              </span>
              <span className="inline-flex items-center gap-1 hover:text-blue-600 cursor-pointer">
                <span>Offers</span>
              </span>
            </div>
          </div>

          {/* Royal Blue Tab Bar */}
          <div className="grid grid-cols-3 bg-[#2563eb] text-white text-[11px] font-bold tracking-wide">
            {[
              { id: "cards", label: "CARDS" },
              { id: "mobile", label: "MOBILE BANKING" },
              { id: "netbanking", label: "NET BANKING" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as GatewayTab)}
                className={`py-3 px-2 text-center transition-colors border-b-[3px] ${
                  activeTab === tab.id
                    ? "border-amber-300 bg-[#1d4ed8] text-white"
                    : "border-transparent text-blue-100 hover:bg-[#1e40af]/60"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Tab Content */}
          <div className="p-6 space-y-4">
            {activeTab === "cards" && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-600">Accepted Cards</span>
                  <div className="flex items-center gap-1.5 text-[10px] font-extrabold">
                    <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200">VISA</span>
                    <span className="px-2 py-0.5 rounded bg-orange-50 text-orange-700 border border-orange-200">
                      Mastercard
                    </span>
                    <span className="px-2 py-0.5 rounded bg-sky-50 text-sky-700 border border-sky-200">AMEX</span>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <input
                    type="text"
                    aria-label="Enter Card Number"
                    placeholder="Enter Card Number"
                    value={cardNumber}
                    onChange={(e) => setCardNumber(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <div className="grid grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      aria-label="MM/YY"
                      placeholder="MM/YY"
                      value={cardExpiry}
                      onChange={(e) => setCardExpiry(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <input
                      type="text"
                      aria-label="CVC/CVV"
                      placeholder="CVC/CVV"
                      value={cardCvv}
                      onChange={(e) => setCardCvv(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <input
                    type="text"
                    aria-label="Card Holder Name"
                    placeholder="Card Holder Name"
                    value={cardHolder}
                    onChange={(e) => setCardHolder(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div className="space-y-1.5 pt-1 text-[11px] text-slate-600">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span>Remember Me for faster sandbox checkout</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={acceptedTerms}
                      onChange={(e) => setAcceptedTerms(e.target.checked)}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span>I agree to the SSLCommerz Sandbox Terms &amp; Conditions</span>
                  </label>
                </div>
              </div>
            )}

            {activeTab === "mobile" && (
              <div className="space-y-3">
                <p className="text-xs font-semibold text-slate-600">Select Mobile Banking Wallet</p>
                <div className="grid grid-cols-2 gap-2.5">
                  {MOBILE_BANKS.map((wallet) => (
                    <button
                      key={wallet}
                      type="button"
                      onClick={() => setSelectedMobile(wallet)}
                      className={`py-3 px-3 rounded-xl border text-xs font-bold transition-all ${
                        selectedMobile === wallet
                          ? "border-[#2563eb] bg-blue-50 text-[#1d4ed8] shadow-sm"
                          : "border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300"
                      }`}
                    >
                      {wallet}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-slate-500">
                  Selected wallet: <strong className="text-slate-700">{selectedMobile}</strong> — sandbox payment will auto-validate and activate your coverage immediately.
                </p>
              </div>
            )}

            {activeTab === "netbanking" && (
              <div className="space-y-3">
                <p className="text-xs font-semibold text-slate-600">Select Net Banking Partner</p>
                <div className="grid grid-cols-2 gap-2.5">
                  {NET_BANKS.map((bank) => (
                    <button
                      key={bank}
                      type="button"
                      onClick={() => setSelectedBank(bank)}
                      className={`py-3 px-3 rounded-xl border text-xs font-bold transition-all ${
                        selectedBank === bank
                          ? "border-[#2563eb] bg-blue-50 text-[#1d4ed8] shadow-sm"
                          : "border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300"
                      }`}
                    >
                      {bank}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Primary Pay Button */}
            <div className="pt-2 space-y-2.5">
              <div className="flex items-center justify-between text-[11px] text-slate-500 px-1">
                <span>Total Payable (incl. 5% VAT)</span>
                <span className="font-mono font-bold text-slate-800">৳{amount} BDT</span>
              </div>
              <button
                type="button"
                disabled={authorizing || (activeTab === "cards" && !acceptedTerms)}
                onClick={handlePay}
                className="w-full py-3.5 px-4 rounded-xl text-xs font-extrabold tracking-wide text-white bg-[#2563eb] hover:bg-[#1d4ed8] disabled:opacity-60 transition-all shadow-md flex items-center justify-center gap-2"
              >
                {authorizing ? (
                  <>
                    <span className="w-4 h-4 rounded-full border-2 border-white/40 border-t-white animate-spin" />
                    <span>Authorizing...</span>
                  </>
                ) : (
                  <span>PAY ৳{amount} BDT</span>
                )}
              </button>

              <div className="text-center">
                <button
                  type="button"
                  disabled={authorizing}
                  onClick={handleCancel}
                  className="text-xs font-medium text-slate-500 hover:text-rose-600 transition-colors"
                >
                  Cancel Payment
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default SslcommerzGateway;
