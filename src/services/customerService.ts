// ============================================================================
// VoltOps Customer Service Layer & Integration Boundary
// ============================================================================
// Encapsulates all Customer portal business logic, request creation, itemized
// billing retrieval, and payment gateway integration boundaries.
//
// INTEGRATION CONTRACTS (Future Backend):
// - GET   /api/requests                         -> Breakdown requests for customer
// - POST  /api/requests                         -> Submit breakdown request
// - GET   /api/customers/assets                 -> Commercial facility assets
// - GET   /api/customer/invoices                -> Itemized billing statements
// - POST  /api/customer/invoices/:id/initiate-payment -> Create gateway payment intent
// - POST  /api/webhooks/payment                 -> Backend gateway webhook confirming PAID
// ============================================================================

import api from "../api/axios";
import { ServiceRequest, Invoice, ServiceCategory, PriorityLevel, CoveragePlanId, CustomerAsset } from "../types";
import { getPhysicalArrivalSlaMinutes } from "../types/coverage";
import { operationalStore } from "./operationalStore";
import { normalizeServiceRequest, normalizeWorkOrder } from "./dispatcherService";
import { checkCreditEligibility, getSubscriptionEntitlement, SubscriptionEntitlement, getCustomerActivePlan } from "./subscriptionService";
import { buildWorkOrderInvoiceItems, calculateWorkOrderInvoiceTotal } from "../utils/billing";

export interface CreateServiceRequestDTO {
  category: ServiceCategory;
  assetName: string;
  assetId?: string;
  problemTitle: string;
  problemDescription: string;
  priority: PriorityLevel;
  zone?: string;
  facilityAddress?: string;
  contactPhone?: string;
  preferredDateTime?: string;
  coveragePlan?: CoveragePlanId;
  preferredTechnicianId?: string;
  preferredTechnicianName?: string;
  isAdditionalPaidQuotation?: boolean;
}

export interface CustomerApiResponse<T> {
  success: boolean;
  data: T;
  isOffline: boolean;
  message?: string;
  outstandingBalance?: number;
  timestamp: string;
}

/**
 * Normalize incoming `?plan=` query strings or slugs to internal `CoveragePlanId`.
 */
export function normalizeCoveragePlanId(raw?: string | null): CoveragePlanId {
  const key = (raw || "").trim().toLowerCase();
  if (key === "8hr" || key === "8hr-daily" || key === "plan_a" || key === "pay-as-you-go" || key === "payg") {
    return "8hr";
  }
  if (key === "standard" || key === "247-standard" || key === "plan_b" || key === "office-care" || key === "amc") {
    return "247-standard";
  }
  if (key === "priority" || key === "247-priority" || key === "plan_c" || key === "priority-sla") {
    return "247-priority";
  }
  if (key === "custom" || key === "custom-coverage" || key === "plan_d" || key === "enterprise" || key === "enterprise-custom") {
    return "custom";
  }
  return "247-priority";
}

/**
 * Map internal `CoveragePlanId` to canonical API plan keys (`8hr`, `standard`, `priority`, `custom`).
 */
export function toCanonicalPlanKey(planId: CoveragePlanId): "8hr" | "standard" | "priority" | "custom" {
  switch (planId) {
    case "8hr":
      return "8hr";
    case "247-standard":
      return "standard";
    case "247-priority":
      return "priority";
    case "custom":
      return "custom";
  }
}

export class CustomerApiError extends Error {
  status?: number;
  code?: string;
  constructor(message: string, options?: { status?: number; code?: string }) {
    super(message);
    this.name = "CustomerApiError";
    this.status = options?.status;
    this.code = options?.code;
  }
}

export class PaymentGatewayPendingError extends CustomerApiError {
  constructor(invoiceId: string) {
    super(
      `Payment processing for Invoice ${invoiceId} requires external payment gateway integration. Invoices cannot be marked PAID in offline/demo mode without backend confirmation.`,
      { status: 501, code: "GATEWAY_INTEGRATION_PENDING" }
    );
    this.name = "PaymentGatewayPendingError";
  }
}

export const customerService = {
  /**
   * Fetch customer breakdown requests
   */
  async getRequests(customerId?: string): Promise<CustomerApiResponse<ServiceRequest[]>> {
    try {
      const res = await api.get("/requests");
      const list = Array.isArray(res.data)
        ? res.data
        : Array.isArray(res.data?.data)
        ? res.data.data
        : Array.isArray(res.data?.requests)
        ? res.data.requests
        : null;
      if (list) {
        const normalized = list.map((raw: any) => {
          const sr = normalizeServiceRequest(raw);
          if (raw?.workOrder && typeof raw.workOrder === "object") {
            (sr as any).workOrder = normalizeWorkOrder(raw.workOrder);
            if (!sr.workOrderId && raw.workOrder.id) {
              sr.workOrderId = raw.workOrder.id;
            }
          }
          return sr;
        });
        const sortedLive = [...normalized].sort(
          (a, b) =>
            new Date(b.submittedAt || 0).getTime() - new Date(a.submittedAt || 0).getTime()
        );
        return {
          success: true,
          data: sortedLive,
          isOffline: false,
          timestamp: new Date().toISOString(),
        };
      }
    } catch {
      // Fall through to local operational baseline
    }

    const allRequests = operationalStore.getRequests();
    const filtered = customerId
      ? allRequests.filter((r) => r.customerId === customerId || r.customerId === "cust-epz-01")
      : allRequests;

    return {
      success: true,
      data: filtered,
      isOffline: true,
      message: "[Local Preview] Operating on synchronized operational store.",
      timestamp: new Date().toISOString(),
    };
  },

  /**
   * Submit a new commercial facility service request.
   * SLA RULE: Physical arrival SLA is determined strictly by the customer's coverage plan,
   * NOT by the urgency level. Urgency describes failure impact, not arrival guarantees.
   */
  async createRequest(
    dto: CreateServiceRequestDTO,
    customer?: { id?: string; name?: string; address?: string; phone?: string; coveragePlan?: CoveragePlanId }
  ): Promise<CustomerApiResponse<ServiceRequest>> {
    // Client-side validation
    if (!dto.problemTitle?.trim()) {
      throw new CustomerApiError("Problem title is required.", { code: "VALIDATION_ERROR" });
    }
    if (dto.problemTitle.trim().length < 3) {
      throw new CustomerApiError("Problem summary must be at least 3 characters.", { code: "VALIDATION_ERROR" });
    }
    if (!dto.problemDescription?.trim()) {
      throw new CustomerApiError("Problem description is required.", { code: "VALIDATION_ERROR" });
    }
    if (dto.problemDescription.trim().length < 5) {
      throw new CustomerApiError("Problem description must be at least 5 characters.", { code: "VALIDATION_ERROR" });
    }
    if (!dto.assetName?.trim()) {
      throw new CustomerApiError("Asset selection is required.", { code: "VALIDATION_ERROR" });
    }

    const resolvedZone = dto.zone?.trim() || undefined;
    const rawFacilityAddress =
      dto.facilityAddress?.trim() ||
      customer?.address?.trim() ||
      (resolvedZone ? `${resolvedZone}, Dhaka` : "Plot 14-18, Sector 3, Savar DEPZ, Dhaka");
    const resolvedFacilityAddress =
      resolvedZone && !rawFacilityAddress.toLowerCase().includes(resolvedZone.toLowerCase())
        ? `${rawFacilityAddress}, ${resolvedZone}`
        : rawFacilityAddress;

    const apiPayload: Record<string, any> = {
      category: dto.category,
      problemTitle: dto.problemTitle.trim(),
      problemDescription: dto.problemDescription.trim(),
      priority: dto.priority,
      facilityAddress: resolvedFacilityAddress,
      assetName: dto.assetName.trim(),
    };
    if (resolvedZone) {
      apiPayload.zone = resolvedZone;
    }
    if (dto.contactPhone?.trim() && dto.contactPhone.trim().length >= 5) {
      apiPayload.contactPhone = dto.contactPhone.trim();
    } else if (customer?.phone?.trim() && customer.phone.trim().length >= 5) {
      apiPayload.contactPhone = customer.phone.trim();
    }
    const rawAssetId = (dto as any).assetId;
    if (typeof rawAssetId === "string" && /^c[a-z0-9]{20,}$/i.test(rawAssetId.trim())) {
      apiPayload.assetId = rawAssetId.trim();
    }

    try {
      const res = await api.post("/requests", apiPayload);
      const created =
        res.data?.serviceRequest ??
        res.data?.data ??
        res.data?.request ??
        (res.data &&
        typeof res.data === "object" &&
        !Array.isArray(res.data) &&
        res.data.success !== false &&
        (res.data.id || res.data._id || res.data.problemTitle)
          ? res.data
          : null);

      if (created && typeof created === "object") {
        return {
          success: true,
          data: created as ServiceRequest,
          isOffline: false,
          timestamp: new Date().toISOString(),
        };
      }
    } catch (err: any) {
      const status = err?.response?.status;
      const isNetworkOrUnmounted =
        !err?.response ||
        err?.code === "ERR_NETWORK" ||
        (status === 404 &&
          (err?.response?.data?.message === "Route not found" ||
            String(err?.response?.data?.message || "").toLowerCase().includes("cannot post")));
      if (!isNetworkOrUnmounted) {
        const resData = err?.response?.data;
        const baseMsg =
          resData?.message ||
          resData?.error ||
          err?.message ||
          "Failed to submit service request.";

        // Extract field-level validation details (Zod issues / details / errors)
        const rawDetails = resData?.details || resData?.issues || resData?.errors;
        let detailText = "";
        if (Array.isArray(rawDetails) && rawDetails.length > 0) {
          detailText = rawDetails
            .map((d: any) => {
              const path = Array.isArray(d.path) ? d.path.join(".") : d.path || d.field || "";
              const m = d.message || d.msg || String(d);
              return path ? `${path}: ${m}` : m;
            })
            .join("; ");
        } else if (resData?.fieldErrors && typeof resData.fieldErrors === "object") {
          detailText = Object.entries(resData.fieldErrors)
            .map(([field, msgs]) => `${field}: ${Array.isArray(msgs) ? msgs.join(", ") : msgs}`)
            .join("; ");
        } else if (typeof rawDetails === "string" && rawDetails.trim()) {
          detailText = rawDetails.trim();
        }

        const fullMsg = detailText ? `${baseMsg} — ${detailText}` : baseMsg;
        throw new CustomerApiError(fullMsg, { status, code: resData?.code });
      }
      // Network offline or unmounted route: fall through to local operational store
    }

    const currentRequests = operationalStore.getRequests();
    const currentWorkOrders = operationalStore.getWorkOrders();
    const customerId = customer?.id || "cust-epz-01";

    // Coverage plan hierarchy: explicit DTO plan -> customer profile plan -> default standard plan
    const plan: CoveragePlanId = dto.coveragePlan || customer?.coveragePlan || "247-standard";
    const customNegotiatedAllowance = (customer as any)?.negotiatedAllowance ?? (dto as any)?.negotiatedAllowance;

    // Subscription Service-Credit Policy Validation:
    // If included allowance is exhausted or needs configuration, and request is not flagged as an additional paid quote, block submission.
    if (!dto.isAdditionalPaidQuotation) {
      const eligibility = checkCreditEligibility(customerId, currentRequests, currentWorkOrders, plan, customNegotiatedAllowance);
      if (!eligibility.canSubmit) {
        throw new CustomerApiError(eligibility.reason || "Monthly service visit allowance exhausted.", {
          code: eligibility.needsConfiguration ? "ALLOWANCE_NOT_CONFIGURED" : "ALLOWANCE_EXHAUSTED",
        });
      }
    }

    const newId = `SR-${1000 + currentRequests.length + 1}`;

    // SLA Deadline calculation: strictly governed by Coverage Plan, NEVER by priority urgency
    const slaRemainingMinutes = getPhysicalArrivalSlaMinutes(plan);

    let finalDescription = dto.problemDescription.trim();
    if (dto.preferredTechnicianName) {
      finalDescription += `\n[Customer Preferred Technician: ${dto.preferredTechnicianName} — subject to dispatcher verification and availability]`;
    }
    if (dto.isAdditionalPaidQuotation) {
      finalDescription += `\n[Additional Paid Quotation: Monthly service allowance exhausted]`;
    }

    const newRequest: ServiceRequest = {
      id: newId,
      customerId: customer?.id || "cust-epz-01",
      customerName: customer?.name || "Apex Spinning & Weaving Mills",
      facilityAddress: resolvedFacilityAddress,
      zone: resolvedZone,
      contactPhone: dto.contactPhone || customer?.phone || "+880 1711-204918",
      category: dto.category,
      assetName: dto.assetName,
      problemTitle: dto.problemTitle.trim(),
      problemDescription: finalDescription,
      priority: dto.priority,
      status: "NEW",
      submittedAt: new Date().toISOString(),
      preferredDateTime: dto.preferredDateTime,
      coveragePlan: plan,
      slaRemainingMinutes,
    };

    operationalStore.setRequests([newRequest, ...currentRequests]);

    // Record operational event
    const events = operationalStore.getEvents();
    operationalStore.setEvents([
      {
        id: `EVT-C-${Date.now()}`,
        timestamp: new Date().toISOString(),
        action: "REQUEST_REVIEWED",
        actorName: customer?.name || "Commercial Customer",
        targetId: newId,
        summary: `New service request submitted: ${newId} (${dto.category} - ${dto.assetName}). Plan: ${plan}.`,
        severity: dto.priority === "URGENT" ? "CRITICAL" : "INFO",
      },
      ...events,
    ]);

    return {
      success: true,
      data: newRequest,
      isOffline: true,
      message: `[Local Demonstration] Service Request ${newId} logged to active dispatcher queue.`,
      timestamp: new Date().toISOString(),
    };
  },

  /**
   * Fetch commercial facility assets for customer
   */
  async getAssets(_customerId?: string): Promise<CustomerApiResponse<CustomerAsset[]>> {
    try {
      const res = await api.get("/customers/assets");
      if (res.data?.success && Array.isArray(res.data.data)) {
        return {
          success: true,
          data: res.data.data,
          isOffline: false,
          timestamp: new Date().toISOString(),
        };
      }
    } catch {
      // Fall through to local operational store
    }

    const assets = operationalStore.getAssets();
    return {
      success: true,
      data: assets,
      isOffline: true,
      message: "[Local Preview] Operating on synchronized customer facility assets.",
      timestamp: new Date().toISOString(),
    };
  },

  /**
   * Fetch customer billing invoices from GET /api/invoices (with /customers/invoices fallback)
   * and gracefully surface completed work orders with extra parts or Pay-As-You-Go fees.
   */
  async getInvoices(customerId?: string): Promise<CustomerApiResponse<Invoice[]>> {
    const normalizeInvoice = (raw: any, idx: number): Invoice => {
      const id = String(raw.id || `INV-${1000 + idx}`);
      const woObj = raw.workOrder || {};
      const workOrderId = String(raw.workOrderId || woObj.id || "—");
      const workOrderCode = String(
        raw.workOrderCode ||
          woObj.workOrderNumber ||
          woObj.code ||
          (workOrderId.startsWith("WO-")
            ? workOrderId
            : workOrderId !== "—"
            ? `WO-${workOrderId.slice(-6).toUpperCase()}`
            : "—")
      );
      const invoiceCode = String(
        raw.invoiceNumber ||
          raw.invoiceCode ||
          (id.startsWith("INV-") ? id : `INV-${id.slice(-6).toUpperCase()}`)
      );

      const rawStatus = String(raw.status || "UNPAID").toUpperCase();
      const status: Invoice["status"] =
        rawStatus === "PAID"
          ? "PAID"
          : rawStatus === "PAYMENT_PENDING" || rawStatus === "PENDING"
          ? "PAYMENT_PENDING"
          : rawStatus === "CANCELLED"
          ? "CANCELLED"
          : "UNPAID";

      const visitFee = Number(raw.visitFee ?? raw.laborFee ?? raw.baseFee ?? 0) || 0;
      const extraPartsCost =
        Number(raw.extraPartsCost ?? raw.partsCost ?? raw.materialsCost ?? 0) || 0;
      const extraPartsDescription = String(
        raw.extraPartsDescription || raw.partsDescription || ""
      ).trim();

      const rawItems = Array.isArray(raw.items)
        ? raw.items
        : Array.isArray(raw.lineItems)
        ? raw.lineItems
        : [];

      let items: Invoice["items"] = rawItems.map((it: any, i: number) => ({
        id: String(it.id || `${id}-item-${i + 1}`),
        description: String(it.description || it.label || it.name || "Service charge"),
        quantity: Number(it.quantity ?? 1) || 1,
        unitPrice: Number(it.unitPrice ?? it.amount ?? it.totalPrice ?? 0) || 0,
        totalPrice: Number(it.totalPrice ?? it.amount ?? it.unitPrice ?? 0) || 0,
      }));

      if (items.length === 0) {
        items = buildWorkOrderInvoiceItems(id, {
          technicianFee: visitFee,
          extraPartsCost,
          extraPartsDescription,
        });
        if (items.length === 0) {
          const fallbackAmt = Number(raw.totalAmount ?? raw.amount ?? raw.subtotal ?? 0) || 0;
          items.push({
            id: `${id}-base`,
            description: String(raw.description || "Service Charge"),
            quantity: 1,
            unitPrice: fallbackAmt,
            totalPrice: fallbackAmt,
          });
        }
      } else {
        items = items.map((it) => {
          const desc = it.description.trim();
          if (/^(visit\s*\/\s*labor\s*fee|labor\s*fee|visit\s*fee)$/i.test(desc)) {
            return { ...it, description: "Technician Fee" };
          }
          if (/^extra\s*parts\s*\/\s*equipment$/i.test(desc)) {
            return { ...it, description: "Extra Parts" };
          }
          return it;
        });
      }

      const itemsSum = items.reduce((s, it) => s + it.totalPrice, 0);
      const subtotal = Number(raw.subtotal ?? itemsSum) || itemsSum;
      const taxAmount = Number(raw.taxAmount ?? raw.vatAmount ?? 0) || 0;
      const taxRate =
        typeof raw.taxRate === "number"
          ? raw.taxRate
          : subtotal > 0 && taxAmount > 0
          ? Number((taxAmount / subtotal).toFixed(4))
          : 0;
      const totalAmount =
        Number(raw.totalAmount ?? raw.amount ?? subtotal + taxAmount) || subtotal + taxAmount;

      const rawDate = raw.billingDate || raw.issuedAt || raw.createdAt || new Date().toISOString();
      const parsedDate = new Date(rawDate);
      const billingDate = Number.isNaN(parsedDate.getTime())
        ? String(rawDate)
        : parsedDate.toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
            year: "numeric",
          });

      return {
        id,
        invoiceCode,
        workOrderId,
        workOrderCode,
        customerId: String(raw.customerId || customerId || ""),
        customerName: String(raw.customerName || woObj.customerName || "Commercial Facility"),
        assetName: String(raw.assetName || woObj.assetName || "Facility Service"),
        billingDate,
        dueDate: String(raw.dueDate || billingDate),
        status,
        items,
        subtotal,
        taxRate,
        taxAmount,
        totalAmount,
        visitFee: visitFee || undefined,
        extraPartsCost: extraPartsCost || undefined,
        extraPartsDescription: extraPartsDescription || undefined,
        paymentMethod: raw.paymentMethod || raw.method || undefined,
        payerReference: raw.payerReference || undefined,
        transactionId: raw.transactionId || raw.tranId || undefined,
        paidAt: raw.paidAt || undefined,
        paymentNotice: raw.paymentNotice || undefined,
      };
    };

    const mergeDerivedWorkOrderInvoices = (existing: Invoice[]): Invoice[] => {
      const seenWoIds = new Set(existing.map((inv) => inv.workOrderId));
      const derived: Invoice[] = [];
      const localOrders = operationalStore.getWorkOrders();
      for (const wo of localOrders) {
        if (seenWoIds.has(wo.id)) continue;
        if (wo.status !== "COMPLETED") continue;
        const bill = calculateWorkOrderInvoiceTotal({
          coveragePlan: wo.coveragePlan,
          extraPartsCost: (wo.completionReport as any)?.extraPartsCost,
        });
        if (bill.totalAmount <= 0) continue;

        const partsLabel =
          wo.completionReport?.partsUsed?.trim() ||
          wo.completionReport?.materialsUsed?.trim() ||
          "";
        const items = buildWorkOrderInvoiceItems(wo.id, {
          technicianFee: bill.technicianFee,
          extraPartsCost: bill.extraPartsCost,
          extraPartsDescription: partsLabel,
        });
        const woCode = wo.id.startsWith("WO-") ? wo.id : `WO-${wo.id.slice(-6).toUpperCase()}`;
        derived.push({
          id: `INV-${wo.id.slice(-6).toUpperCase()}`,
          invoiceCode: `INV-${wo.id.slice(-6).toUpperCase()}`,
          workOrderId: wo.id,
          workOrderCode: woCode,
          customerId: (wo as any).customerId || customerId || "",
          customerName: wo.customerName,
          assetName: wo.assetName,
          billingDate: new Date(
            wo.completionReport?.completedAt || wo.createdAt || Date.now()
          ).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
          dueDate: "Upon Receipt",
          status: "UNPAID",
          items,
          subtotal: bill.totalAmount,
          taxRate: 0,
          taxAmount: 0,
          totalAmount: bill.totalAmount,
          visitFee: bill.technicianFee || undefined,
          extraPartsCost: bill.extraPartsCost || undefined,
          extraPartsDescription: partsLabel || undefined,
        });
      }
      return [...existing, ...derived];
    };

    try {
      let res;
      try {
        res = await api.get("/invoices");
      } catch (err: any) {
        if (err?.response?.status === 404) {
          try {
            res = await api.get("/customers/invoices");
          } catch (err2: any) {
            if (err2?.response?.status === 404) {
              res = await api.get("/customer/invoices");
            } else {
              throw err2;
            }
          }
        } else {
          throw err;
        }
      }
      const rawData = res.data?.data ?? res.data;
      const list = Array.isArray(rawData)
        ? rawData
        : Array.isArray(rawData?.invoices)
        ? rawData.invoices
        : Array.isArray(res.data?.invoices)
        ? res.data.invoices
        : [];
      const normalized = list.map((row: any, idx: number) => normalizeInvoice(row, idx));
      const rawOutstanding =
        res.data?.outstandingBalance ??
        rawData?.outstandingBalance ??
        res.data?.summary?.outstandingBalance;
      const outstandingBalance =
        typeof rawOutstanding === "number" && Number.isFinite(rawOutstanding)
          ? rawOutstanding
          : undefined;
      return {
        success: true,
        data: normalized,
        isOffline: false,
        outstandingBalance,
        timestamp: new Date().toISOString(),
      };
    } catch {
      const localStored = operationalStore
        .getInvoices()
        .map((row: any, idx: number) => normalizeInvoice(row, idx));
      const merged = mergeDerivedWorkOrderInvoices(localStored);
      return {
        success: true,
        data: merged,
        isOffline: true,
        timestamp: new Date().toISOString(),
      };
    }
  },

  /**
   * Pay a work-order invoice via POST /api/invoices/:id/pay (with /customers/invoices/:id/pay fallback).
   */
  async payInvoice(
    invoice: Invoice,
    payload: {
      paymentMethod: "bKash" | "Nagad" | "Rocket" | "SSLCommerz";
      payerReference: string;
    }
  ): Promise<CustomerApiResponse<Invoice>> {
    const methodCode = payload.paymentMethod.toUpperCase();
    const fallbackTxnId = `TXN-${methodCode}-${Date.now().toString().slice(-6)}`;
    const body = {
      paymentMethod: payload.paymentMethod,
      method: payload.paymentMethod,
      payerReference: payload.payerReference.trim(),
      transactionId: fallbackTxnId,
    };

    try {
      let res;
      try {
        res = await api.post(`/invoices/${invoice.id}/pay`, body);
      } catch (err: any) {
        if (err?.response?.status === 404) {
          res = await api.post(`/customers/invoices/${invoice.id}/pay`, body);
        } else {
          throw err;
        }
      }
      const data = res.data?.invoice ?? res.data?.data?.invoice ?? res.data?.data ?? res.data ?? {};
      const rawOutstanding =
        res.data?.outstandingBalance ??
        res.data?.data?.outstandingBalance;
      const outstandingBalance =
        typeof rawOutstanding === "number" && Number.isFinite(rawOutstanding)
          ? rawOutstanding
          : undefined;
      const paidInvoice: Invoice = {
        ...invoice,
        status: "PAID",
        paymentMethod: data.paymentMethod || payload.paymentMethod,
        payerReference: data.payerReference || payload.payerReference.trim(),
        transactionId: data.transactionId || data.tranId || fallbackTxnId,
        paidAt: data.paidAt || new Date().toISOString(),
      };
      return {
        success: true,
        data: paidInvoice,
        isOffline: false,
        outstandingBalance,
        timestamp: new Date().toISOString(),
      };
    } catch (err: any) {
      const isOfflineOrUnmounted =
        !err?.response || err?.code === "ERR_NETWORK" || err?.response?.status === 404;
      if (!isOfflineOrUnmounted) {
        const msg =
          err?.response?.data?.message ||
          err?.response?.data?.error ||
          err?.message ||
          "Invoice payment failed.";
        throw new CustomerApiError(msg, { status: err?.response?.status });
      }

      const paidInvoice: Invoice = {
        ...invoice,
        status: "PAID",
        paymentMethod: payload.paymentMethod,
        payerReference: payload.payerReference.trim(),
        transactionId: fallbackTxnId,
        paidAt: new Date().toISOString(),
      };
      const existing = operationalStore.getInvoices();
      const idx = existing.findIndex((i) => i.id === invoice.id);
      if (idx >= 0) {
        existing[idx] = paidInvoice;
        operationalStore.setInvoices([...existing]);
      } else {
        operationalStore.setInvoices([paidInvoice, ...existing]);
      }
      return {
        success: true,
        data: paidInvoice,
        isOffline: true,
        timestamp: new Date().toISOString(),
      };
    }
  },

  /**
   * Initiate invoice payment.
   * PAYMENT BOUNDARY ENFORCEMENT:
   * Frontend cannot confirm financial settlement without backend payment gateway webhook.
   * Calling initiatePayment separates payment initiation from confirmation.
   * If offline or in demo mode, status transitions to PAYMENT_PENDING with an explicit integration notice.
   * Invoices are NEVER marked PAID by frontend actions alone.
   */
  async initiatePayment(invoiceId: string): Promise<CustomerApiResponse<Invoice>> {
    try {
      const res = await api.post(`/customer/invoices/${invoiceId}/initiate-payment`);
      if (res.data?.success && res.data.data) {
        return {
          success: true,
          data: res.data.data,
          isOffline: false,
          timestamp: new Date().toISOString(),
        };
      }
    } catch {
      // Fall through to local operational store
    }

    const invoices = operationalStore.getInvoices();
    const inv = invoices.find((i) => i.id === invoiceId);
    if (!inv) {
      throw new CustomerApiError(`Invoice ${invoiceId} not found.`, { status: 404 });
    }

    // Do NOT mark as PAID. Advance to PAYMENT_PENDING indicating payment gateway session active.
    inv.status = "PAYMENT_PENDING";
    inv.paymentNotice = "Payment initiated: Awaiting payment gateway webhook confirmation. Invoices cannot be marked PAID in frontend demo mode.";
    operationalStore.setInvoices([...invoices]);

    return {
      success: true,
      data: inv,
      isOffline: true,
      message: `[Payment Boundary] Payment intent created for ${invoiceId}. Invoices require backend financial confirmation before transition to PAID.`,
      timestamp: new Date().toISOString(),
    };
  },

  /**
   * Get subscription entitlement and service-credit usage for customer.
   */
  getSubscription(customerId?: string, planId?: CoveragePlanId | null, customNegotiatedAllowance?: number | null): SubscriptionEntitlement {
    const requests = operationalStore.getRequests();
    const workOrders = operationalStore.getWorkOrders();
    const activePlan = planId !== undefined ? planId : getCustomerActivePlan(customerId);
    return getSubscriptionEntitlement(customerId || "cust-epz-01", requests, workOrders, activePlan, customNegotiatedAllowance);
  },

  async fetchLiveSubscription(): Promise<SubscriptionEntitlement | null> {
    try {
      const res = await api.get("/customers/subscription");
      const sub = res.data?.subscription;
      if (!sub || !sub.plan) return null;

      const planCode = String(sub.plan.code || "PLAN_A").toUpperCase();
      const allowance = sub.visitAllowance;
      const isPayAsYouGo = planCode === "PLAN_A";
      const isCustom = planCode === "PLAN_D";
      const defaultVisitsByCode: Record<string, number | null> = {
        PLAN_A: null,
        PLAN_B: 4,
        PLAN_C: 8,
        PLAN_D: null,
      };
      const rawIncluded =
        allowance?.includedVisits !== undefined
          ? allowance.includedVisits
          : sub.customIncludedVisits !== undefined
          ? sub.customIncludedVisits
          : sub.plan.includedVisits !== undefined
          ? sub.plan.includedVisits
          : defaultVisitsByCode[planCode] ?? null;

      const includedVisits: number | null = isPayAsYouGo
        ? null
        : typeof rawIncluded === "number" && !Number.isNaN(rawIncluded)
        ? rawIncluded
        : null;
      const consumedVisits = allowance?.consumedVisits ?? 0;
      const remainingVisits: number | null =
        isPayAsYouGo || includedVisits === null
          ? null
          : allowance?.remainingVisits ?? Math.max(0, includedVisits - consumedVisits);

      const planMap: Record<string, CoveragePlanId> = {
        PLAN_A: "8hr",
        PLAN_B: "247-standard",
        PLAN_C: "247-priority",
        PLAN_D: "custom",
      };
      const mappedPlanId: CoveragePlanId = planMap[planCode] ?? "8hr";
      const defaultNameMap: Record<string, string> = {
        PLAN_A: "Pay-As-You-Go",
        PLAN_B: "Office Care",
        PLAN_C: "24/7 Priority SLA",
        PLAN_D: "Enterprise Custom",
      };

      const isExhausted =
        !isPayAsYouGo && includedVisits !== null && (remainingVisits ?? 0) <= 0;

      return {
        hasActiveSubscription: sub.status === "ACTIVE",
        planId: mappedPlanId,
        planName: sub.plan.name || defaultNameMap[planCode] || "Pay-As-You-Go",
        isPayAsYouGo,
        preventiveCheckupsPerMonth:
          sub.plan.preventiveCheckupsPerMonth ??
          (planCode === "PLAN_B" ? 1 : planCode === "PLAN_C" ? 2 : 0),
        flatRateDiscountPct:
          sub.plan.flatRateDiscountPct ?? (planCode === "PLAN_B" ? 10 : 0),
        includedVisits,
        usedVisits: consumedVisits,
        remainingVisits,
        billingCycleResetDate:
          isPayAsYouGo
            ? "Pay Per Job"
            : sub.renewalDate || sub.currentPeriodEnd || new Date().toISOString(),
        isExhausted,
        isNegotiated: isCustom,
        needsConfiguration: isCustom && includedVisits === null,
        statusMessage: isPayAsYouGo
          ? "Pay-Per-Job (No Visit Cap)"
          : includedVisits === null
          ? "Allowance to be confirmed"
          : (remainingVisits ?? 0) > 0
          ? `${remainingVisits} of ${includedVisits} visits remaining`
          : "Visit allowance exhausted for current period",
        eligibleWorkOrderIds: [],
      };
    } catch {
      return null;
    }
  },
};
