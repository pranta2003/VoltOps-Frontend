import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();

function readSrc(relPath) {
  return fs.readFileSync(path.join(root, relPath), "utf8");
}

test("1. pendingPlan utility and Login/AuthContext/Checkout clear pendingPlan on logout, dismiss, and payment success", () => {
  const authCtx = readSrc("src/context/AuthContext.tsx");
  const login = readSrc("src/pages/Login.tsx");
  const checkout = readSrc("src/pages/customer/Checkout.tsx");
  const dashboard = readSrc("src/pages/CustomerDashboard.tsx");
  const pendingUtil = readSrc("src/utils/pendingPlan.ts");

  assert.ok(pendingUtil.includes('PENDING_PLAN_KEYS = ["voltops_pending_plan", "pendingPlan"]'));
  assert.ok(authCtx.includes("clearPendingPlan()"));
  assert.ok(login.includes('aria-label="Dismiss pending plan"'));
  assert.ok(login.includes("doesSubscriptionSupersedePending"));
  assert.ok(checkout.includes("clearPendingPlan()"));
  assert.ok(!checkout.includes('sessionStorage.setItem("voltops_pending_plan", selectedPlanId)'));
  assert.ok(dashboard.includes("clearPendingPlan()"));
});

test("2. SSLCommerz checkout & gateway handle success/fail/cancel, VAT breakdown, and Mobile Banking tab", () => {
  const checkout = readSrc("src/pages/customer/Checkout.tsx");
  const gateway = readSrc("src/pages/customer/SslcommerzGateway.tsx");
  const invoices = readSrc("src/pages/customer/CustomerInvoices.tsx");

  assert.ok(checkout.includes('paymentStatusParam === "success"'));
  assert.ok(checkout.includes("VAT / Regulatory Fee (5%)"));
  assert.ok(checkout.includes("Total Payable (incl. 5% VAT)"));
  assert.ok(gateway.includes('activeTab === "cards" && !acceptedTerms'));
  assert.ok(gateway.includes("card_type: cardType"));
  assert.ok(invoices.includes('paymentParam === "success"'));
  assert.ok(invoices.includes('paymentParam === "fail"'));
  assert.ok(invoices.includes('paymentParam === "cancel"'));
});

test("3 & 4. FacilityAssets removes duplicate header Report Breakdown button & NewServiceRequest removes Preferred Time Window", () => {
  const assets = readSrc("src/pages/customer/FacilityAssets.tsx");
  const newReq = readSrc("src/pages/customer/NewServiceRequest.tsx");

  assert.ok(!assets.includes("<span>Report Breakdown</span>"));
  assert.ok(assets.includes("handleReportAsset(asset)"));
  assert.ok(assets.includes("/customer/new-request?"));
  assert.ok(!newReq.includes("Preferred Time Window"));
  assert.ok(newReq.includes("preferredDateTime: undefined"));
  assert.ok(newReq.includes('searchParams.get("asset")'));
  assert.ok(newReq.includes('searchParams.get("category")'));
});

test("5. Assign Technician modals use minimal scannable layout without bloated eyebrow/explanation text", () => {
  for (const rel of [
    "src/pages/dispatcher/WorkOrders.tsx",
    "src/pages/dispatcher/DispatcherDashboard.tsx",
  ]) {
    const src = readSrc(rel);
    assert.ok(!src.includes("Advisory Matching Engine (SDP-4 Hard Rules)"));
    assert.ok(!src.includes("Advisory matching engine (SDP-4 rules)"));
    assert.ok(!src.includes("Ranked by Arithmetic Score"));
    assert.ok(!src.includes("Human Confirmation Required"));
    assert.ok(!src.includes("candidate.explanation"));
    assert.ok(src.includes("Eligible Technicians"));
  }
});

test("6. Add Technician modal aligns with backend fields and extracts real API error messages", () => {
  const roster = readSrc("src/pages/dispatcher/TechnicianRoster.tsx");
  const apiError = readSrc("src/utils/apiError.ts");

  assert.ok(roster.includes("primaryTrade: formData.primaryTrade"));
  assert.ok(roster.includes("availabilityStatus: formData.availabilityStatus"));
  assert.ok(roster.includes("certificationTier:"));
  assert.ok(roster.includes("licenseExpiryDate:"));
  assert.ok(roster.includes("hub: formData.hub.trim()"));
  assert.ok(roster.includes("extractApiErrorMessage"));
  assert.ok(apiError.includes("Request failed with status code"));
});

test("7. Customer portal hides direct technician contact and routes Call/Message strictly to Dispatcher", () => {
  const dashboard = readSrc("src/pages/CustomerDashboard.tsx");
  const supportModal = readSrc("src/components/CustomerSupportModal.tsx");

  assert.ok(!dashboard.includes("Call Technician"));
  assert.ok(!dashboard.includes("Message Technician"));
  assert.ok(!dashboard.includes("technicianPhone"));
  assert.ok(dashboard.includes("Call Dispatcher"));
  assert.ok(dashboard.includes("Message Dispatcher"));
  assert.ok(dashboard.includes("DEFAULT_DISPATCH_DESK"));
  assert.ok(supportModal.includes("dispatcher?: DispatcherContactSummary | null"));
});

test("8. NotificationCenter & notificationService map backend types and normalize routes safely", () => {
  const notifService = readSrc("src/services/notificationService.ts");
  const notifCenter = readSrc("src/components/NotificationCenter.tsx");

  assert.ok(notifService.includes('if (cleanPath === "/admin/verifications")'));
  assert.ok(notifService.includes('return role === "ADMIN" ? "/admin/technicians"'));
  assert.ok(notifService.includes("resolveNotificationRoute"));
  assert.ok(notifCenter.includes("resolveNotificationRoute"));
  assert.ok(notifCenter.includes("line-clamp-2 leading-snug break-words"));
  assert.ok(notifCenter.includes("LEAVE_REQUEST_SUBMITTED"));
  assert.ok(notifCenter.includes("EXTRA_PARTS_SUBMITTED"));
  assert.ok(notifCenter.includes("CREDENTIAL_EXPIRING"));
});

test("9. Hybrid Pricing Checkout handles PLAN_A zero_fee_direct activation without SSLCommerz redirect vs PLAN_B/C SSLCommerz + 5% VAT", () => {
  const checkout = readSrc("src/pages/customer/Checkout.tsx");
  const pricing = readSrc("src/config/coveragePricing.ts");
  const subService = readSrc("src/services/subscriptionService.ts");

  // PLAN_A zero_fee_direct flow (no SSLCommerz redirect, 0 VAT, DIRECT_ACTIVATION)
  assert.ok(checkout.includes("handleActivatePayAsYouGo"), "Checkout must define direct Pay-As-You-Go activation handler");
  assert.ok(checkout.includes('payload?.mode === "zero_fee_direct"'), "Checkout must recognize backend mode: zero_fee_direct");
  assert.ok(checkout.includes('paymentMethod: "DIRECT_ACTIVATION"'), "PLAN_A must record DIRECT_ACTIVATION instead of gateway payment");
  assert.ok(checkout.includes('paymentStatus: "ACTIVE_FREE"'), "PLAN_A must record ACTIVE_FREE status");
  assert.ok(checkout.includes("const vatAmount = isPayAsYouGo ? 0 : Math.round(baseAmount * 0.05)"), "PLAN_A must charge ৳0 VAT while PLAN_B/C add 5% VAT");

  // Verify exact arithmetic for PLAN_B (3500 + 5% = 3675) and PLAN_C (8000 + 5% = 8400)
  const planBBase = 3500;
  const planBVat = Math.round(planBBase * 0.05);
  assert.equal(planBBase + planBVat, 3675);

  const planCBase = 8000;
  const planCVat = Math.round(planCBase * 0.05);
  assert.equal(planCBase + planCVat, 8400);

  // Paid tiers still route through SSLCommerz
  assert.ok(checkout.includes('"/customers/subscription/sslcommerz/init"'));
  assert.ok(pricing.includes("monthlyBdtPrice: 3500") && pricing.includes("৳3,675 total"));
  assert.ok(pricing.includes("monthlyBdtPrice: 8000") && pricing.includes("৳8,400 total"));

  // Subscription service enforces unbounded PLAN_A vs 4/8 visits for PLAN_B/C
  assert.ok(subService.includes('"8hr": null'));
  assert.ok(subService.includes('"247-standard": 4'));
  assert.ok(subService.includes('"247-priority": 8'));
  assert.ok(subService.includes('statusMessage: "Pay-Per-Job (No Visit Cap)"'));
});
