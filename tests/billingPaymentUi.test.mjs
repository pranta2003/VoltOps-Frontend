import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  PAYG_TECHNICIAN_FEE,
  buildWorkOrderInvoiceItems,
  calculateWorkOrderInvoiceTotal,
  getBillingPlanRuleLabel,
  getDefaultTechnicianFee,
  isPayAsYouGoPlan,
  normalizePlanCodeToCoveragePlan,
  parseNonNegativeBdt,
} from "../src/utils/billing.ts";

const root = process.cwd();

function readSrc(relPath) {
  return fs.readFileSync(path.join(root, relPath), "utf8");
}

test("1. Deterministic plan billing math covers Pay-As-You-Go (PLAN_A) vs Subscription (PLAN_B/C/D)", () => {
  assert.equal(PAYG_TECHNICIAN_FEE, 350);
  assert.equal(normalizePlanCodeToCoveragePlan("PLAN_A"), "8hr");
  assert.equal(normalizePlanCodeToCoveragePlan("PLAN_B"), "247-standard");
  assert.equal(normalizePlanCodeToCoveragePlan("PLAN_C"), "247-priority");
  assert.equal(normalizePlanCodeToCoveragePlan("PLAN_D"), "custom");

  assert.equal(isPayAsYouGoPlan("PLAN_A"), true);
  assert.equal(isPayAsYouGoPlan("8hr"), true);
  assert.equal(isPayAsYouGoPlan("PLAN_B"), false);
  assert.equal(isPayAsYouGoPlan("247-priority"), false);

  assert.equal(getDefaultTechnicianFee("PLAN_A"), 350);
  assert.equal(getDefaultTechnicianFee("PLAN_B"), 0);
  assert.equal(getDefaultTechnicianFee("PLAN_C"), 0);
  assert.equal(getDefaultTechnicianFee("PLAN_D"), 0);

  // Pay-As-You-Go: ৳350 technician fee + ৳500 seal kit = ৳850
  const paygWithParts = calculateWorkOrderInvoiceTotal({
    coveragePlan: "PLAN_A",
    extraPartsCost: "500",
  });
  assert.deepEqual(paygWithParts, {
    isPayAsYouGo: true,
    technicianFee: 350,
    extraPartsCost: 500,
    totalAmount: 850,
  });

  // Pay-As-You-Go with custom dispatcher labor fee override
  const paygCustomLabor = calculateWorkOrderInvoiceTotal({
    coveragePlan: "8hr",
    laborFee: 400,
    extraPartsCost: 500,
  });
  assert.equal(paygCustomLabor.totalAmount, 900);

  // Subscription plans: ৳0 technician fee + ৳500 parts = ৳500
  const subWithParts = calculateWorkOrderInvoiceTotal({
    coveragePlan: "PLAN_B",
    extraPartsCost: 500,
  });
  assert.deepEqual(subWithParts, {
    isPayAsYouGo: false,
    technicianFee: 0,
    extraPartsCost: 500,
    totalAmount: 500,
  });

  // Subscription plan with no parts = ৳0
  const subNoParts = calculateWorkOrderInvoiceTotal({
    coveragePlan: "PLAN_C",
    extraPartsCost: 0,
  });
  assert.equal(subNoParts.totalAmount, 0);

  // Negative or malformed inputs safely clamp to 0
  assert.equal(parseNonNegativeBdt(-250), 0);
  assert.equal(parseNonNegativeBdt("abc"), 0);
  assert.equal(parseNonNegativeBdt("৳500"), 500);

  // Plan rule labels
  assert.equal(
    getBillingPlanRuleLabel("PLAN_A"),
    "Pay-As-You-Go: ৳350 technician fee + parts"
  );
  assert.equal(
    getBillingPlanRuleLabel("PLAN_C"),
    "Subscription: Technician fee covered (৳0) + parts only"
  );

  // Clean itemized line descriptions
  const items = buildWorkOrderInvoiceItems("INV-1", {
    technicianFee: 350,
    extraPartsCost: 500,
    extraPartsDescription: "Seal kit",
  });
  assert.equal(items.length, 2);
  assert.equal(items[0].description, "Technician Fee");
  assert.equal(items[0].totalPrice, 350);
  assert.equal(items[1].description, "Extra Parts · Seal kit");
  assert.equal(items[1].totalPrice, 500);
});

test("2. Technician completion form collects numeric Extra Parts Cost (৳) and submits it from Dashboard and MyJobs", () => {
  const modal = readSrc("src/components/CompleteJobModal.tsx");
  assert.ok(modal.includes("Work Summary"));
  assert.ok(modal.includes("Parts Used (optional)"));
  assert.ok(modal.includes("Extra Parts Cost (৳)"));
  assert.ok(modal.includes('type="number"'));

  const techDash = readSrc("src/pages/TechnicianDashboard.tsx");
  assert.ok(techDash.includes("extraPartsCost={extraPartsCost}"));
  assert.ok(techDash.includes("parseNonNegativeBdt(extraPartsCost)"));

  const myJobs = readSrc("src/pages/technician/MyJobs.tsx");
  assert.ok(myJobs.includes("extraPartsCost={extraPartsCost}"));
  assert.ok(myJobs.includes("parseNonNegativeBdt(extraPartsCost)"));

  const techService = readSrc("src/services/technicianService.ts");
  assert.ok(techService.includes("extraPartsCost: normalizedExtraPartsCost"));
});

test("3. Dispatcher Sign-Off Modal renders compact Final Bill Preview and sends confirmed costs", () => {
  const dispDash = readSrc("src/pages/dispatcher/DispatcherDashboard.tsx");
  assert.ok(dispDash.includes("Final Bill Preview"));
  assert.ok(dispDash.includes("getBillingPlanRuleLabel(reviewingOrder.coveragePlan)"));
  assert.ok(dispDash.includes("Technician Fee (৳)"));
  assert.ok(dispDash.includes("Extra Parts Cost (৳)"));
  assert.ok(dispDash.includes("Invoice Total"));
  assert.ok(dispDash.includes("laborFee: parseNonNegativeBdt(confirmedLaborFee)"));

  const dispService = readSrc("src/services/dispatcherService.ts");
  assert.ok(dispService.includes("normalizePlanCodeToCoveragePlan"));
  assert.ok(dispService.includes("payload.laborFee = opts.laborFee"));
  assert.equal(
    dispService.includes("Commercial Field Service:"),
    false,
    "Legacy hardcoded 150+320 offline invoice fallback must be removed"
  );
});

test("4. Customer Dashboard completed card shows Balance due + Pay Invoice CTA and deep-links by workOrderId", () => {
  const custDash = readSrc("src/pages/CustomerDashboard.tsx");
  assert.match(custDash, /customerService\s*\.getInvoices\(user\?\.id\)/);
  assert.ok(custDash.includes("Balance due: ৳"));
  assert.ok(custDash.includes("Pay Invoice"));
  assert.ok(custDash.includes("/customer/invoices?workOrderId="));
});

test("5. Customer Invoices page & service enforce live /invoices fetch, 4 gateways, deep-link, and zero decorative dots", () => {
  const custService = readSrc("src/services/customerService.ts");
  assert.ok(custService.includes('api.get("/invoices")'));
  assert.ok(custService.includes('description: "Technician Fee"'));
  assert.ok(custService.includes("outstandingBalance"));

  const invoicesPage = readSrc("src/pages/customer/CustomerInvoices.tsx");
  assert.ok(invoicesPage.includes('searchParams.get("workOrderId")'));
  assert.ok(invoicesPage.includes("Outstanding Balance"));
  assert.ok(invoicesPage.includes("Active Plan"));
  assert.ok(invoicesPage.includes('"bKash"'));
  assert.ok(invoicesPage.includes('"Nagad"'));
  assert.ok(invoicesPage.includes('"Rocket"'));
  assert.ok(invoicesPage.includes('"SSLCommerz"'));
  assert.ok(invoicesPage.includes("Print / Save PDF"));
  assert.equal(
    invoicesPage.includes("w-2 h-2 rounded-full"),
    false,
    "CustomerInvoices must not render decorative status dots"
  );
});
