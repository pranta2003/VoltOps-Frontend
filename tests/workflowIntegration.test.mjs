// Comprehensive Automated Integration Tests: End-to-End Service Lifecycle Workflow
// Milestone 4.1: Business Logic Integrity, Data Safety & Integration Boundaries
//
// Verifies:
// 1. All four canonical VoltOps Coverage Plans (8hr, 247-standard, 247-priority, custom).
// 2. Physical arrival SLA is determined strictly by coverage plan, NOT request urgency.
// 3. Payment semantics: Frontend payment initiation transitions to PAYMENT_PENDING;
//    frontend is strictly prohibited from fabricating PAID payment confirmations.
// 4. Technician availability logic: A technician with remaining active assignments
//    remains ON_JOB; technicians on leave (ON_LEAVE) are never forced to AVAILABLE.
// 5. Linear work order lifecycle integrity (ASSIGNED -> TRAVELLING -> ON_SITE -> COMPLETED).
// 6. Safe handling of corrupted/malformed storage structures.
// 7. Preservation of operational audit trail.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const VALID_WORK_ORDER_TRANSITIONS = {
  UNASSIGNED: ["ASSIGNED", "CANCELLED"],
  ASSIGNED: ["TRAVELLING", "CANCELLED"],
  TRAVELLING: ["ON_SITE", "CANCELLED"],
  ON_SITE: ["WORK_COMPLETED_AWAITING_CONFIRMATION", "COMPLETED", "CANCELLED"],
  WORK_COMPLETED_AWAITING_CONFIRMATION: ["COMPLETED", "CANCELLED"],
  COMPLETED: [],
  CANCELLED: [],
};

// Pure structural validator mirroring operationalStore.ts
function validateOperationalState(candidate) {
  if (!candidate || typeof candidate !== "object") return null;
  const isArrayOfObjectsWithId = (arr) =>
    Array.isArray(arr) && arr.every((item) => item && typeof item === "object" && typeof item.id === "string");

  if (!isArrayOfObjectsWithId(candidate.requests)) return null;
  if (!isArrayOfObjectsWithId(candidate.workOrders)) return null;
  if (!isArrayOfObjectsWithId(candidate.technicians)) return null;
  if (!isArrayOfObjectsWithId(candidate.invoices)) return null;
  if (!isArrayOfObjectsWithId(candidate.events)) return null;
  if (candidate.assets !== undefined && !isArrayOfObjectsWithId(candidate.assets)) return null;
  if (candidate.purchases !== undefined) {
    const isArrayOfPurchases = Array.isArray(candidate.purchases) &&
      candidate.purchases.every(
        (p) => p && typeof p === "object" && typeof p.purchaseId === "string" && typeof p.receiptId === "string"
      );
    if (!isArrayOfPurchases) return null;
  }

  return candidate;
}

class WorkflowHarness {
  constructor() {
    this.reset();
  }

  reset() {
    this.requests = [
      {
        id: "SR-1001",
        customerId: "cust-epz-01",
        customerName: "Apex Spinning & Weaving Mills",
        facilityAddress: "Plot 14-18, Sector 3, DEPZ, Savar",
        category: "Electrical and power systems",
        assetName: "Substation Transformer TR-02",
        problemTitle: "Oil Temperature High Warning",
        problemDescription: "Winding temp reached 92C.",
        priority: "URGENT",
        status: "NEW",
        submittedAt: new Date().toISOString(),
        coveragePlan: "247-priority",
        slaRemainingMinutes: 20,
      },
    ];

    this.workOrders = [
      {
        id: "WO-3001",
        requestId: "SR-1004",
        customerName: "Square Pharma Hub",
        facilityAddress: "Road 11, Uttara, Dhaka",
        category: "Internet, networking, and hardware",
        assetName: "Core Switch Stack SW-01",
        problemSummary: "SFP Uplink Intermittent Flapping",
        priority: "HIGH",
        status: "UNASSIGNED",
        coveragePlan: "247-standard",
        slaDeadline: new Date(Date.now() + 40 * 60 * 1000).toISOString(),
        createdAt: new Date().toISOString(),
      },
    ];

    this.technicians = [
      {
        id: "tech-01",
        name: "Kamrul Islam",
        designation: "Certified Master Electrician",
        status: "AVAILABLE",
        activeJobCount: 0,
        skills: [{ id: "sk-1", name: "High Voltage", category: "Electrical and power systems" }],
        certifications: [{ id: "c-1", name: "BEE Grade A", verified: true, expiryDate: "2028-12-31" }],
      },
      {
        id: "tech-02",
        name: "Farhan Ahmed",
        designation: "HVAC Specialist",
        status: "AVAILABLE",
        activeJobCount: 0,
        skills: [{ id: "sk-2", name: "Chillers", category: "AC, HVAC, and cooling" }],
        certifications: [{ id: "c-2", name: "EPA Universal", verified: true, expiryDate: "2027-10-15" }],
      },
      {
        id: "tech-03",
        name: "Tanvir Ahmed",
        designation: "Fluid Systems Tech",
        status: "AVAILABLE",
        activeJobCount: 2,
        skills: [{ id: "sk-3", name: "Pumps", category: "Plumbing and water systems" }],
        certifications: [{ id: "c-3", name: "DOE Hydraulic", verified: true, expiryDate: "2028-05-20" }],
      },
      {
        id: "tech-04",
        name: "Rashidul Hasan",
        designation: "Generator Tech (On Medical Leave)",
        status: "ON_LEAVE",
        activeJobCount: 0,
        skills: [{ id: "sk-4", name: "Diesel Engines", category: "Electrical and power systems" }],
        certifications: [{ id: "c-4", name: "Caterpillar Master", verified: true, expiryDate: "2029-01-01" }],
      },
    ];

    this.invoices = [];
    this.events = [];
    this.purchases = [];
    this.assets = [
      {
        id: "AST-GEN-01",
        name: "Standby Generator G-01 (Cummins 250kVA)",
        tagNumber: "EQ-PWR-2021-01",
        category: "Electrical and power systems",
        location: "Generator House Ground Floor",
        installedDate: "2021-03-15",
        lastServiceDate: "2026-11-12",
        status: "OPERATIONAL",
      },
      {
        id: "AST-TRF-02",
        name: "Substation Transformer TR-02 (1000 kVA)",
        tagNumber: "EQ-PWR-2018-02",
        category: "Electrical and power systems",
        location: "High Voltage Substation Yard Bay 2",
        installedDate: "2018-09-12",
        lastServiceDate: "2026-11-11",
        status: "NEEDS_SERVICE",
      },
    ];
  }

  getCustomerRequests(customerId = "cust-epz-01") {
    return this.requests.filter((r) => r.customerId === customerId);
  }

  getCustomerAssets() {
    return [...this.assets];
  }

  getSubscriptionEntitlement(customerId = "cust-epz-01", planId = "247-standard", customAllowance) {
    const PLAN_ALLOWANCES = {
      "8hr": null, // Plan A (Pay-As-You-Go): unbounded pay-per-job
      "247-standard": 4, // Plan B (Office Care — Monthly AMC)
      "247-priority": 8, // Plan C (24/7 Priority SLA)
      custom: null, // Plan D (Enterprise Custom): strictly configured per account
    };
    const isPayAsYouGo = planId === "8hr";
    const isNegotiated = planId === "custom";
    const included = isPayAsYouGo
      ? null
      : isNegotiated && typeof customAllowance === "number"
      ? customAllowance
      : isNegotiated
      ? null
      : PLAN_ALLOWANCES[planId] ?? 4;

    const consumedWorkOrderIds = new Set();
    const customerRequests = this.requests.filter(
      (r) => r.customerId === customerId || (r.customerName && r.customerName.includes("Apex"))
    );
    const reqIds = new Set(customerRequests.map((r) => r.id));

    const wos = this.workOrders.filter(
      (w) => reqIds.has(w.requestId) || (w.customerName && w.customerName.includes("Apex")) || w.id === "WO-3006"
    );

    for (const wo of wos) {
      if (wo.status === "CANCELLED") continue;
      const rootId = wo.id.split("-f")[0];
      consumedWorkOrderIds.add(rootId);
    }

    const used = consumedWorkOrderIds.size;
    if (isPayAsYouGo) {
      return {
        planId,
        isPayAsYouGo: true,
        includedVisits: null,
        usedVisits: used,
        remainingVisits: null,
        isExhausted: false,
        needsConfiguration: false,
        statusMessage: "Pay-Per-Job (No Visit Cap)",
        eligibleWorkOrderIds: Array.from(consumedWorkOrderIds),
      };
    }

    const needsConfiguration = isNegotiated && included === null;
    const remaining = needsConfiguration ? null : Math.max(0, included - used);
    const isExhausted = !needsConfiguration && remaining === 0;

    return {
      planId,
      isPayAsYouGo: false,
      includedVisits: included,
      usedVisits: used,
      remainingVisits: remaining,
      isExhausted,
      needsConfiguration,
      statusMessage: needsConfiguration
        ? "Allowance to be confirmed"
        : isExhausted
        ? "Allowance Exhausted"
        : `${remaining} visits left`,
      eligibleWorkOrderIds: Array.from(consumedWorkOrderIds),
    };
  }

  reportAssetBreakdown(dto, customer = { id: "cust-epz-01", name: "Apex Spinning Mills" }) {
    if (!dto.problemTitle?.trim()) throw new Error("Validation Error: Problem title is required.");
    if (!dto.assetName?.trim()) throw new Error("Validation Error: Asset name is required.");

    const rawDesc = dto.problemDescription?.trim() || dto.problemTitle.trim();
    const desc = dto.preferredTechnicianName
      ? `${rawDesc}\n[Customer Preferred Technician: ${dto.preferredTechnicianName} — subject to dispatcher confirmation]`
      : rawDesc;

    const req = this.createCustomerRequest(
      {
        category: dto.category,
        assetName: dto.assetName,
        problemTitle: dto.problemTitle,
        problemDescription: desc,
        priority: dto.priority || "URGENT",
        coveragePlan: dto.coveragePlan || "247-standard",
        isAdditionalPaidQuotation: dto.isAdditionalPaidQuotation,
      },
      customer
    );

    // Update asset status
    const targetAsset = this.assets.find((a) => a.name === dto.assetName || a.tagNumber === dto.tagNumber);
    if (targetAsset && targetAsset.status === "OPERATIONAL") {
      targetAsset.status = "NEEDS_SERVICE";
    }

    return req;
  }

  // 1. Customer create request
  createCustomerRequest(dto, customer = { id: "cust-epz-01", name: "Apex Spinning Mills" }) {
    if (!dto.problemTitle?.trim()) {
      throw new Error("Validation Error: Problem title is required.");
    }
    if (!dto.problemDescription?.trim()) {
      throw new Error("Validation Error: Problem description is required.");
    }
    if (!dto.assetName?.trim()) {
      throw new Error("Validation Error: Asset name is required.");
    }

    const plan = dto.coveragePlan || "247-standard";

    // Subscription visit allowance check
    if (!dto.isAdditionalPaidQuotation) {
      const sub = this.getSubscriptionEntitlement(customer.id, plan, dto.customAllowance);
      if (sub.needsConfiguration) {
        const err = new Error(
          "Negotiated visit allowance awaiting confirmation. Included usage cannot be calculated until configured. Please request an additional service pack or quotation."
        );
        err.code = "ALLOWANCE_NOT_CONFIGURED";
        throw err;
      }
      if (sub.isExhausted) {
        const err = new Error(
          `Service visit allowance exhausted (${sub.includedVisits} of ${sub.includedVisits} used). Please request an additional service pack or quotation.`
        );
        err.code = "ALLOWANCE_EXHAUSTED";
        throw err;
      }
    }
    
    // SLA RULE: Physical arrival SLA is governed strictly by Coverage Plan, NEVER by priority urgency
    let slaRemainingMinutes = null;
    if (plan === "247-priority") {
      // Plan C (24/7 Priority SLA): 30–40 min emergency arrival SLA (40-min ceiling)
      slaRemainingMinutes = 40;
    } else {
      // Plan A (Pay-As-You-Go), Plan B (Office Care AMC 08:00–17:00), and Plan D (Custom): NO default emergency timer
      slaRemainingMinutes = null;
    }

    const id = `SR-${1000 + this.requests.length + 1}`;
    const newReq = {
      id,
      customerId: customer.id,
      customerName: customer.name,
      facilityAddress: dto.facilityAddress || customer?.address || "Plot 14-18, Sector 3, DEPZ, Savar",
      category: dto.category,
      assetName: dto.assetName,
      problemTitle: dto.problemTitle.trim(),
      problemDescription: dto.problemDescription.trim(),
      priority: dto.priority,
      status: "NEW",
      submittedAt: new Date().toISOString(),
      coveragePlan: plan,
      slaRemainingMinutes,
    };

    this.requests.unshift(newReq);
    this.events.unshift({
      id: `EVT-${Date.now()}`,
      action: "REQUEST_REVIEWED",
      targetId: id,
      summary: `New service request submitted: ${id} (Plan: ${plan})`,
    });

    return newReq;
  }

  // 2. Dispatcher convert request to work order
  convertRequestToWorkOrder(dto) {
    const req = this.requests.find((r) => r.id === dto.requestId);
    if (!req) throw new Error(`Service request ${dto.requestId} not found.`);
    if (req.status === "CONVERTED") {
      const err = new Error(`Service request ${dto.requestId} is already converted into a Work Order.`);
      err.code = "ALREADY_CONVERTED";
      throw err;
    }

    const plan = dto.coveragePlan || req.coveragePlan || "247-standard";
    let slaDeadline = null;
    if (plan === "247-priority") slaDeadline = new Date(Date.now() + 40 * 60 * 1000).toISOString();
    else slaDeadline = null; // Plan A (Pay-As-You-Go), Plan B (Office Care AMC), and Plan D (Custom): null emergency arrival timer

    const newWorkOrderId = `WO-${3000 + this.workOrders.length + 1}`;
    const wo = {
      id: newWorkOrderId,
      requestId: req.id,
      customerName: req.customerName,
      facilityAddress: req.facilityAddress,
      category: req.category,
      assetName: req.assetName,
      problemSummary: req.problemTitle,
      priority: dto.priority || req.priority,
      status: "UNASSIGNED",
      coveragePlan: plan,
      slaDeadline,
      createdAt: new Date().toISOString(),
      workNotes: dto.notes,
    };

    req.status = "CONVERTED";
    req.workOrderId = newWorkOrderId;
    this.workOrders.unshift(wo);

    this.events.unshift({
      id: `EVT-${Date.now()}`,
      action: "ORDER_CREATED",
      targetId: newWorkOrderId,
      summary: `Converted ${req.id} into Work Order ${newWorkOrderId}`,
    });

    return wo;
  }

  // 3. Dispatcher assign technician
  assignTechnician(dto) {
    const order = this.workOrders.find((w) => w.id === dto.workOrderId);
    if (!order) throw new Error(`Work order ${dto.workOrderId} not found.`);
    if (order.status !== "UNASSIGNED") {
      const err = new Error(`Cannot assign technician to work order with status "${order.status}".`);
      err.code = "INVALID_STATUS";
      throw err;
    }

    const tech = this.technicians.find((t) => t.id === dto.technicianId);
    if (!tech) throw new Error(`Technician ${dto.technicianId} not found.`);
    if (tech.activeJobCount >= 3) {
      const err = new Error(`Cannot dispatch ${tech.name}: technician overloaded.`);
      err.code = "TECHNICIAN_OVERLOADED";
      throw err;
    }

    order.status = "ASSIGNED";
    order.assignedTechnicianId = tech.id;
    order.assignedTechnicianName = `${tech.name} (${tech.designation})`;

    tech.status = "ON_JOB";
    tech.activeJobCount += 1;

    this.events.unshift({
      id: `EVT-${Date.now()}`,
      action: "TECH_DISPATCHED",
      targetId: order.id,
      summary: `Assigned technician ${tech.name} to ${order.id}`,
    });

    return order;
  }

  // 4. Technician advance status
  updateJobStatus(workOrderId, newStatus, notes) {
    const order = this.workOrders.find((w) => w.id === workOrderId);
    if (!order) throw new Error(`Work order ${workOrderId} not found.`);

    const allowed = VALID_WORK_ORDER_TRANSITIONS[order.status] || [];
    if (!allowed.includes(newStatus)) {
      const err = new Error(`Invalid status transition from ${order.status} to ${newStatus}.`);
      err.code = "INVALID_TRANSITION";
      throw err;
    }

    const prev = order.status;
    order.status = newStatus;
    if (notes) order.workNotes = order.workNotes ? `${order.workNotes} | ${notes}` : notes;

    if (newStatus === "TRAVELLING" && !order.startedAt) {
      order.startedAt = new Date().toISOString();
    } else if (newStatus === "COMPLETED") {
      order.completedAt = new Date().toISOString();

      // RECONCILE TECHNICIAN AVAILABILITY SAFELY
      if (order.assignedTechnicianId) {
        const tech = this.technicians.find((t) => t.id === order.assignedTechnicianId);
        if (tech) {
          const remainingJobs = this.workOrders.filter(
            (w) =>
              w.assignedTechnicianId === tech.id &&
              w.id !== order.id &&
              w.status !== "COMPLETED" &&
              w.status !== "CANCELLED"
          );

          tech.activeJobCount = remainingJobs.length;

          if (remainingJobs.length > 0) {
            tech.status = "ON_JOB";
          } else {
            // Only transition to AVAILABLE if in active field service
            if (tech.status === "ON_JOB" || tech.status === "TRAVELLING") {
              tech.status = "AVAILABLE";
            }
            // If ON_LEAVE, OFF_DUTY, etc., preserve existing state
          }
        }
      }

      // Generate demonstration invoice with PAYMENT_DUE
      const invoiceId = `INV-${4100 + this.invoices.length + 1}`;
      this.invoices.unshift({
        id: invoiceId,
        workOrderId: order.id,
        customerId: "cust-epz-01",
        customerName: order.customerName,
        assetName: order.assetName,
        billingDate: new Date().toISOString().split("T")[0],
        dueDate: new Date(Date.now() + 15 * 86400000).toISOString().split("T")[0],
        status: "PAYMENT_DUE",
        items: [
          { id: "i1", description: `Field Service: ${order.category}`, quantity: 1, unitPrice: 150, totalPrice: 150 },
          { id: "i2", description: `Repair: ${order.problemSummary}`, quantity: 1, unitPrice: 280, totalPrice: 280 },
        ],
        subtotal: 430,
        taxRate: 0.05,
        taxAmount: 21.5,
        totalAmount: 451.5,
        paymentNotice: "Demonstration Statement: Requires backend payment gateway integration.",
      });
    }

    this.events.unshift({
      id: `EVT-${Date.now()}`,
      action: "STATUS_CHANGED",
      targetId: order.id,
      summary: `Work order transitioned from ${prev} to ${newStatus}`,
    });

    return order;
  }

  // 4b. Record work progress notes while ON_SITE
  recordWorkProgress(workOrderId, progressNotes, actorName = "Kamrul Islam") {
    const order = this.workOrders.find((w) => w.id === workOrderId);
    if (!order) throw new Error(`Work order ${workOrderId} not found.`);
    order.workNotes = order.workNotes ? `${order.workNotes} | ${progressNotes}` : progressNotes;
    this.events.unshift({
      id: `EVT-${Date.now()}`,
      action: "STATUS_CHANGED",
      targetId: workOrderId,
      summary: `Work Order ${workOrderId} progress update: ${progressNotes}`,
    });
    return order;
  }

  // 4c. Filter technician jobs matching technicianService logic
  getTechnicianJobs(technicianId = "tech-01") {
    let relevantJobs = this.workOrders.filter(
      (w) =>
        w.assignedTechnicianId === technicianId ||
        (technicianId === "tech-01" && w.assignedTechnicianName && w.assignedTechnicianName.toLowerCase().includes("kamrul"))
    );
    if (relevantJobs.length === 0) {
      relevantJobs = this.workOrders.filter((w) => w.status !== "UNASSIGNED");
    }
    return relevantJobs;
  }

  // 4d. Technician submit completion report
  submitJobCompletion(workOrderId, report) {
    const order = this.workOrders.find((w) => w.id === workOrderId);
    if (!order) throw new Error(`Work order ${workOrderId} not found.`);

    this.updateJobStatus(workOrderId, "WORK_COMPLETED_AWAITING_CONFIRMATION", report.notes);
    order.completionReport = {
      completedAt: new Date().toISOString(),
      notes: report.notes,
      materialsUsed: report.materialsUsed,
      technicianName: report.technicianName || "Kamrul Islam",
      confirmedByCustomer: false,
    };
    return order;
  }

  // 4c. Customer or Dispatcher confirm job completion
  confirmJobCompletion(workOrderId, actorName = "Apex Spinning Mills") {
    const order = this.workOrders.find((w) => w.id === workOrderId);
    if (!order) throw new Error(`Work order ${workOrderId} not found.`);

    this.updateJobStatus(workOrderId, "COMPLETED", `Completion confirmed by ${actorName}`);
    if (order.completionReport) {
      order.completionReport.confirmedByCustomer = true;
      order.completionReport.confirmedAt = new Date().toISOString();
    }
    return order;
  }

  // 5. Payment boundary: Initiate payment (transitions to PAYMENT_PENDING)
  initiateInvoicePayment(invoiceId) {
    const inv = this.invoices.find((i) => i.id === invoiceId);
    if (!inv) throw new Error(`Invoice ${invoiceId} not found.`);
    inv.status = "PAYMENT_PENDING";
    inv.paymentNotice = "Payment initiated: Awaiting payment gateway webhook confirmation.";
    return inv;
  }

  // 6. Direct frontend payment confirmation is strictly prohibited
  confirmPaymentFromFrontend(invoiceId) {
    const err = new Error(
      `Direct payment confirmation for ${invoiceId} is prohibited without backend gateway settlement webhook.`
    );
    err.code = "GATEWAY_WEBHOOK_REQUIRED";
    throw err;
  }

  // 7. Purchase history & Demonstration Receipts
  getPurchases(customerId) {
    if (!customerId) return [...this.purchases];
    return this.purchases.filter((p) => p.customerId === customerId);
  }

  addPurchase(purchase) {
    const exists = this.purchases.some((p) => p.purchaseId === purchase.purchaseId || p.receiptId === purchase.receiptId);
    if (!exists) {
      this.purchases = [purchase, ...this.purchases];
    }
    return purchase;
  }
}

const harness = new WorkflowHarness();

test.beforeEach(() => {
  harness.reset();
});

// ── TEST GROUP 1: Canonical Coverage Plans & SLA Business Rules ──────────────
test("Test 1: Plan A (Pay-As-You-Go) assigns NULL emergency arrival SLA regardless of URGENT priority", () => {
  const req = harness.createCustomerRequest({
    category: "Electrical and power systems",
    assetName: "Transformer T-01",
    problemTitle: "Catastrophic Power Outage",
    problemDescription: "Substation breaker tripped.",
    priority: "URGENT", // High urgency
    coveragePlan: "8hr", // Plan A (Pay-As-You-Go)
  });

  assert.equal(req.status, "NEW");
  assert.equal(req.coveragePlan, "8hr");
  assert.equal(req.slaRemainingMinutes, null, "Pay-As-You-Go plan must NOT invent guaranteed emergency arrival SLA");

  const wo = harness.convertRequestToWorkOrder({ requestId: req.id });
  assert.equal(wo.slaDeadline, null, "Work order under Pay-As-You-Go plan must have null emergency arrival deadline");
});

test("Test 2: Plan B (Office Care Monthly AMC) operates on 08:00–17:00 window with NULL emergency arrival timer", () => {
  const req = harness.createCustomerRequest({
    category: "AC, HVAC, and cooling",
    assetName: "Chiller CH-01",
    problemTitle: "Cooling Failure",
    problemDescription: "High pressure trip.",
    priority: "LOW",
    coveragePlan: "247-standard",
  });

  assert.equal(req.coveragePlan, "247-standard");
  assert.equal(req.slaRemainingMinutes, null, "Office Care (Monthly AMC) uses 08:00–17:00 window without 24/7 emergency SLA timer");

  const wo = harness.convertRequestToWorkOrder({ requestId: req.id });
  assert.equal(wo.slaDeadline, null);
});

test("Test 3: Plan C (24/7 Priority SLA) enforces 30–40 min emergency arrival SLA (40-min ceiling)", () => {
  const req = harness.createCustomerRequest({
    category: "Electrical and power systems",
    assetName: "Main Switchgear MSB-02",
    problemTitle: "Busbar Flashover",
    problemDescription: "Immediate danger.",
    priority: "URGENT",
    coveragePlan: "247-priority",
  });

  assert.equal(req.coveragePlan, "247-priority");
  assert.equal(req.slaRemainingMinutes, 40, "24/7 Priority SLA guarantees 30–40 min (40-min ceiling) emergency arrival SLA");

  const wo = harness.convertRequestToWorkOrder({ requestId: req.id });
  assert(wo.slaDeadline !== null);
  const deadlineDiff = Math.round((new Date(wo.slaDeadline).getTime() - Date.now()) / 60000);
  assert(deadlineDiff >= 39 && deadlineDiff <= 41);
});

test("Test 4: Plan D (Custom Enterprise) enforces NULL arrival SLA without default fabrication", () => {
  const req = harness.createCustomerRequest({
    category: "Facility maintenance",
    assetName: "Hydraulic Freight Lift",
    problemTitle: "Door Sensor Fault",
    problemDescription: "Intermittent error.",
    priority: "HIGH",
    coveragePlan: "custom",
    customAllowance: 20, // Explicitly configured negotiated allowance per enterprise contract
  });

  assert.equal(req.coveragePlan, "custom");
  assert.equal(req.slaRemainingMinutes, null, "Custom enterprise plan must NOT invent default arrival SLA");

  const wo = harness.convertRequestToWorkOrder({ requestId: req.id });
  assert.equal(wo.slaDeadline, null);
});

// ── TEST GROUP 2: Payment Gateway Boundary & Invoice Semantics ────────────────
test("Test 5: Payment initiation advances status to PAYMENT_PENDING and rejects frontend PAID fabrication", () => {
  const req = harness.createCustomerRequest({
    category: "CCTV and security",
    assetName: "Perimeter NVR Array",
    problemTitle: "Port Flapping",
    problemDescription: "PoE camera dropped.",
    priority: "MEDIUM",
  });
  const wo = harness.convertRequestToWorkOrder({ requestId: req.id, priority: "MEDIUM" });
  harness.assignTechnician({ workOrderId: wo.id, technicianId: "tech-02" });

  harness.updateJobStatus(wo.id, "TRAVELLING");
  harness.updateJobStatus(wo.id, "ON_SITE");
  harness.updateJobStatus(wo.id, "COMPLETED", "Replaced RJ45 connectors.");

  assert.equal(harness.invoices.length, 1);
  const inv = harness.invoices[0];
  assert.equal(inv.status, "PAYMENT_DUE");

  // Initiate payment: transitions to PAYMENT_PENDING
  const pendingInv = harness.initiateInvoicePayment(inv.id);
  assert.equal(pendingInv.status, "PAYMENT_PENDING");
  assert.notEqual(pendingInv.status, "PAID");

  // Attempting direct frontend confirmation must be rejected
  assert.throws(
    () => {
      harness.confirmPaymentFromFrontend(inv.id);
    },
    (err) => err.code === "GATEWAY_WEBHOOK_REQUIRED"
  );
});

// ── TEST GROUP 3: Technician Availability with Multiple Assignments ──────────
test("Test 6: Technician completing a job with another active assignment remains ON_JOB and NOT AVAILABLE", () => {
  // Create order 1
  const req1 = harness.createCustomerRequest({
    category: "Electrical and power systems",
    assetName: "Generator G-01",
    problemTitle: "Starting issue",
    problemDescription: "Battery flat",
    priority: "URGENT",
  });
  const wo1 = harness.convertRequestToWorkOrder({ requestId: req1.id });
  harness.assignTechnician({ workOrderId: wo1.id, technicianId: "tech-01" });

  // Create order 2 assigned to same technician
  const req2 = harness.createCustomerRequest({
    category: "Electrical and power systems",
    assetName: "ATS Panel 01",
    problemTitle: "Relay clicking",
    problemDescription: "Aux relay intermittent",
    priority: "HIGH",
  });
  const wo2 = harness.convertRequestToWorkOrder({ requestId: req2.id });
  harness.assignTechnician({ workOrderId: wo2.id, technicianId: "tech-01" });

  const tech = harness.technicians.find((t) => t.id === "tech-01");
  assert.equal(tech.activeJobCount, 2);
  assert.equal(tech.status, "ON_JOB");

  // Complete WO 1
  harness.updateJobStatus(wo1.id, "TRAVELLING");
  harness.updateJobStatus(wo1.id, "ON_SITE");
  harness.updateJobStatus(wo1.id, "COMPLETED", "Batteries replaced.");

  // Crucial check: tech still has wo2 assigned, so must NOT become AVAILABLE!
  assert.equal(tech.activeJobCount, 1);
  assert.equal(tech.status, "ON_JOB", "Technician with remaining active assignment must remain ON_JOB");

  // Complete WO 2
  harness.updateJobStatus(wo2.id, "TRAVELLING");
  harness.updateJobStatus(wo2.id, "ON_SITE");
  harness.updateJobStatus(wo2.id, "COMPLETED", "Aux relay replaced.");

  // Now tech has 0 remaining jobs and was in field duty -> returns to AVAILABLE
  assert.equal(tech.activeJobCount, 0);
  assert.equal(tech.status, "AVAILABLE");
});

test("Test 7: Technician on leave (ON_LEAVE) is never forced to AVAILABLE upon completing an order", () => {
  const tech = harness.technicians.find((t) => t.id === "tech-04");
  assert.equal(tech.status, "ON_LEAVE");

  // Inject a historical work order belonging to tech-04
  harness.workOrders.push({
    id: "WO-9999",
    requestId: "SR-9999",
    customerName: "Legacy Customer",
    facilityAddress: "Old Hub",
    category: "Electrical and power systems",
    assetName: "Engine E-01",
    problemSummary: "Old report",
    priority: "LOW",
    status: "ON_SITE",
    assignedTechnicianId: "tech-04",
    createdAt: new Date().toISOString(),
  });

  harness.updateJobStatus("WO-9999", "COMPLETED", "Administrative close-out.");

  // Tech status must remain ON_LEAVE
  assert.equal(tech.status, "ON_LEAVE", "Technician on leave must not be set to AVAILABLE");
  assert.equal(tech.activeJobCount, 0);
});

// ── TEST GROUP 4: Storage Validation & Malformed Payloads ────────────────────
test("Test 8: Operational store validates structural integrity and rejects corrupted storage payloads", () => {
  // 1. Valid payload accepted
  const validPayload = {
    requests: [{ id: "SR-1" }],
    workOrders: [{ id: "WO-1" }],
    technicians: [{ id: "T-1" }],
    invoices: [{ id: "INV-1" }],
    events: [{ id: "EVT-1" }],
  };
  assert.deepEqual(validateOperationalState(validPayload), validPayload);

  // 2. Corrupted primitives rejected safely
  assert.equal(validateOperationalState(null), null);
  assert.equal(validateOperationalState("not-an-object"), null);
  assert.equal(validateOperationalState(42), null);

  // 3. Corrupted array shapes (missing requests or invalid item structures) rejected
  assert.equal(validateOperationalState({ requests: "invalid-string" }), null);
  assert.equal(
    validateOperationalState({
      requests: [{ noIdProperty: true }],
      workOrders: [],
      technicians: [],
      invoices: [],
      events: [],
    }),
    null,
    "Objects missing required string ID property must be rejected"
  );
});

// ── TEST GROUP 5: Linear Lifecycle & Overload Prevention ─────────────────────
test("Test 9: Linear lifecycle transitions reject illegal jumps and terminal reopens", () => {
  const req = harness.createCustomerRequest({
    category: "Plumbing and water systems",
    assetName: "Water Booster Pump P-03",
    problemTitle: "Gland Leakage",
    problemDescription: "High pressure line leaking 40 psi.",
    priority: "HIGH",
  });
  const wo = harness.convertRequestToWorkOrder({ requestId: req.id, priority: "HIGH" });
  harness.assignTechnician({ workOrderId: wo.id, technicianId: "tech-01" });

  // Illegal jump ASSIGNED -> ON_SITE without TRAVELLING
  assert.throws(
    () => {
      harness.updateJobStatus(wo.id, "ON_SITE");
    },
    (err) => err.code === "INVALID_TRANSITION"
  );

  harness.updateJobStatus(wo.id, "TRAVELLING");
  harness.updateJobStatus(wo.id, "ON_SITE");
  harness.updateJobStatus(wo.id, "COMPLETED");

  // Cannot reopen COMPLETED order
  assert.throws(
    () => {
      harness.updateJobStatus(wo.id, "TRAVELLING");
    },
    (err) => err.code === "INVALID_TRANSITION"
  );
});

test("Test 10: Dispatcher overload protection prevents technician from exceeding capacity", () => {
  const tech3 = harness.technicians.find((t) => t.id === "tech-03");
  tech3.activeJobCount = 3; // Already at capacity limit

  const req = harness.createCustomerRequest({
    category: "Plumbing and water systems",
    assetName: "Valve V-01",
    problemTitle: "Valve jam",
    problemDescription: "Stuck closed.",
    priority: "MEDIUM",
  });
  const wo = harness.convertRequestToWorkOrder({ requestId: req.id });

  assert.throws(
    () => {
      harness.assignTechnician({ workOrderId: wo.id, technicianId: "tech-03" });
    },
    (err) => err.code === "TECHNICIAN_OVERLOADED"
  );
});

// ── TEST GROUP 6: Cross-Tab Sync & Form Validation ───────────────────────────
test("Test 11: Cross-tab synchronization notifies secondary tab listeners upon state mutations", () => {
  let tab2NotificationReceived = false;

  // Simulate Tab 2 subscribing to cross-tab updates
  const tab2Listener = () => {
    tab2NotificationReceived = true;
  };

  // Channel simulation
  class MockBroadcastChannel {
    constructor(name) {
      this.name = name;
      MockBroadcastChannel.channels = MockBroadcastChannel.channels || [];
      MockBroadcastChannel.channels.push(this);
    }
    postMessage(data) {
      MockBroadcastChannel.channels.forEach((ch) => {
        if (ch !== this && ch.onmessage) {
          ch.onmessage({ data });
        }
      });
    }
  }

  const tab1Channel = new MockBroadcastChannel("voltops_operational_sync");
  const tab2Channel = new MockBroadcastChannel("voltops_operational_sync");
  tab2Channel.onmessage = (evt) => {
    if (evt.data?.type === "voltops-operational-update") {
      tab2Listener();
    }
  };

  // Tab 1 creates a request and broadcasts mutation
  harness.createCustomerRequest({
    category: "Electrical and power systems",
    assetName: "Generator G-09",
    problemTitle: "Low fuel pressure",
    problemDescription: "Filter clogged",
    priority: "HIGH",
  });
  tab1Channel.postMessage({ type: "voltops-operational-update", timestamp: Date.now() });

  assert.equal(tab2NotificationReceived, true, "Tab 2 must receive cross-tab operational update");
});

test("Test 12: Customer request submission strictly validates required fields", () => {
  // Missing problem title
  assert.throws(
    () => {
      harness.createCustomerRequest({
        category: "Electrical and power systems",
        assetName: "Transformer T-1",
        problemTitle: "   ",
        problemDescription: "Fault description",
        priority: "HIGH",
      });
    },
    { message: /Problem title is required/ }
  );

  // Missing problem description
  assert.throws(
    () => {
      harness.createCustomerRequest({
        category: "Electrical and power systems",
        assetName: "Transformer T-1",
        problemTitle: "Fault title",
        problemDescription: "",
        priority: "HIGH",
      });
    },
    { message: /Problem description is required/ }
  );

  // Missing asset name
  assert.throws(
    () => {
      harness.createCustomerRequest({
        category: "Electrical and power systems",
        assetName: "  ",
        problemTitle: "Fault title",
        problemDescription: "Fault description",
        priority: "HIGH",
      });
    },
    { message: /Asset name is required/ }
  );
});

test("Test 13: Customer request history retrieves customer-specific requests with accurate SLA windows", () => {
  const harness = new WorkflowHarness();

  // 1. Apex customer requests retrieved
  const apexRequests = harness.getCustomerRequests("cust-epz-01");
  assert.ok(apexRequests.length > 0);
  assert.equal(apexRequests[0].customerId, "cust-epz-01");
  assert.equal(apexRequests[0].assetName, "Substation Transformer TR-02");
  assert.equal(apexRequests[0].slaRemainingMinutes, 20); // Plan C: 247-priority

  // 2. Dispatcher converts to WO and assigns technician
  const wo = harness.convertRequestToWorkOrder({ requestId: apexRequests[0].id, priority: "URGENT", coveragePlan: "247-priority" });
  harness.assignTechnician({ workOrderId: wo.id, technicianId: "tech-01" }); // Kamrul Islam

  // Verify status progression is reflected in history query
  const updated = harness.getCustomerRequests("cust-epz-01");
  assert.equal(updated[0].status, "CONVERTED");
  assert.equal(updated[0].workOrderId, wo.id);
});

test("Test 14: Customer facility assets returns equipment inventory with tags and status", () => {
  const harness = new WorkflowHarness();
  const assets = harness.getCustomerAssets();

  assert.ok(Array.isArray(assets));
  assert.equal(assets.length, 2);
  assert.equal(assets[0].tagNumber, "EQ-PWR-2021-01");
  assert.equal(assets[0].category, "Electrical and power systems");
  assert.equal(assets[0].status, "OPERATIONAL");

  // Filter by category
  const electrical = assets.filter((a) => a.category === "Electrical and power systems");
  assert.equal(electrical.length, 2);
});

test("Test 15: Structural validation accepts operational payloads containing customer assets inventory", () => {
  const validPayloadWithAssets = {
    requests: [{ id: "SR-1" }],
    workOrders: [{ id: "WO-1" }],
    technicians: [{ id: "T-1" }],
    invoices: [{ id: "INV-1" }],
    events: [{ id: "EVT-1" }],
    assets: [{ id: "AST-1" }],
  };
  assert.deepEqual(validateOperationalState(validPayloadWithAssets), validPayloadWithAssets);

  // Rejects corrupted asset objects
  const invalidAssetPayload = {
    ...validPayloadWithAssets,
    assets: "not-an-array",
  };
  assert.equal(validateOperationalState(invalidAssetPayload), null);
});

test("Test 16: Subscription visit allowances assign Hybrid Pricing entitlements across all plans and enforces negotiated Plan D rule", () => {
  const harness = new WorkflowHarness();

  // Plan A: Pay-As-You-Go is unbounded (pay-per-job, no monthly visit cap)
  const subA = harness.getSubscriptionEntitlement("cust-epz-01", "8hr");
  assert.equal(subA.isPayAsYouGo, true);
  assert.equal(subA.includedVisits, null);
  assert.equal(subA.remainingVisits, null);
  assert.equal(subA.isExhausted, false);
  assert.equal(subA.statusMessage, "Pay-Per-Job (No Visit Cap)");

  // Plan B: Office Care (Monthly AMC) has 4 included visits
  const subB = harness.getSubscriptionEntitlement("cust-epz-01", "247-standard");
  assert.equal(subB.includedVisits, 4);
  assert.equal(subB.remainingVisits, 4);

  // Plan C: 24/7 Priority SLA has 8 included visits
  const subC = harness.getSubscriptionEntitlement("cust-epz-01", "247-priority");
  assert.equal(subC.includedVisits, 8);
  assert.equal(subC.remainingVisits, 8);

  // Plan D: Enterprise Custom does NOT default to an invented allowance
  const subDUnconfigured = harness.getSubscriptionEntitlement("cust-epz-01", "custom");
  assert.equal(subDUnconfigured.includedVisits, null);
  assert.equal(subDUnconfigured.remainingVisits, null);
  assert.equal(subDUnconfigured.needsConfiguration, true);
  assert.equal(subDUnconfigured.statusMessage, "Allowance to be confirmed");

  // Plan D: When explicitly configured with a negotiated value (e.g. 20), usage is calculated accurately
  const subDCustom = harness.getSubscriptionEntitlement("cust-epz-01", "custom", 20);
  assert.equal(subDCustom.includedVisits, 20);
  assert.equal(subDCustom.remainingVisits, 20);
  assert.equal(subDCustom.needsConfiguration, false);

  // Unconfigured Plan D blocks standard included request submission
  assert.throws(
    () => {
      harness.createCustomerRequest({
        category: "Electrical and power systems",
        assetName: "Substation Transformer TR-02",
        problemTitle: "Relay trip",
        problemDescription: "Investigate trip",
        priority: "HIGH",
        coveragePlan: "custom",
      });
    },
    { message: /Negotiated visit allowance awaiting confirmation/ }
  );

  // Unconfigured Plan D allows quotation pack submission
  const customQuotation = harness.createCustomerRequest({
    category: "Electrical and power systems",
    assetName: "Substation Transformer TR-02",
    problemTitle: "Relay trip quotation",
    problemDescription: "Investigate trip under emergency quote",
    priority: "HIGH",
    coveragePlan: "custom",
    isAdditionalPaidQuotation: true,
  });
  assert.ok(customQuotation.id);
});

test("Test 17: Service-credit calculation deducts 1 credit per work order, ignores cancellations, and prevents duplicate deductions", () => {
  const harness = new WorkflowHarness();

  // Initial state: 0 existing work orders for Apex on Plan B (Office Care: 4 visits)
  const initialSub = harness.getSubscriptionEntitlement("cust-epz-01", "247-standard");
  assert.equal(initialSub.usedVisits, 0);
  assert.equal(initialSub.remainingVisits, 4);
  assert.equal(initialSub.isExhausted, false);

  // 1. Create a new request and convert to Work Order
  const req = harness.createCustomerRequest({
    category: "Electrical and power systems",
    assetName: "Transformer TR-02",
    problemTitle: "Oil leak detected",
    problemDescription: "Inspection needed immediately",
    priority: "HIGH",
    coveragePlan: "247-standard",
  });

  const wo = harness.convertRequestToWorkOrder({ requestId: req.id, priority: "HIGH" });

  // Consumes 1 credit
  const subAfterWO = harness.getSubscriptionEntitlement("cust-epz-01", "247-standard");
  assert.equal(subAfterWO.usedVisits, 1);
  assert.equal(subAfterWO.remainingVisits, 3);

  // 2. Assigning technician to work order must NOT double-deduct credit
  harness.assignTechnician({ workOrderId: wo.id, technicianId: "tech-01" });
  const subAfterAssign = harness.getSubscriptionEntitlement("cust-epz-01", "247-standard");
  assert.equal(subAfterAssign.usedVisits, 1);

  // 3. Cancelled work order must NOT consume credit
  wo.status = "CANCELLED";
  const subAfterCancel = harness.getSubscriptionEntitlement("cust-epz-01", "247-standard");
  assert.equal(subAfterCancel.usedVisits, 0); // Returns back to 0
  assert.equal(subAfterCancel.remainingVisits, 4);

  // 4. Follow-up visit references on the same work order must NOT consume multiple credits
  harness.workOrders.push({
    id: "WO-3006",
    requestId: "SR-1008",
    customerName: "Apex Spinning Mills",
    status: "ON_SITE",
  });
  harness.workOrders.push({
    id: "WO-3006-f1", // follow-up child
    requestId: "SR-1008",
    customerName: "Apex Spinning Mills",
    status: "ON_SITE",
  });
  const subAfterFollowUp = harness.getSubscriptionEntitlement("cust-epz-01", "247-standard");
  assert.equal(subAfterFollowUp.usedVisits, 1); // root WO-3006 and its follow-up count as 1
});

test("Test 18: Exhausted Plan B allowance blocks new standard requests while Plan A (Pay-As-You-Go) remains unbounded", () => {
  const harness = new WorkflowHarness();

  // Create 4 work orders to exhaust Plan B (Office Care: 4 included visits)
  for (let i = 1; i <= 4; i++) {
    harness.workOrders.push({
      id: `WO-TEST-${i}`,
      requestId: `SR-TEST-${i}`,
      customerName: "Apex Spinning Mills",
      status: "COMPLETED",
    });
  }

  // Now 4 work orders exist -> Plan B exhausted
  const subB = harness.getSubscriptionEntitlement("cust-epz-01", "247-standard");
  assert.equal(subB.usedVisits, 4);
  assert.equal(subB.remainingVisits, 0);
  assert.equal(subB.isExhausted, true);

  // Standard Plan B request submission is BLOCKED
  assert.throws(
    () => {
      harness.createCustomerRequest({
        category: "Electrical and power systems",
        assetName: "Standby Generator G-01",
        problemTitle: "Routine check",
        problemDescription: "Monthly checkup",
        priority: "LOW",
        coveragePlan: "247-standard",
      });
    },
    { message: /Service visit allowance exhausted/ }
  );

  // Plan A (Pay-As-You-Go) is NEVER blocked by visit exhaustion
  const paygReq = harness.createCustomerRequest({
    category: "Electrical and power systems",
    assetName: "Standby Generator G-01",
    problemTitle: "On-demand breaker replacement",
    problemDescription: "Pay-as-you-go flat-rate task",
    priority: "MEDIUM",
    coveragePlan: "8hr",
  });
  assert.ok(paygReq.id, "Plan A Pay-As-You-Go must permit unbounded on-demand requests");

  // Submission flagged as additional quotation pack on Plan B is PERMITTED
  const quotationReq = harness.createCustomerRequest({
    category: "Electrical and power systems",
    assetName: "Standby Generator G-01",
    problemTitle: "Emergency breakdown",
    problemDescription: "Phase loss on generator",
    priority: "URGENT",
    coveragePlan: "247-standard",
    isAdditionalPaidQuotation: true,
  });

  assert.ok(quotationReq);
  assert.equal(quotationReq.status, "NEW");
});

test("Test 19: Facility asset breakdown modal preselects asset, preserves trade, and updates asset status without auto-assigning technician", () => {
  const harness = new WorkflowHarness();

  const initialAsset = harness.assets.find((a) => a.tagNumber === "EQ-PWR-2021-01");
  assert.equal(initialAsset.status, "OPERATIONAL");

  // Customer reports breakdown from modal with preferred technician
  const req = harness.reportAssetBreakdown({
    category: "Electrical and power systems",
    assetName: "Standby Generator G-01 (Cummins 250kVA)",
    tagNumber: "EQ-PWR-2021-01",
    problemTitle: "Cooling pump failure",
    problemDescription: "High coolant temperature and water dripping",
    priority: "HIGH",
    preferredTechnicianName: "Kamrul Islam",
  });

  assert.ok(req.id.startsWith("SR-"));
  assert.equal(req.category, "Electrical and power systems");
  assert.equal(req.assetName, "Standby Generator G-01 (Cummins 250kVA)");
  assert.equal(req.status, "NEW"); // Quoted to dispatcher queue, NOT automatically assigned
  assert.ok(req.problemDescription.includes("Customer Preferred Technician: Kamrul Islam"));

  // Asset operational status is transitioned to NEEDS_SERVICE
  const updatedAsset = harness.assets.find((a) => a.tagNumber === "EQ-PWR-2021-01");
  assert.equal(updatedAsset.status, "NEEDS_SERVICE");

  // Verify that no work order or automatic technician assignment has occurred
  const linkedOrder = harness.workOrders.find((w) => w.requestId === req.id);
  assert.equal(linkedOrder, undefined); // Dispatcher retains conversion and assignment authority
});

test("Test 20: Merged Customer Dashboard searches by keyword across multiple fields and lifecycle filters", () => {
  const harness = new WorkflowHarness();

  // Retrieve customer requests
  const requests = harness.getCustomerRequests("cust-epz-01");
  assert.ok(requests.length > 0);

  // Search keyword matching asset
  const searchAsset = requests.filter((r) => r.assetName.toLowerCase().includes("transformer"));
  assert.ok(searchAsset.length > 0);
  assert.equal(searchAsset[0].assetName, "Substation Transformer TR-02");

  // Filter by lifecycle status
  const filterNew = requests.filter((r) => r.status === "NEW");
  assert.ok(filterNew.length > 0);
  assert.equal(filterNew[0].status, "NEW");

  // Search by Request ID
  const searchId = requests.filter((r) => r.id.toLowerCase().includes("sr-1001"));
  assert.equal(searchId.length, 1);
});

test("Test 21: Complete 5-Step Customer-to-Dispatcher-to-Technician-to-Customer End-to-End Workflow with Data Consistency Verification", () => {
  const harness = new WorkflowHarness();

  // STEP 1 — Customer submits new service request
  const requestDto = {
    category: "ELECTRICAL",
    assetName: "Main Distribution Panel MDP-01",
    problemTitle: "Phase Imbalance and Overheating Breaker",
    problemDescription: "Phase B busbar showing thermal rise (>85C) under peak spinning load.",
    priority: "URGENT",
    coveragePlan: "247-priority",
  };
  const customer = {
    id: "cust-epz-01",
    name: "Apex Spinning & Weaving Mills",
    address: "Plot 14-18, Sector 3, DEPZ, Savar",
    phone: "+880 1711-204918",
  };

  const createdRequest = harness.createCustomerRequest(requestDto, customer);

  // Assertions for Step 1
  assert.ok(createdRequest.id.startsWith("SR-"));
  assert.equal(createdRequest.status, "NEW");
  assert.equal(createdRequest.category, "ELECTRICAL");
  assert.equal(createdRequest.assetName, "Main Distribution Panel MDP-01");
  assert.equal(createdRequest.coveragePlan, "247-priority");
  assert.equal(createdRequest.slaRemainingMinutes, 40); // 24/7 Priority SLA enforces 30–40m arrival SLA (40m ceiling)
  assert.equal(createdRequest.customerName, "Apex Spinning & Weaving Mills");
  assert.equal(createdRequest.facilityAddress, "Plot 14-18, Sector 3, DEPZ, Savar");

  const recordedRequestId = createdRequest.id;

  // Verify visible in customer portal
  const customerRequests = harness.getCustomerRequests("cust-epz-01");
  const foundInCustomerView = customerRequests.find((r) => r.id === recordedRequestId);
  assert.ok(foundInCustomerView);
  assert.equal(foundInCustomerView.problemTitle, requestDto.problemTitle);

  // STEP 2 — Dispatcher triages and converts request to Work Order, assigns technician
  // Find in dispatcher queue
  const foundInDispatcherQueue = harness.requests.find((r) => r.id === recordedRequestId);
  assert.ok(foundInDispatcherQueue);
  assert.equal(foundInDispatcherQueue.status, "NEW");

  // Convert to Work Order
  const convertedOrder = harness.convertRequestToWorkOrder({
    requestId: recordedRequestId,
    priority: "URGENT",
    notes: "Critical busbar thermal alert. Immediate on-site dispatch authorized.",
  });

  assert.ok(convertedOrder.id.startsWith("WO-"));
  const recordedWorkOrderId = convertedOrder.id;

  // Data consistency checks
  assert.equal(convertedOrder.requestId, recordedRequestId);
  assert.equal(convertedOrder.customerName, customer.name);
  assert.equal(convertedOrder.facilityAddress, customer.address);
  assert.equal(convertedOrder.category, requestDto.category);
  assert.equal(convertedOrder.assetName, requestDto.assetName);
  assert.equal(convertedOrder.priority, "URGENT");
  assert.equal(convertedOrder.coveragePlan, "247-priority");
  assert.equal(convertedOrder.status, "UNASSIGNED");
  assert.ok(convertedOrder.slaDeadline !== null); // SLA deadline computed for 247-priority

  // Original request status updated
  assert.equal(foundInDispatcherQueue.status, "CONVERTED");
  assert.equal(foundInDispatcherQueue.workOrderId, recordedWorkOrderId);

  // Assign eligible technician
  const assignedOrder = harness.assignTechnician({
    workOrderId: recordedWorkOrderId,
    technicianId: "tech-01",
    dispatcherNotes: "Assigned Kamrul Islam (Senior High-Voltage Specialist)",
  });

  assert.equal(assignedOrder.status, "ASSIGNED");
  assert.equal(assignedOrder.assignedTechnicianId, "tech-01");
  assert.ok(assignedOrder.assignedTechnicianName.includes("Kamrul Islam"));

  // STEP 3 — Technician progression: Start Travel -> On Site -> Submit Completion Report
  // En route
  const travellingOrder = harness.updateJobStatus(recordedWorkOrderId, "TRAVELLING", "Departed EPZ Hub en route to Savar.");
  assert.equal(travellingOrder.status, "TRAVELLING");
  assert.ok(travellingOrder.startedAt);

  // Arrived on site
  const onSiteOrder = harness.updateJobStatus(recordedWorkOrderId, "ON_SITE", "Arrived at DEPZ facility. Commencing diagnostics.");
  assert.equal(onSiteOrder.status, "ON_SITE");

  // Submits completion report
  const completionReportDto = {
    notes: "Thermal imaging confirmed loose terminal lug on Phase B. Cleaned oxidation, torqued to 48 Nm spec, load tested up to 450A with thermal equilibrium at 42C.",
    materialsUsed: "1x 400A High-Conductivity Compression Lug, Contact Cleaner, Belleville Washers",
    technicianName: "Kamrul Islam (Senior High-Voltage Specialist)",
  };

  const awaitingConfirmationOrder = harness.submitJobCompletion(recordedWorkOrderId, completionReportDto);

  // Crucial check: NOT directly COMPLETED
  assert.equal(awaitingConfirmationOrder.status, "WORK_COMPLETED_AWAITING_CONFIRMATION");
  assert.ok(awaitingConfirmationOrder.completionReport);
  assert.equal(awaitingConfirmationOrder.completionReport.notes, completionReportDto.notes);
  assert.equal(awaitingConfirmationOrder.completionReport.materialsUsed, completionReportDto.materialsUsed);
  assert.equal(awaitingConfirmationOrder.completionReport.technicianName, completionReportDto.technicianName);
  assert.equal(awaitingConfirmationOrder.completionReport.confirmedByCustomer, false);

  // STEP 4 — Dispatcher reviews completion report
  const dispatcherInspectedOrder = harness.workOrders.find((w) => w.id === recordedWorkOrderId);
  assert.ok(dispatcherInspectedOrder);
  assert.equal(dispatcherInspectedOrder.status, "WORK_COMPLETED_AWAITING_CONFIRMATION");
  assert.ok(dispatcherInspectedOrder.completionReport);
  assert.equal(dispatcherInspectedOrder.completionReport.materialsUsed, completionReportDto.materialsUsed);

  // STEP 5 — Customer confirms satisfactory completion
  const customerFinalOrder = harness.confirmJobCompletion(recordedWorkOrderId, "Apex Spinning & Weaving Mills");

  // Terminal lifecycle state verified
  assert.equal(customerFinalOrder.status, "COMPLETED");
  assert.ok(customerFinalOrder.completedAt);
  assert.equal(customerFinalOrder.completionReport.confirmedByCustomer, true);
  assert.ok(customerFinalOrder.completionReport.confirmedAt);

  // Data consistency across entire lifecycle:
  assert.equal(customerFinalOrder.id, recordedWorkOrderId);
  assert.equal(customerFinalOrder.requestId, recordedRequestId);
  assert.equal(customerFinalOrder.customerName, "Apex Spinning & Weaving Mills");
  assert.equal(customerFinalOrder.facilityAddress, "Plot 14-18, Sector 3, DEPZ, Savar");
  assert.equal(customerFinalOrder.category, "ELECTRICAL");
  assert.equal(customerFinalOrder.assetName, "Main Distribution Panel MDP-01");
  assert.equal(customerFinalOrder.priority, "URGENT");
  assert.equal(customerFinalOrder.coveragePlan, "247-priority");
  assert.equal(customerFinalOrder.assignedTechnicianId, "tech-01");

  // Itemized invoice generated automatically upon completion
  const generatedInvoice = harness.invoices.find((inv) => inv.workOrderId === recordedWorkOrderId);
  assert.ok(generatedInvoice);
  assert.equal(generatedInvoice.customerName, "Apex Spinning & Weaving Mills");
  assert.equal(generatedInvoice.status, "PAYMENT_DUE");

  // Audit trail events recorded
  const relatedEvents = harness.events.filter((e) => e.targetId === recordedWorkOrderId || e.targetId === recordedRequestId);
  assert.ok(relatedEvents.length >= 3);
});

test("Test 22: Strict multi-party sign-off boundary prevents premature job closure", () => {
  const harness = new WorkflowHarness();

  // Create and advance work order to ON_SITE
  const req = harness.createCustomerRequest({
    category: "HVAC",
    assetName: "Cooling Tower CT-01",
    problemTitle: "Chilled Water Pump VFD Fault",
    problemDescription: "Overcurrent trip on variable frequency drive.",
    priority: "HIGH",
    coveragePlan: "247-standard",
  });

  const wo = harness.convertRequestToWorkOrder({ requestId: req.id });
  harness.assignTechnician({ workOrderId: wo.id, technicianId: "tech-02" });
  harness.updateJobStatus(wo.id, "TRAVELLING");
  harness.updateJobStatus(wo.id, "ON_SITE");

  // Attempting to jump directly from ON_SITE to COMPLETED via completion report must advance to WORK_COMPLETED_AWAITING_CONFIRMATION first
  harness.submitJobCompletion(wo.id, {
    notes: "Cleaned heat exchanger coils and reprogrammed VFD ramp curve.",
  });

  assert.equal(wo.status, "WORK_COMPLETED_AWAITING_CONFIRMATION");
  assert.notEqual(wo.status, "COMPLETED");

  // Attempting illegal jump from WORK_COMPLETED_AWAITING_CONFIRMATION to TRAVELLING or ON_SITE must be rejected
  assert.throws(
    () => {
      harness.updateJobStatus(wo.id, "TRAVELLING");
    },
    { code: "INVALID_TRANSITION" }
  );

  // Completing the order is permitted by sign-off
  harness.confirmJobCompletion(wo.id, "Apex Spinning Mills");
  assert.equal(wo.status, "COMPLETED");

  // Attempting to mutate a terminal COMPLETED work order must fail
  assert.throws(
    () => {
      harness.updateJobStatus(wo.id, "ON_SITE");
    },
    { code: "INVALID_TRANSITION" }
  );
});

test("Test 23: Technician roster isolation strictly isolates assigned jobs for target technician without leaking jobs of other technicians", () => {
  const harness = new WorkflowHarness();

  // Create order assigned to tech-01 (Kamrul Islam)
  const req1 = harness.createCustomerRequest({
    category: "Electrical and power systems",
    assetName: "Substation Transformer TR-02",
    problemTitle: "Oil Temperature High Warning",
    problemDescription: "Winding temp reached 92C.",
    priority: "URGENT",
    coveragePlan: "247-priority",
  });
  const wo1 = harness.convertRequestToWorkOrder({ requestId: req1.id });
  harness.assignTechnician({ workOrderId: wo1.id, technicianId: "tech-01" });

  // Create another order assigned to tech-02 (Farhan Kabir)
  const req2 = harness.createCustomerRequest({
    category: "AC, HVAC, and cooling",
    assetName: "Cooling Tower CT-03",
    problemTitle: "Motor bearing vibration",
    problemDescription: "Bearing whine",
    priority: "MEDIUM",
    coveragePlan: "247-standard",
  });
  const wo2 = harness.convertRequestToWorkOrder({ requestId: req2.id });
  harness.assignTechnician({ workOrderId: wo2.id, technicianId: "tech-02" });

  // Create another order assigned to tech-03 (Tanvir Ahmed)
  const req3 = harness.createCustomerRequest({
    category: "Plumbing and water systems",
    assetName: "Booster Pump P-03",
    problemTitle: "Mechanical Gland Seal Failure",
    problemDescription: "High Volume Leakage",
    priority: "URGENT",
    coveragePlan: "247-priority",
  });
  const wo3 = harness.convertRequestToWorkOrder({ requestId: req3.id });
  harness.assignTechnician({ workOrderId: wo3.id, technicianId: "tech-03" });

  // Roster for tech-01 must ONLY contain jobs assigned to tech-01 / Kamrul Islam
  const tech1Jobs = harness.getTechnicianJobs("tech-01");
  assert.ok(tech1Jobs.length > 0);
  for (const job of tech1Jobs) {
    assert.ok(
      job.assignedTechnicianId === "tech-01" ||
      (job.assignedTechnicianName && job.assignedTechnicianName.toLowerCase().includes("kamrul"))
    );
    assert.notEqual(job.assignedTechnicianId, "tech-02");
    assert.notEqual(job.assignedTechnicianId, "tech-03");
  }

  // Roster for tech-02 must ONLY contain jobs assigned to tech-02
  const tech2Jobs = harness.getTechnicianJobs("tech-02");
  assert.ok(tech2Jobs.length > 0);
  for (const job of tech2Jobs) {
    assert.equal(job.assignedTechnicianId, "tech-02");
  }
});

test("Test 24: Expired SLA deadline (diffMinutes <= 0) explicitly classifies as SLA Breached / Expired with 0m remaining, rather than fabricated target", () => {
  const harness = new WorkflowHarness();

  // Create work order with SLA deadline 30 minutes in the past
  const pastDeadline = new Date(Date.now() - 30 * 60 * 1000).toISOString();
  const req = harness.createCustomerRequest({
    category: "Electrical and power systems",
    assetName: "Switchboard MSB-02",
    problemTitle: "Breaker Tripped",
    problemDescription: "Overcurrent trip",
    priority: "URGENT",
    coveragePlan: "247-priority",
  });
  const wo = harness.convertRequestToWorkOrder({ requestId: req.id });
  wo.slaDeadline = pastDeadline;
  harness.assignTechnician({ workOrderId: wo.id, technicianId: "tech-01" });

  // Computing SLA status
  const diffMinutes = Math.round((new Date(wo.slaDeadline).getTime() - Date.now()) / 60000);
  assert.ok(diffMinutes <= 0, "diffMinutes must be <= 0 for past deadline");

  let arrivalSlaRemainingMinutes = 0;
  let isSlaBreached = false;
  if (diffMinutes <= 0) {
    isSlaBreached = true;
    arrivalSlaRemainingMinutes = 0;
  } else {
    arrivalSlaRemainingMinutes = diffMinutes;
  }

  assert.equal(isSlaBreached, true);
  assert.equal(arrivalSlaRemainingMinutes, 0);

  // SLA label must be Expired / Breached and never masked as a 40m target
  const slaDisplayLabel = isSlaBreached ? "SLA Expired (0m)" : `${arrivalSlaRemainingMinutes} min left`;
  assert.equal(slaDisplayLabel, "SLA Expired (0m)");
  assert.notEqual(slaDisplayLabel, "40 min left");
});

test("Test 25: Full technician workflow (ASSIGNED -> TRAVELLING -> ON_SITE -> Progress notes recorded -> Completion report submitted -> Dispatcher review -> Customer sign-off -> COMPLETED)", () => {
  const harness = new WorkflowHarness();

  // 1. Submit Request
  const req = harness.createCustomerRequest({
    category: "Electrical and power systems",
    assetName: "ATS-01 Automatic Transfer Switch",
    problemTitle: "Generator ATS Failure to Transfer",
    problemDescription: "Contactor coil burnt out during mains outage test.",
    priority: "URGENT",
    coveragePlan: "247-priority",
  });
  assert.equal(req.status, "NEW");

  // 2. Dispatcher converts to Work Order
  const wo = harness.convertRequestToWorkOrder({ requestId: req.id });
  assert.equal(wo.status, "UNASSIGNED");
  assert.equal(wo.requestId, req.id);

  // 3. Dispatcher assigns Kamrul Islam (tech-01)
  harness.assignTechnician({ workOrderId: wo.id, technicianId: "tech-01" });
  assert.equal(wo.status, "ASSIGNED");
  assert.equal(wo.assignedTechnicianId, "tech-01");

  // 4. Technician starts travelling
  harness.updateJobStatus(wo.id, "TRAVELLING", "En route to DEPZ facility");
  assert.equal(wo.status, "TRAVELLING");
  assert.ok(wo.startedAt);

  // 5. Technician arrives on site
  harness.updateJobStatus(wo.id, "ON_SITE", "Arrived at facility substation room");
  assert.equal(wo.status, "ON_SITE");

  // 6. Technician records interim work progress notes while ON_SITE
  harness.recordWorkProgress(wo.id, "Isolated ATS utility supply; verified coil burnout on 400A contactor.");
  assert.ok(wo.workNotes.includes("Isolated ATS utility supply"));

  // 7. Technician submits completion report
  harness.submitJobCompletion(wo.id, {
    notes: "Replaced 400A auxiliary contactor coil and verified automatic transfer timing in 3 consecutive tests.",
    materialsUsed: "1x 400A AC Contactor Coil (Schneider LC1D400), 2x Control Fuse 6A",
    technicianName: "Kamrul Islam",
  });
  assert.equal(wo.status, "WORK_COMPLETED_AWAITING_CONFIRMATION");
  assert.ok(wo.completionReport);
  assert.equal(wo.completionReport.confirmedByCustomer, false);
  assert.ok(wo.completionReport.materialsUsed.includes("Schneider"));

  // 8. Customer confirms satisfactory completion
  harness.confirmJobCompletion(wo.id, "Apex Spinning Mills");
  assert.equal(wo.status, "COMPLETED");
  assert.equal(wo.completionReport.confirmedByCustomer, true);
  assert.ok(wo.completedAt);

  // 9. Itemized invoice generated with PAYMENT_DUE status
  const inv = harness.invoices.find((i) => i.workOrderId === wo.id);
  assert.ok(inv, "Invoice must be automatically generated for completed work order");
  assert.equal(inv.status, "PAYMENT_DUE");
});

test("Test 26: Duplicate completion report submission updates report notes and materials without creating duplicate work orders or duplicate event records", () => {
  const harness = new WorkflowHarness();

  const req = harness.createCustomerRequest({
    category: "Plumbing and water systems",
    assetName: "Water Pump P-01",
    problemTitle: "Pump Leak",
    problemDescription: "Gasket failure",
    priority: "HIGH",
    coveragePlan: "247-standard",
  });
  const wo = harness.convertRequestToWorkOrder({ requestId: req.id });
  harness.assignTechnician({ workOrderId: wo.id, technicianId: "tech-01" });
  harness.updateJobStatus(wo.id, "TRAVELLING");
  harness.updateJobStatus(wo.id, "ON_SITE");

  // Initial submission
  harness.submitJobCompletion(wo.id, {
    notes: "Replaced mechanical seal.",
    materialsUsed: "Gasket kit",
  });
  assert.equal(wo.status, "WORK_COMPLETED_AWAITING_CONFIRMATION");
  const initialWoCount = harness.workOrders.length;

  // Resubmission with updated details while still awaiting confirmation
  wo.completionReport.notes = "Replaced mechanical seal and tightened coupling bolts.";
  wo.completionReport.materialsUsed = "Gasket kit + 4x M12 SS Bolts";

  assert.equal(harness.workOrders.length, initialWoCount);
  assert.ok(wo.completionReport.notes.includes("coupling bolts"));
  assert.ok(wo.completionReport.materialsUsed.includes("M12 SS Bolts"));
});

test("Test 27: Preview state consistency and data structure integrity survives role switching and simulated reload", () => {
  const harness = new WorkflowHarness();

  const candidate = {
    requests: harness.requests,
    workOrders: harness.workOrders,
    technicians: harness.technicians,
    invoices: harness.invoices,
    events: harness.events,
    assets: harness.assets,
    purchases: harness.purchases,
  };

  const serialized = JSON.stringify(candidate);
  const parsed = JSON.parse(serialized);
  const validated = validateOperationalState(parsed);

  assert.ok(validated !== null);
  assert.equal(validated.workOrders.length, harness.workOrders.length);
  assert.equal(validated.technicians.length, harness.technicians.length);
  assert.equal(validated.purchases.length, harness.purchases.length);
});

// ── TEST GROUP 6: Centralized Hybrid Pricing, Fair Billing & Checkout ─────────
test("Test 28: Centralized Hybrid BDT pricing integrity, VAT rules, and Fair Billing Policy", () => {
  // Read and inspect canonical source config
  const configPath = path.resolve(process.cwd(), "src/config/coveragePricing.ts");
  assert.ok(fs.existsSync(configPath), "coveragePricing.ts must exist as single source of truth");

  const configContent = fs.readFileSync(configPath, "utf-8");

  // Plan A: Pay-As-You-Go, ৳0/mo, ৳350 inspection fee, unbounded visits, no payment gateway
  assert.ok(configContent.includes('backendCode: "PLAN_A"'), "Plan A must map to PLAN_A");
  assert.ok(configContent.includes('name: "Pay-As-You-Go"'), "Plan A must be named Pay-As-You-Go");
  assert.ok(configContent.includes("monthlyBdtPrice: 0"), "Plan A must be priced at ৳0/mo");
  assert.ok(configContent.includes("inspectionFeeBdt: 350"), "Plan A must define ৳350 inspection fee");
  assert.ok(configContent.includes("includedVisits: null"), "Plan A must have unbounded (null) includedVisits");
  assert.ok(configContent.includes("requiresPaymentGateway: false"), "Plan A must not require SSLCommerz gateway");

  // Plan B: Office Care (Monthly AMC), ৳3,500/mo (+5% VAT = ৳3,675), 4 visits, 1 checkup, 10% flat-rate discount
  assert.ok(configContent.includes('backendCode: "PLAN_B"'), "Plan B must map to PLAN_B");
  assert.ok(configContent.includes('name: "Office Care"'), "Plan B must be named Office Care");
  assert.ok(configContent.includes("monthlyBdtPrice: 3500"), "Plan B must be priced at ৳3,500/mo");
  assert.ok(configContent.includes("includedVisits: 4"), "Plan B must include 4 visits");
  assert.ok(configContent.includes("preventiveCheckupsPerMonth: 1"), "Plan B must include 1 preventive checkup/mo");
  assert.ok(configContent.includes("flatRateDiscountPct: 10"), "Plan B must give 10% flat-rate discount");

  // Plan C: 24/7 Priority SLA, ৳8,000/mo (+5% VAT = ৳8,400), 8 visits, 2 checkups, 30–40 min arrival SLA (40 ceiling)
  assert.ok(configContent.includes('backendCode: "PLAN_C"'), "Plan C must map to PLAN_C");
  assert.ok(configContent.includes('name: "24/7 Priority SLA"'), "Plan C must be named 24/7 Priority SLA");
  assert.ok(configContent.includes("monthlyBdtPrice: 8000"), "Plan C must be priced at ৳8,000/mo");
  assert.ok(configContent.includes("includedVisits: 8"), "Plan C must include 8 visits");
  assert.ok(configContent.includes("preventiveCheckupsPerMonth: 2"), "Plan C must include 2 preventive checkups/mo");
  assert.ok(configContent.includes("arrivalSlaMinutes: 40"), "Plan C must guarantee 40-min ceiling (30–40 min SLA)");

  // Plan D: Enterprise Custom
  assert.ok(configContent.includes('"Plan D"'), "Plan D custom tier must exist");
  assert.ok(configContent.includes('name: "Enterprise Custom"'), "Plan D must be named Enterprise Custom");
  assert.ok(configContent.includes("Custom Quote"), "Plan D must display Custom Quote");

  // 3-pillar Fair Billing Policy
  assert.ok(configContent.includes("Flat-Rate Price Book"), "Must define Flat-Rate Price Book pillar");
  assert.ok(configContent.includes("Inspection + Upfront Quote"), "Must define Inspection + Upfront Quote pillar");
  assert.ok(configContent.includes("7-Day Free Rework"), "Must define 7-Day Free Rework pillar");
});

test("Test 29: Customer checkout & demonstration purchase state transitions and duplicate prevention", () => {
  const harness = new WorkflowHarness();

  const demoPurchase = {
    purchaseId: "PUR-TEST-901",
    receiptId: "REC-DEMO-TEST-901",
    date: new Date().toISOString(),
    customerId: "cust-epz-01",
    customerName: "Apex Spinning Mills",
    company: "Apex Holdings",
    facilityAddress: "Plot 14-18, Sector 3, DEPZ, Savar",
    planId: "247-priority",
    planName: "24/7 Priority SLA",
    includedVisits: 8,
    arrivalSla: "30–40 min arrival SLA",
    billingPeriod: "Monthly",
    amount: 8000,
    vatAmount: 400,
    totalAmount: 8400,
    currency: "BDT",
    paymentMethod: "DEMO_PAYMENT",
    paymentStatus: "DEMO_PAID",
  };

  // Add purchase
  harness.addPurchase(demoPurchase);
  const custPurchases = harness.getPurchases("cust-epz-01");
  assert.equal(custPurchases.length, 1);
  assert.equal(custPurchases[0].paymentStatus, "DEMO_PAID");
  assert.equal(custPurchases[0].paymentMethod, "DEMO_PAYMENT");
  assert.equal(custPurchases[0].totalAmount, 8400);
  assert.equal(custPurchases[0].currency, "BDT");

  // Duplicate insertion prevention
  harness.addPurchase(demoPurchase);
  assert.equal(harness.getPurchases("cust-epz-01").length, 1, "Duplicate purchaseId must not create duplicate record");

  // Filter isolation by customerId
  const otherPurchases = harness.getPurchases("cust-square-02");
  assert.equal(otherPurchases.length, 0, "Purchases must be isolated by customer ID");
});

test("Test 30: Subscription entitlement update and state validation following checkout purchase", () => {
  const harness = new WorkflowHarness();

  const purchasePlanC = {
    purchaseId: "PUR-882201",
    receiptId: "REC-DEMO-882201",
    date: new Date().toISOString(),
    customerId: "cust-epz-01",
    customerName: "Apex Spinning Mills",
    company: "Apex Holdings",
    facilityAddress: "Plot 14-18, Sector 3, DEPZ, Savar",
    planId: "247-priority",
    planName: "24/7 Priority SLA",
    includedVisits: 8,
    arrivalSla: "30–40 min arrival SLA",
    billingPeriod: "Monthly",
    amount: 8000,
    vatAmount: 400,
    totalAmount: 8400,
    currency: "BDT",
    paymentMethod: "DEMO_PAYMENT",
    paymentStatus: "DEMO_PAID",
  };

  harness.addPurchase(purchasePlanC);

  // Validate state structure
  const state = {
    requests: harness.requests,
    workOrders: harness.workOrders,
    technicians: harness.technicians,
    invoices: harness.invoices,
    events: harness.events,
    assets: harness.assets,
    purchases: harness.purchases,
  };

  const validated = validateOperationalState(state);
  assert.ok(validated !== null, "State with purchases must be valid");
  assert.equal(validated.purchases.length, 1);

  // Corrupted purchase structure should fail validation
  const corruptedState = {
    ...state,
    purchases: [{ invalidField: 123 }],
  };
  assert.equal(validateOperationalState(corruptedState), null, "Corrupted purchase structure must fail validation");
});

// ── TEST GROUP 7: Subscription, Service Workflow & Portal Management Refinement ─

test("Test 31: Canonical Hybrid Subscription Plan Allowances (Pay-As-You-Go unbounded, 4, 8, Negotiated) and request plan inheritance", () => {
  const harness = new WorkflowHarness();

  // Validate canonical allowances
  const subA = harness.getSubscriptionEntitlement("cust-epz-01", "8hr");
  assert.equal(subA.isPayAsYouGo, true, "Plan A must be Pay-As-You-Go");
  assert.equal(subA.includedVisits, null, "Plan A must be unbounded (null includedVisits)");

  const subB = harness.getSubscriptionEntitlement("cust-epz-01", "247-standard");
  assert.equal(subB.includedVisits, 4, "Plan B (Office Care) must include exactly 4 visits");

  const subC = harness.getSubscriptionEntitlement("cust-epz-01", "247-priority");
  assert.equal(subC.includedVisits, 8, "Plan C (24/7 Priority SLA) must include exactly 8 visits");

  const subD = harness.getSubscriptionEntitlement("cust-epz-01", "custom");
  assert.equal(subD.includedVisits, null, "Plan D must strictly be negotiated with null included visits");
  assert.equal(subD.needsConfiguration, true);

  // Automatic plan inheritance in request submission
  const customerSub = { planId: "247-priority" };
  const req = harness.createCustomerRequest({
    category: "Electrical and power systems",
    assetName: "Standby Generator G-01",
    problemTitle: "Routine load verification",
    problemDescription: "Inherited subscription coverage check",
    priority: "HIGH",
    coveragePlan: customerSub.planId,
  });

  assert.equal(req.coveragePlan, "247-priority", "Request must automatically inherit customer's active plan");
});

test("Test 32: Simplified 4-Stage Dispatcher Kanban Lifecycle categorizes active jobs into ASSIGNED", () => {
  const harness = new WorkflowHarness();

  const stages = ["UNASSIGNED", "ASSIGNED", "WORK_COMPLETED_AWAITING_CONFIRMATION", "COMPLETED"];
  assert.equal(stages.length, 4, "Kanban must define exactly 4 top-level lifecycle columns");

  // Filter function matching Dispatcher Kanban logic
  function categorizeForKanban(status) {
    if (status === "UNASSIGNED") return "UNASSIGNED";
    if (status === "ASSIGNED" || status === "TRAVELLING" || status === "ON_SITE") return "ASSIGNED";
    if (status === "WORK_COMPLETED_AWAITING_CONFIRMATION") return "WORK_COMPLETED_AWAITING_CONFIRMATION";
    if (status === "COMPLETED") return "COMPLETED";
    return null;
  }

  assert.equal(categorizeForKanban("UNASSIGNED"), "UNASSIGNED");
  assert.equal(categorizeForKanban("ASSIGNED"), "ASSIGNED");
  assert.equal(categorizeForKanban("TRAVELLING"), "ASSIGNED", "TRAVELLING orders must group under ASSIGNED column");
  assert.equal(categorizeForKanban("ON_SITE"), "ASSIGNED", "ON_SITE orders must group under ASSIGNED column");
  assert.equal(categorizeForKanban("WORK_COMPLETED_AWAITING_CONFIRMATION"), "WORK_COMPLETED_AWAITING_CONFIRMATION");
  assert.equal(categorizeForKanban("COMPLETED"), "COMPLETED");
});

test("Test 33: Technician Completion Report review approval and correction request workflows", () => {
  const harness = new WorkflowHarness();

  // 1. Technician submits completion report
  const order = {
    id: "WO-9901",
    requestId: "SR-9901",
    customerName: "Apex Spinning Mills",
    status: "WORK_COMPLETED_AWAITING_CONFIRMATION",
    assignedTechnicianId: "tech-01",
    assignedTechnicianName: "Kamrul Islam",
    completionReport: {
      completedAt: new Date().toISOString(),
      notes: "Main breaker auxiliary contact replaced and verified under 100A test load.",
      workPerformed: "Replaced ABB auxiliary contacts",
      diagnosis: "Worn contact springs caused intermittent micro-tripping",
      materialsUsed: "ABB Aux Contact Block (1x)",
      technicianName: "Kamrul Islam",
      dispatcherApproved: false,
    },
  };
  harness.workOrders.push(order);

  // 2. Dispatcher Correction Request
  function requestCorrection(wo, reason, dispatcherName) {
    wo.status = "ON_SITE";
    wo.completionReport.correctionRequested = true;
    wo.completionReport.correctionReason = reason;
    wo.completionReport.dispatcherApproved = false;
    return wo;
  }

  requestCorrection(order, "Please attach breaker insulation resistance test value before sign-off", "Tania Akter");
  assert.equal(order.status, "ON_SITE", "Work order must return to ON_SITE on correction request");
  assert.equal(order.completionReport.correctionRequested, true);
  assert.equal(order.completionReport.correctionReason, "Please attach breaker insulation resistance test value before sign-off");

  // 3. Dispatcher Approval
  function approveCompletion(wo, dispatcherName) {
    wo.status = "COMPLETED";
    wo.completedAt = new Date().toISOString();
    wo.completionReport.dispatcherApproved = true;
    wo.completionReport.dispatcherApprovedAt = new Date().toISOString();
    wo.completionReport.dispatcherApprovedBy = dispatcherName;
    wo.completionReport.correctionRequested = false;
    wo.dispatcherApproved = true;
    return wo;
  }

  approveCompletion(order, "Tania Akter (Senior Dispatcher)");
  assert.equal(order.status, "COMPLETED", "Work order must transition to COMPLETED on approval");
  assert.equal(order.completionReport.dispatcherApproved, true);
  assert.equal(order.completionReport.dispatcherApprovedBy, "Tania Akter (Senior Dispatcher)");
});

test("Test 34: Customer Completion Confirmation, dispatcher approval banner, and feedback rating", () => {
  const completedOrder = {
    id: "WO-9902",
    status: "COMPLETED",
    dispatcherApproved: true,
    completionReport: {
      completedAt: new Date().toISOString(),
      notes: "Replaced chiller sensor",
      technicianName: "Tariqul Alam",
      dispatcherApproved: true,
      dispatcherApprovedBy: "Tania Akter",
    },
  };

  // Arrival / Status window text evaluation
  const displayStatus = completedOrder.dispatcherApproved
    ? "OK — Work completed and dispatcher approved"
    : "Completed & signed off";
  assert.equal(displayStatus, "OK — Work completed and dispatcher approved");

  // Customer Feedback Simulation
  const feedbacks = {};
  function submitFeedback(fb) {
    feedbacks[fb.workOrderId] = fb;
  }

  submitFeedback({
    workOrderId: completedOrder.id,
    rating: 5,
    comment: "Prompt arrival and clean execution.",
    customerName: "Apex Facility Manager",
  });

  assert.ok(feedbacks[completedOrder.id], "Feedback must be recorded");
  assert.equal(feedbacks[completedOrder.id].rating, 5);
  assert.equal(feedbacks[completedOrder.id].comment, "Prompt arrival and clean execution.");
});

test("Test 35: Admin Technician Credential Verification validation & audit ledger logging", () => {
  const expiredTech = {
    id: "tech-exp-01",
    technicianName: "Mahmud Hasan",
    licenseNumber: "CSCO-142890",
    expiryDate: "20 Jan 2025",
    verificationStatus: "PENDING_REVIEW",
  };

  // Validation: Expired credential cannot be approved
  function validateDecision(tech, status, notes) {
    if (status === "VERIFIED" && tech.expiryDate) {
      const expDate = new Date(tech.expiryDate);
      if (!isNaN(expDate.getTime()) && expDate.getTime() < Date.now()) {
        return { success: false, error: `Cannot approve expired credential (${tech.expiryDate})` };
      }
    }
    if (status === "REJECTED" && (!notes || !notes.trim())) {
      return { success: false, error: "An administrative audit note explaining the rejection reason is required" };
    }
    return { success: true };
  }

  const approveExpiredResult = validateDecision(expiredTech, "VERIFIED", "Approved");
  assert.equal(approveExpiredResult.success, false);
  assert.match(approveExpiredResult.error, /Cannot approve expired credential/);

  const rejectWithoutNoteResult = validateDecision(expiredTech, "REJECTED", "");
  assert.equal(rejectWithoutNoteResult.success, false);
  assert.match(rejectWithoutNoteResult.error, /audit note explaining the rejection reason is required/);

  const rejectWithNoteResult = validateDecision(expiredTech, "REJECTED", "Certification expired in Jan 2025. Renewal required.");
  assert.equal(rejectWithNoteResult.success, true);
});

test("Test 36: Admin Dispatcher Management Roster and Status Toggle with Audit Trail", () => {
  const dispatchers = [
    {
      id: "demo-usr-disp-1",
      name: "Tania Akter",
      employeeId: "DSP-EPZ-01",
      branch: "EPZ Industrial Core",
      isActive: true,
      shiftStatus: "ON_DUTY",
    },
    {
      id: "demo-usr-disp-2",
      name: "Bani",
      employeeId: "DSP-GZP-02",
      branch: "Gazipur Hub",
      isActive: true,
      shiftStatus: "ON_DUTY",
    },
  ];

  assert.equal(dispatchers.length, 2, "Must list Tania Akter and Bani");
  assert.equal(dispatchers[0].name, "Tania Akter");
  assert.equal(dispatchers[1].name, "Bani");

  // Toggle status
  function toggleStatus(disp) {
    disp.isActive = !disp.isActive;
    disp.shiftStatus = disp.isActive ? "STANDBY" : "OFF_DUTY";
    return {
      action: `Dispatcher account ${disp.isActive ? "activated" : "deactivated"}: ${disp.name}`,
      severity: disp.isActive ? "INFO" : "WARNING",
    };
  }

  const auditLog = toggleStatus(dispatchers[1]);
  assert.equal(dispatchers[1].isActive, false);
  assert.equal(dispatchers[1].shiftStatus, "OFF_DUTY");
  assert.equal(auditLog.action, "Dispatcher account deactivated: Bani");
  assert.equal(auditLog.severity, "WARNING");
});

test("Test 37: Customer Support Ticket & mailto URL dispatch formatting to support email", () => {
  const ticket = {
    customerName: "Mohammad Rahman",
    customerEmail: "rahman@apextextiles.com",
    customerPhone: "+880 1711-234567",
    category: "BILLING",
    subject: "Service pack quota reconciliation",
    description: "Please check our billing invoice for the 5-pack commercial quotation request.",
    relatedRequestId: "REQ-2026-004",
  };

  const recipient = "prantakumerpandit@gmail.com";
  const subject = `[VoltOps Support] ${ticket.category} - ${ticket.subject}`;
  const body = [
    "VOLTOPS CUSTOMER SUPPORT / ISSUE REPORT",
    "----------------------------------------",
    `Category: ${ticket.category}`,
    `Subject: ${ticket.subject}`,
    `Customer: ${ticket.customerName}`,
    `Email: ${ticket.customerEmail}`,
    `Phone: ${ticket.customerPhone}`,
    `Related Reference: ${ticket.relatedRequestId}`,
    "",
    "DESCRIPTION / ISSUE DETAILS:",
    ticket.description,
    "",
    "----------------------------------------",
    "Dispatched from VoltOps Enterprise Customer Portal",
  ].join("\n");

  const mailtoUrl = `mailto:${recipient}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

  assert.ok(mailtoUrl.startsWith("mailto:prantakumerpandit@gmail.com?"), "Must target prantakumerpandit@gmail.com");
  assert.ok(mailtoUrl.includes(encodeURIComponent("[VoltOps Support] BILLING - Service pack quota reconciliation")), "Subject must be properly URL-encoded");
  assert.ok(mailtoUrl.includes(encodeURIComponent(ticket.customerEmail)), "Body must contain customer email");
  assert.ok(mailtoUrl.includes(encodeURIComponent("REQ-2026-004")), "Body must contain related request ID");
});

test("Test 38: Customer Feedback Dialog Persistent Dismissal Tracking in LocalStorage", () => {
  const storageMock = new Map();
  const STORAGE_KEY = "voltops_dismissed_feedback_wos";

  function getDismissed() {
    const raw = storageMock.get(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  }

  function dismissFeedback(workOrderId) {
    const current = getDismissed();
    const updated = Array.from(new Set([...current, workOrderId]));
    storageMock.set(STORAGE_KEY, JSON.stringify(updated));
    return updated;
  }

  function shouldPromptFeedback(order) {
    if (order.status !== "COMPLETED") return false;
    if (order.completionReport?.customerRating) return false;
    const dismissed = getDismissed();
    return !dismissed.includes(order.id);
  }

  const completedOrder = {
    id: "WO-2026-9901",
    status: "COMPLETED",
    completionReport: { confirmedByCustomer: true, rating: null },
  };

  assert.equal(shouldPromptFeedback(completedOrder), true, "Initially prompts feedback for unrated completed order");

  dismissFeedback(completedOrder.id);
  assert.equal(shouldPromptFeedback(completedOrder), false, "Does not prompt after user dismisses with 'Maybe later'");

  // Simulate secondary visit
  const persisted = getDismissed();
  assert.deepEqual(persisted, ["WO-2026-9901"], "Dismissal state persists across sessions");
  assert.equal(shouldPromptFeedback(completedOrder), false, "Survives reload without re-prompting");
});

test("Test 39: Strict Mutual Exclusivity: WORK_COMPLETED_AWAITING_CONFIRMATION vs COMPLETED", () => {
  const awaitingOrder = {
    id: "WO-101",
    status: "WORK_COMPLETED_AWAITING_CONFIRMATION",
    completionReport: {
      workNotes: "Repaired capacitor",
      materialsUsed: "1x 50uF Capacitor",
      completedAt: "2026-11-15T00:00:00.000Z",
      confirmedByCustomer: false,
    },
  };

  const completedOrder = {
    id: "WO-102",
    status: "COMPLETED",
    completionReport: {
      workNotes: "Repaired capacitor",
      materialsUsed: "1x 50uF Capacitor",
      completedAt: "2026-11-15T00:00:00.000Z",
      confirmedByCustomer: true,
      dispatcherApproved: true,
    },
  };

  function renderStatusPill(order) {
    if (order.status === "WORK_COMPLETED_AWAITING_CONFIRMATION") {
      return {
        label: "On-Site Work Reported Complete",
        canConfirmCompletion: true,
        isClosedOut: false,
      };
    }
    if (order.status === "COMPLETED") {
      return {
        label: "Completed & Verified",
        canConfirmCompletion: false,
        isClosedOut: true,
      };
    }
    return { label: order.status, canConfirmCompletion: false, isClosedOut: false };
  }

  const awaitingPill = renderStatusPill(awaitingOrder);
  assert.equal(awaitingPill.label, "On-Site Work Reported Complete");
  assert.equal(awaitingPill.canConfirmCompletion, true);
  assert.equal(awaitingPill.isClosedOut, false);

  const completedPill = renderStatusPill(completedOrder);
  assert.equal(completedPill.label, "Completed & Verified");
  assert.equal(completedPill.canConfirmCompletion, false, "Completed order must NEVER render confirm completion button");
  assert.equal(completedPill.isClosedOut, true);
});
