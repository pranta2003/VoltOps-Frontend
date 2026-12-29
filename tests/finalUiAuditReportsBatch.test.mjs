import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  filterAuditNoise,
  formatAuditActionLabel,
  formatAuditSentence,
  formatAuditTimestamp,
  isHiddenAuditNoise,
  resolveAuditActor,
  resolveAuditSummary,
  resolveAuditTarget,
} from "../src/utils/auditLog.ts";
import { extractApiErrorMessage } from "../src/utils/apiError.ts";

const root = process.cwd();

function readSrc(relPath) {
  return fs.readFileSync(path.join(root, relPath), "utf8");
}

function collectAllSrcFiles(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectAllSrcFiles(fullPath));
    } else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) {
      files.push(fullPath);
    }
  }
  return files;
}

test("1. No 'Prototype Demonstration Rates' or 'Sunday demonstration' disclaimer remains anywhere in src/, while Checkout preserves Subtotal + VAT + Total", () => {
  const srcFiles = collectAllSrcFiles(path.join(root, "src"));
  for (const filePath of srcFiles) {
    const content = fs.readFileSync(filePath, "utf8");
    assert.equal(
      content.includes("Prototype Demonstration Rates"),
      false,
      `Found 'Prototype Demonstration Rates' in ${filePath}`
    );
    assert.equal(
      content.includes("Sunday demonstration"),
      false,
      `Found 'Sunday demonstration' in ${filePath}`
    );
  }

  const checkout = readSrc("src/pages/customer/Checkout.tsx");
  assert.ok(checkout.includes("Subtotal"));
  assert.ok(checkout.includes("VAT (5%)"));
  assert.ok(checkout.includes("Total Due Today"));
  assert.ok(!checkout.includes("Zero Monthly Retainer — Pay Per Job"), "Checkout must not repeat Pay-As-You-Go callout box");
  assert.ok(!checkout.includes("Instant Pay-As-You-Go Activation"), "Checkout must not render redundant 4-bullet box");

  const receipt = readSrc("src/components/DemonstrationReceiptModal.tsx");
  assert.ok(!receipt.includes("Commercial Facility Coordination"), "Receipt must not render robotic subtitle");
  assert.ok(!receipt.includes("5% Prototype Rate"), "Receipt must use clean VAT (5%) label");
  assert.ok(receipt.includes("Preview mode — no payment charged."), "Receipt must render subtle preview note");
});

test("2. Audit log formatting converts enum codes, filters MESSAGE_RECEIVED noise, formats timestamps cleanly, and suppresses empty targets", () => {
  assert.equal(formatAuditActionLabel("LEAVE_REQUEST_APPROVED"), "Leave Approved");
  assert.equal(formatAuditActionLabel("WORK_ORDER_ASSIGNED"), "Work Order Assigned");
  assert.equal(formatAuditActionLabel("STAFF_REPORT_SUBMITTED"), "Staff Report");
  assert.equal(formatAuditActionLabel("VERIFICATION_STATUS_CHANGED"), "Credential Review");
  assert.equal(formatAuditActionLabel("CUSTOM_TECH_CHECK"), "Custom Tech Check");
  assert.equal(formatAuditActionLabel("SUBSCRIPTION_ACTIVATED_PAYG"), "Plan Activated");
  assert.equal(formatAuditActionLabel("TECH_DISPATCHED"), "Assigned");
  assert.equal(formatAuditActionLabel("SERVICE_REQUEST_NEW"), "New Request");

  // Strip technical jargon and internal entities from summaries and targets
  assert.equal(resolveAuditTarget({ targetEntity: "CustomerSubscription" }), "");
  assert.equal(
    resolveAuditSummary({
      summary: "Activated PLAN_A (Pay-As-You-Go, ৳0/mo) via zero_fee_direct (Ref: PAYG-17985123)",
    }),
    "Activated Pay-As-You-Go (৳0/mo)"
  );
  assert.equal(
    formatAuditSentence({
      actorName: "ramin",
      action: "SUBSCRIPTION_ACTIVATED_PAYG",
      targetEntity: "CustomerSubscription",
      summary: "Activated PLAN_A (Pay-As-You-Go, ৳0/mo) via zero_fee_direct (Ref: PAYG-17985123)",
    }),
    "ramin activated Pay-As-You-Go (৳0/mo)"
  );

  // DispatchAuditLog removes Export JSON and All severities clutter
  const dispatchAudit = readSrc("src/pages/dispatcher/DispatchAuditLog.tsx");
  assert.equal(dispatchAudit.includes("Export JSON"), false, "DispatchAuditLog must not render Export JSON");
  assert.equal(dispatchAudit.includes("All severities"), false, "DispatchAuditLog must not render All severities filter");
  assert.ok(dispatchAudit.includes("formatAuditSentence"), "DispatchAuditLog must use 1-line plain-English sentences");

  assert.equal(isHiddenAuditNoise({ action: "MESSAGE_RECEIVED" }), true);
  assert.equal(isHiddenAuditNoise({ action: "STATUS_CHANGED", type: "MESSAGE_RECEIVED" }), true);
  assert.equal(isHiddenAuditNoise({ action: "LEAVE_REQUEST_APPROVED" }), false);

  const filtered = filterAuditNoise([
    { id: "notification_1", action: "MESSAGE_RECEIVED" },
    { id: "notification_2", action: "WORK_ORDER_ASSIGNED" },
  ]);
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].id, "notification_2");

  const formattedTime = formatAuditTimestamp("2026-12-22T18:23:13.694Z");
  assert.equal(formattedTime.includes("2026-12-22T"), false);
  assert.match(formattedTime, /^[A-Z][a-z]{2} \d{1,2}, \d{1,2}:\d{2} (AM|PM)$/);

  // Empty or missing targetLabel must resolve to "" even if notification_ ID is present
  assert.equal(resolveAuditTarget({ targetLabel: "", targetId: "notification_cmxz123" }), "");
  assert.equal(resolveAuditTarget({ targetLabel: null, targetId: "notification_cmxz123" }), "");
  assert.equal(resolveAuditTarget({ targetId: "notification_cmxz123" }), "");
  assert.equal(resolveAuditTarget({ targetLabel: "WO-3005", targetId: "wo-id" }), "WO-3005");
  assert.equal(resolveAuditTarget({ targetId: "WO-2998" }), "WO-2998");

  assert.equal(resolveAuditActor({ actorName: "  Tania Akter  " }), "Tania Akter");
  assert.equal(resolveAuditActor({ actorName: "" }), "");
  assert.equal(resolveAuditSummary({ summary: "  Leave approved by dispatcher  " }), "Leave approved by dispatcher");

  // Both audit pages use shared helpers and remove noisy list sub-rows
  for (const rel of [
    "src/pages/dispatcher/DispatchAuditLog.tsx",
    "src/pages/admin/AuditLog.tsx",
  ]) {
    const src = readSrc(rel);
    assert.ok(src.includes("filterAuditNoise"));
    assert.ok(src.includes("formatAuditActionLabel"));
    assert.ok(src.includes("formatAuditTimestamp"));
    assert.ok(src.includes("resolveAuditTarget"));
    assert.ok(src.includes("Copy Event ID"));
    assert.equal(src.includes("→ target:"), false, `${rel} must not hardcode '→ target:'`);
    assert.equal(src.includes("Event ID: {"), false, `${rel} must not render raw Event ID sub-row`);
  }
});

test("3. Leave request error extraction surfaces real 409 conflict messages via apiError.ts and refreshes history", () => {
  const conflictWithMessage = {
    message: "Request failed with status code 409",
    response: {
      status: 409,
      data: {
        message: "Leave dates overlap with an existing approved or pending leave request.",
      },
    },
  };
  assert.equal(
    extractApiErrorMessage(conflictWithMessage, "Failed to submit leave request."),
    "Leave dates overlap with an existing approved or pending leave request."
  );

  const conflictWithErrorField = {
    message: "Request failed with status code 409",
    response: {
      status: 409,
      data: {
        error: "You already have an overlapping leave request for these dates.",
      },
    },
  };
  assert.equal(
    extractApiErrorMessage(conflictWithErrorField, "Failed to submit leave request."),
    "You already have an overlapping leave request for these dates."
  );

  const bare409 = {
    message: "Request failed with status code 409",
    response: { status: 409, data: {} },
  };
  const bareResult = extractApiErrorMessage(bare409, "Failed to submit leave request.");
  assert.equal(bareResult.includes("Request failed with status code 409"), false);

  const leaveSrc = readSrc("src/pages/technician/LeaveRequests.tsx");
  assert.ok(leaveSrc.includes("extractApiErrorMessage"));
  assert.ok(leaveSrc.includes("await loadRequests()"));
  assert.ok(leaveSrc.includes("disabled={isSubmitting}"));
});

test("4. Technician verification and Admin reports use apiError.ts, show toasts, and hide Resolve/Dismiss on closed reports", () => {
  const adminSvc = readSrc("src/services/adminService.ts");
  const techVerif = readSrc("src/pages/admin/TechnicianVerification.tsx");
  const adminReports = readSrc("src/pages/admin/AdminReports.tsx");

  assert.ok(adminSvc.includes("api.patch(`/technicians/${techId}/verify`"));
  assert.ok(adminSvc.includes("extractApiErrorMessage"));
  assert.ok(techVerif.includes("await loadTechnicians()"));
  assert.ok(techVerif.includes("actionSuccessNotice"));
  assert.ok(techVerif.includes("modalError"));

  assert.ok(adminReports.includes("extractApiErrorMessage"));
  assert.ok(adminReports.includes("successMessage"));
  assert.ok(adminReports.includes("errorMessage"));
  assert.ok(adminReports.includes('normalizedStatus === "RESOLVED" || normalizedStatus === "DISMISSED"'));
  assert.ok(adminReports.includes("Closed"));
  assert.ok(adminReports.includes("Deactivated"));
  assert.ok(adminReports.includes("api.patch(`/reports/${id}/action`, payload)"));
});

test("5. Admin AuditLog clutter, Security Posture card, and all manual Refresh buttons are removed across portals", () => {
  const auditLog = readSrc("src/pages/admin/AuditLog.tsx");
  assert.equal(auditLog.includes("Export JSON"), false);
  assert.equal(auditLog.includes("Immutable ledger"), false);
  assert.equal(auditLog.includes("events recorded"), false);
  assert.equal(auditLog.includes("Live API"), false);
  assert.equal(auditLog.includes("RefreshCwIcon"), false);
  assert.ok(auditLog.includes('aria-label="Search audit records"'));
  assert.ok(auditLog.includes('aria-label="Filter by category"'));
  assert.ok(auditLog.includes('"CRITICAL"'));

  const adminDash = readSrc("src/pages/AdminDashboard.tsx");
  assert.equal(adminDash.includes("Security Posture"), false);
  assert.equal(adminDash.includes("0 Alerts"), false);
  assert.equal(adminDash.includes("All Roles Guarded"), false);
  assert.ok(adminDash.includes("md:grid-cols-3"));
  assert.ok(adminDash.includes("Platform status"));
  assert.ok(adminDash.includes("Pending Approvals"));
  assert.ok(adminDash.includes("System Accounts"));

  const srcFiles = collectAllSrcFiles(path.join(root, "src"));
  for (const filePath of srcFiles) {
    const content = fs.readFileSync(filePath, "utf8");
    assert.equal(
      /title="Refresh[^"]*"|aria-label="Refresh[^"]*"|>Refresh</.test(content),
      false,
      `Found manual Refresh button UI in ${filePath}`
    );
  }

  // Visibility-aware polling in MessagesPage remains intact
  const messagesPage = readSrc("src/pages/shared/MessagesPage.tsx");
  assert.ok(messagesPage.includes("visibilitychange"));
  assert.ok(messagesPage.includes("setInterval(refreshActive, 8000)"));
});

test("6. TechnicianDashboard removes Transit SLA and Passport Status cards in favor of compact Assigned Workload bar", () => {
  const techDash = readSrc("src/pages/TechnicianDashboard.tsx");
  assert.equal(techDash.includes("Transit SLA"), false, "TechnicianDashboard must not render Transit SLA card");
  assert.equal(techDash.includes("Passport Status"), false, "TechnicianDashboard must not render Passport Status card");
  assert.equal(techDash.includes("Arrival Active"), false, "TechnicianDashboard must not render Arrival Active");
  assert.equal(techDash.includes("Tier 1 Active"), false, "TechnicianDashboard must not render Tier 1 Active");
  assert.ok(techDash.includes("Assigned Workload"), "TechnicianDashboard must render compact Assigned Workload summary bar");
});

test("7. CustomerInvoices removes FairBillingPolicy and supports itemized work-order invoices with 4-gateway payment & receipt", () => {
  const invoicesPage = readSrc("src/pages/customer/CustomerInvoices.tsx");
  const custSvc = readSrc("src/services/customerService.ts");

  assert.equal(invoicesPage.includes("FairBillingPolicy"), false, "CustomerInvoices must not render FairBillingPolicy");
  assert.equal(invoicesPage.includes("HOW BILLING WORKS"), false, "CustomerInvoices must not render HOW BILLING WORKS");
  assert.ok(invoicesPage.includes("Outstanding Balance"), "CustomerInvoices must display Outstanding Balance");
  assert.ok(invoicesPage.includes("Pay Now"), "CustomerInvoices must render Pay Now action");
  assert.ok(invoicesPage.includes("Payment Receipt"), "CustomerInvoices must render printable Payment Receipt modal");
  assert.ok(invoicesPage.includes("Print / Save PDF"), "Payment Receipt modal must provide Print / Save PDF");
  for (const gw of ['"bKash"', '"Nagad"', '"Rocket"', '"SSLCommerz"']) {
    assert.ok(invoicesPage.includes(gw), `CustomerInvoices payment modal must support ${gw}`);
  }
  assert.ok(custSvc.includes('api.get("/invoices")'), "customerService.getInvoices must call GET /invoices");
  assert.ok(custSvc.includes("`/invoices/${invoice.id}/pay`"), "customerService.payInvoice must call POST /invoices/:id/pay");
  assert.ok(custSvc.includes("Visit / Labor Fee"), "customerService must itemize Visit / Labor Fee");
  assert.ok(custSvc.includes("Extra Parts"), "customerService must itemize Extra Parts");
});
