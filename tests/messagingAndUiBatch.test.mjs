import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { shouldShowSupportChatWidget } from "../src/utils/chatbotVisibility.ts";
import {
  stripLegacyLaborTag,
  cleanPartsDisplay,
  extractCompletedWorkCardDetails,
} from "../src/utils/completionReport.ts";
import {
  isRoleAllowedToMessage,
  filterAllowedMessageContacts,
  getMessagesRouteForRole,
} from "../src/utils/messageRbac.ts";

const root = process.cwd();

function readSrc(relPath) {
  return fs.readFileSync(path.join(root, relPath), "utf8");
}

test("1. SupportChatWidget visibility is strictly scoped to Landing (/) and Customer (/customer/*) routes", () => {
  assert.equal(shouldShowSupportChatWidget("/", null, false), true);
  assert.equal(shouldShowSupportChatWidget("/", "CUSTOMER", false), true);
  assert.equal(shouldShowSupportChatWidget("/customer", "CUSTOMER", false), true);
  assert.equal(shouldShowSupportChatWidget("/customer/invoices", "CUSTOMER", false), true);
  assert.equal(shouldShowSupportChatWidget("/customer/messages", "CUSTOMER", false), true);

  // Hidden for non-customer roles even at '/'
  assert.equal(shouldShowSupportChatWidget("/", "DISPATCHER", false), false);
  assert.equal(shouldShowSupportChatWidget("/", "TECHNICIAN", false), false);
  assert.equal(shouldShowSupportChatWidget("/", "ADMIN", false), false);
  assert.equal(shouldShowSupportChatWidget("/", null, true), false);

  // Hidden on portal sub-routes and auth pages
  assert.equal(shouldShowSupportChatWidget("/dispatcher", "DISPATCHER", false), false);
  assert.equal(shouldShowSupportChatWidget("/dispatcher/work-orders", "DISPATCHER", false), false);
  assert.equal(shouldShowSupportChatWidget("/technician/jobs", "TECHNICIAN", false), false);
  assert.equal(shouldShowSupportChatWidget("/admin/users", "ADMIN", false), false);
  assert.equal(shouldShowSupportChatWidget("/login", null, false), false);

  const appSrc = readSrc("src/App.tsx");
  assert.ok(appSrc.includes("ScopedSupportChatWidget"));
  assert.ok(appSrc.includes("shouldShowSupportChatWidget"));
});

test("2. stripLegacyLaborTag and cleanPartsDisplay remove legacy [Labor: ...] suffixes and placeholders", () => {
  assert.equal(
    stripLegacyLaborTag("Replaced tripped MCB and tightened busbar [Labor: 1.0 hour]"),
    "Replaced tripped MCB and tightened busbar"
  );
  assert.equal(
    stripLegacyLaborTag("Calibration completed [Labor: 3.0+ hours] on line 2"),
    "Calibration completed on line 2"
  );
  assert.equal(stripLegacyLaborTag("Fixed seal [Labor: 0.5 hr]"), "Fixed seal");
  assert.equal(stripLegacyLaborTag(null), "");

  assert.equal(cleanPartsDisplay("No replacement parts required (Diagnostic / Calibration only)"), null);
  assert.equal(cleanPartsDisplay("   "), null);
  assert.equal(cleanPartsDisplay("1x Seal kit"), "1x Seal kit");
});

test("3. extractCompletedWorkCardDetails extracts cleaned work done, parts used, extraPartsCost, and dispatcher note", () => {
  const details = extractCompletedWorkCardDetails(
    {
      workPerformed: "Replaced fuse link [Labor: 1.5 hours]",
      materialsUsed: "250A Fuse Link",
      extraPartsCost: 500,
      noteForCustomer: "Tested under full load for 15 mins.",
      dispatcherApprovedBy: "Rafiq Dispatcher",
    },
    "Fallback work notes"
  );

  assert.equal(details.workDone, "Replaced fuse link");
  assert.equal(details.partsUsed, "250A Fuse Link");
  assert.equal(details.extraPartsCost, 500);
  assert.equal(details.dispatcherNote, "Tested under full load for 15 mins.");
  assert.equal(details.approvedBy, "Rafiq Dispatcher");

  const zeroCost = extractCompletedWorkCardDetails({ notes: "Inspected panel [Labor: 1 hr]", extraPartsCost: 0 });
  assert.equal(zeroCost.workDone, "Inspected panel");
  assert.equal(zeroCost.extraPartsCost, 0);
  assert.equal(zeroCost.partsUsed, null);
});

test("4. CustomerDashboard renders extra parts, hides duplicate technician card when completed, and routes Message to /customer/messages", () => {
  const dashboard = readSrc("src/pages/CustomerDashboard.tsx");

  assert.ok(dashboard.includes("extractCompletedWorkCardDetails"));
  assert.ok(dashboard.includes("Parts used:"));
  assert.ok(dashboard.includes("Extra parts cost:"));
  assert.ok(dashboard.includes("/customer/invoices"));
  assert.ok(dashboard.includes("View Invoice"));
  assert.ok(dashboard.includes("Dispatcher note:"));
  assert.ok(dashboard.includes("Approved by"));

  // Duplicate technician card hidden on COMPLETED / CANCELLED
  assert.ok(dashboard.includes('activeRequestObj.displayStatus !== "COMPLETED"'));
  assert.ok(dashboard.includes('activeRequestObj.displayStatus !== "CANCELLED"'));

  // Dispatcher sleek contact card & direct messaging route (no CustomerSupportModal)
  assert.ok(!dashboard.includes("CustomerSupportModal"));
  assert.ok(!dashboard.includes("All coordination is handled through your dispatcher."));
  assert.ok(dashboard.includes('getMessagesRouteForRole("CUSTOMER"'));
  assert.ok(dashboard.includes("activeRequestObj.displayCode"));
});

test("5. KISS Complete Job modal and clean Dispatcher Completion Review modal remove bloat and legacy fields", () => {
  const completeModal = readSrc("src/components/CompleteJobModal.tsx");
  const techDash = readSrc("src/pages/TechnicianDashboard.tsx");
  const myJobs = readSrc("src/pages/technician/MyJobs.tsx");
  const dispDash = readSrc("src/pages/dispatcher/DispatcherDashboard.tsx");

  assert.ok(completeModal.includes("Complete Job · {workOrderCode}"));
  assert.ok(completeModal.includes("What did you fix?"));
  assert.ok(completeModal.includes("e.g. Seal kit"));
  assert.ok(!completeModal.includes("Labor Duration"));

  for (const src of [techDash, myJobs]) {
    assert.ok(src.includes("CompleteJobModal"));
    assert.ok(!src.includes("Labor Duration Spent"));
    assert.ok(!src.includes("Submitting this completion report records physical on-site restoration"));
  }

  assert.ok(!dispDash.includes("On-site diagnosis & root cause"));
  assert.ok(dispDash.includes("Review Completion · {formatWorkOrderCode(reviewingOrder)}"));
  assert.ok(dispDash.includes("stripLegacyLaborTag"));
  assert.ok(dispDash.includes("Note for customer (optional)"));
  assert.ok(dispDash.includes("Approve & Complete"));
});

test("6. Messages RBAC rules, portal routes, sidebar unread badge, and MESSAGE_RECEIVED notification routing", () => {
  const msgRbac = readSrc("src/utils/messageRbac.ts");
  const msgSvc = readSrc("src/services/messageService.ts");
  const msgPage = readSrc("src/pages/shared/MessagesPage.tsx");
  const appSrc = readSrc("src/App.tsx");
  const layoutSrc = readSrc("src/components/Layout.tsx");
  const notifSvc = readSrc("src/services/notificationService.ts");
  const notifCenter = readSrc("src/components/NotificationCenter.tsx");

  // Runtime RBAC filtering checks
  const sampleContacts = [
    { id: "c1", role: "CUSTOMER", name: "Cust" },
    { id: "t1", role: "TECHNICIAN", name: "Tech" },
    { id: "d1", role: "DISPATCHER", name: "Disp" },
    { id: "a1", role: "ADMIN", name: "Adm" },
  ];
  assert.deepEqual(
    filterAllowedMessageContacts("CUSTOMER", sampleContacts, "c1").map((c) => c.id),
    ["d1", "a1"]
  );
  assert.deepEqual(
    filterAllowedMessageContacts("TECHNICIAN", sampleContacts, "t1").map((c) => c.id),
    ["d1", "a1"]
  );
  assert.deepEqual(
    filterAllowedMessageContacts("DISPATCHER", sampleContacts, "d1").map((c) => c.id),
    ["c1", "t1", "a1"]
  );
  assert.deepEqual(
    filterAllowedMessageContacts("ADMIN", sampleContacts, "a1").map((c) => c.id),
    ["c1", "t1", "d1"]
  );
  assert.equal(isRoleAllowedToMessage("CUSTOMER", "TECHNICIAN"), false);
  assert.equal(isRoleAllowedToMessage("TECHNICIAN", "CUSTOMER"), false);
  assert.equal(
    getMessagesRouteForRole("CUSTOMER", "disp-9", "SR-1001"),
    "/customer/messages?with=disp-9&ref=SR-1001"
  );
  assert.equal(
    getMessagesRouteForRole("TECHNICIAN", "disp-9"),
    "/technician/messages?with=disp-9"
  );

  // RBAC rules present in source
  assert.ok(msgRbac.includes('CUSTOMER: ["DISPATCHER", "ADMIN"]'));
  assert.ok(msgRbac.includes('TECHNICIAN: ["DISPATCHER", "ADMIN"]'));
  assert.ok(msgRbac.includes('DISPATCHER: ["CUSTOMER", "TECHNICIAN", "ADMIN", "DISPATCHER"]'));
  assert.ok(msgRbac.includes('ADMIN: ["DISPATCHER", "TECHNICIAN", "CUSTOMER", "ADMIN"]'));
  assert.ok(msgSvc.includes("filterAllowedMessageContacts"));

  // Endpoints wired
  assert.ok(msgSvc.includes("/messages/contacts"));
  assert.ok(msgSvc.includes("/messages/conversations"));
  assert.ok(msgSvc.includes("/messages/with/"));
  assert.ok(msgSvc.includes("/messages/unread-count"));
  assert.ok(msgSvc.includes("/messages/read/"));

  // UI features in MessagesPage
  assert.ok(msgPage.includes("New Message"));
  assert.ok(msgPage.includes("8000"));
  assert.ok(msgPage.includes('e.key === "Enter"'));

  // Routes mounted in App.tsx & Layout.tsx
  for (const route of [
    "/customer/messages",
    "/dispatcher/messages",
    "/technician/messages",
    "/admin/messages",
  ]) {
    assert.ok(appSrc.includes(route), `Missing route ${route} in App.tsx`);
    assert.ok(layoutSrc.includes(route), `Missing nav link ${route} in Layout.tsx`);
  }
  assert.ok(layoutSrc.includes("unreadMessagesCount"));

  // MESSAGE_RECEIVED notification deep-linking
  assert.ok(notifSvc.includes('if (type === "MESSAGE_RECEIVED")'));
  assert.ok(notifSvc.includes("?with=${encodeURIComponent(senderId.trim())}"));
  assert.ok(notifCenter.includes("resolveNotificationRoute(n.link, n.type, role, n.senderId)"));
});

test("7. SkillPassport resolves real logged-in technician profile and detects expired licenses", () => {
  const skillPassport = readSrc("src/pages/technician/SkillPassport.tsx");
  const techService = readSrc("src/services/technicianService.ts");

  assert.ok(techService.includes("getMyProfile"));
  assert.ok(techService.includes("isLicenseExpired"));
  assert.match(skillPassport, /\.getMyProfile\(user\)/);
  assert.ok(!skillPassport.includes("Kamrul Islam"));
  assert.ok(!skillPassport.includes("EMP-ELEC-409"));
  assert.ok(!skillPassport.includes("Authoritative credentials validated against Department of Energy standards"));
  assert.ok(!skillPassport.includes("Primary and secondary trade domains where technician is cleared for solo emergency dispatch"));
  assert.ok(skillPassport.includes("/technician/messages"));
  assert.ok(skillPassport.includes("Message Dispatcher"));
  assert.ok(skillPassport.includes("Expired"));
});
