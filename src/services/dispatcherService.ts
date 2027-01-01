// Centralized Dispatcher Operations API Service
// Strictly follows VoltOps API contract: live endpoints with deliberate error classification,
// honest telemetry, human-verified assignment, and arithmetic matching.

import api from "../api/axios";
import { ServiceRequest, WorkOrder, TechnicianProfile, ServiceCategory } from "../types";
import { CANONICAL_SERVICE_CATEGORIES } from "../types";
import {
  DispatcherMetrics,
  ServiceRequestFilterParams,
  WorkOrderFilterParams,
  TechnicianRecommendation,
  TechnicianAvailabilityItem,
  TechnicianAvailabilityQuery,
  TechnicianAvailabilityResponse,
  CreateWorkOrderDTO,
  AssignTechnicianDTO,
  DispatchEventLog,
  DispatcherApiResponse,
} from "../types/dispatcher";
import {
  INITIAL_SERVICE_REQUESTS,
  INITIAL_WORK_ORDERS,
  INITIAL_FIELD_TECHNICIANS,
  INITIAL_DISPATCH_EVENTS,
  MIRPUR_ZONE_AVAILABILITY_POOL,
} from "./mockDispatcherData";
import {
  extractZoneFromAddress,
  LIVE_AVAILABILITY_ZONES,
  SERVICE_ZONES,
} from "../config/operationalReach";
import { operationalStore, reconcileTechnicianOperationalStatus } from "./operationalStore";
import { notificationService } from "./notificationService";
import { filterAuditNoise } from "../utils/auditLog";
import {
  buildWorkOrderInvoiceItems,
  calculateWorkOrderInvoiceTotal,
  normalizePlanCodeToCoveragePlan,
} from "../utils/billing";

/**
 * Custom error class for Dispatcher API operations with explicit classification flags.
 */
export class DispatcherApiError extends Error {
  status?: number;
  code?: string;
  isServerError?: boolean;
  isAuthError?: boolean;
  isResourceNotFound?: boolean;
  isMalformedResponse?: boolean;

  constructor(
    message: string,
    options?: {
      status?: number;
      code?: string;
      isServerError?: boolean;
      isAuthError?: boolean;
      isResourceNotFound?: boolean;
      isMalformedResponse?: boolean;
    }
  ) {
    super(message);
    this.name = "DispatcherApiError";
    this.status = options?.status;
    this.code = options?.code;
    this.isServerError = options?.isServerError;
    this.isAuthError = options?.isAuthError;
    this.isResourceNotFound = options?.isResourceNotFound;
    this.isMalformedResponse = options?.isMalformedResponse;
  }
}

// Local mutable state helpers connected to centralized operational store
const getLocalRequests = () => operationalStore.getRequests();
const setLocalRequests = (r: ServiceRequest[]) => operationalStore.setRequests(r);

const getLocalWorkOrders = () => operationalStore.getWorkOrders();
const setLocalWorkOrders = (w: WorkOrder[]) => operationalStore.setWorkOrders(w);

const getLocalTechnicians = () => operationalStore.getTechnicians();
const setLocalTechnicians = (t: TechnicianProfile[]) => operationalStore.setTechnicians(t);

const getLocalEvents = () => operationalStore.getEvents();
const setLocalEvents = (e: DispatchEventLog[]) => operationalStore.setEvents(e);

/**
 * Work Order valid linear state transitions map.
 * Enforces strict operational lifecycle integrity and prevents illegal jumps.
 */
export const VALID_WORK_ORDER_TRANSITIONS: Record<WorkOrder["status"], WorkOrder["status"][]> = {
  UNASSIGNED: ["ASSIGNED", "CANCELLED"],
  ASSIGNED: ["TRAVELLING", "CANCELLED"],
  TRAVELLING: ["ON_SITE", "CANCELLED"],
  ON_SITE: ["WORK_COMPLETED_AWAITING_CONFIRMATION", "COMPLETED", "CANCELLED"],
  WORK_COMPLETED_AWAITING_CONFIRMATION: ["COMPLETED", "CANCELLED"],
  COMPLETED: [], // Terminal state - cannot be reopened
  CANCELLED: [], // Terminal state
};

/**
 * Deliberate HTTP Error Classifier.
 * Distinguishes authentication, authorization, server crashes, missing resources,
 * and confirmed unmounted route endpoints.
 */
function handleDispatcherHttpError(
  err: any,
  context: { isCollectionQuery?: boolean; resourceId?: string; actionName?: string }
): void {
  const status = err.response?.status;
  const data = err.response?.data;
  const message = data?.message || data?.error || err.message;

  // 1. Network unavailable: permitted to activate local preview
  if (err.code === "ERR_NETWORK" || !err.response || err.message?.includes("Network Error")) {
    return; // Fall through to local preview
  }

  // 2. Authentication failure: must propagate
  if (status === 401) {
    throw new DispatcherApiError(`Authentication required (401): ${message}`, {
      status: 401,
      isAuthError: true,
    });
  }

  // 3. Authorization failure: must propagate
  if (status === 403) {
    throw new DispatcherApiError(`Access forbidden (403): ${message}`, {
      status: 403,
      isAuthError: true,
    });
  }

  // 4. Server failures (500, 502, 503): MUST throw error and NEVER silently fall back
  if (status && status >= 500) {
    throw new DispatcherApiError(`Server error (${status}): ${message}`, {
      status,
      isServerError: true,
    });
  }

  // 5. Missing resource 404 vs unmounted endpoint 404:
  if (status === 404) {
    // If response indicates an unmounted route or unimplemented endpoint router
    if (
      message === "Route not found" ||
      message?.toLowerCase().includes("cannot get") ||
      message?.toLowerCase().includes("cannot post") ||
      message?.toLowerCase().includes("cannot patch")
    ) {
      return; // Fall through to local preview baseline
    }

    // If a specific resource ID was requested and endpoint returned 404, resource does not exist!
    if (context.resourceId) {
      throw new DispatcherApiError(`Resource not found (404): ${message || `Resource ${context.resourceId} not found`}`, {
        status: 404,
        isResourceNotFound: true,
      });
    }

    // If data indicates an entity was missing
    if (data?.code === "RESOURCE_NOT_FOUND") {
      throw new DispatcherApiError(`Resource not found (404): ${message}`, {
        status: 404,
        isResourceNotFound: true,
      });
    }

    // For collection queries (e.g. GET /dispatcher/requests), a 404 represents an unmounted endpoint router
    if (context.isCollectionQuery) {
      return; // Fall through to local preview baseline
    }

    // For any other 404, throw resource not found
    throw new DispatcherApiError(`Endpoint or target not found (404): ${message}`, {
      status: 404,
      isResourceNotFound: true,
    });
  }

  // For any other HTTP error (e.g. 400 Bad Request, 422 Unprocessable), throw immediately
  throw new DispatcherApiError(`Request failed (${status || "UNKNOWN"}): ${message}`, {
    status,
  });
}

/**
 * Format a WorkOrder ID into a clean human-readable code (e.g., WO-XXXX).
 */
export function formatWorkOrderCode(wo: { id: string; orderNumber?: string | null }): string {
  if (wo.orderNumber && wo.orderNumber.trim()) return wo.orderNumber.trim();
  if (wo.id.startsWith("WO-")) return wo.id;
  return `WO-${wo.id.slice(-6).toUpperCase()}`;
}

/**
 * Format a ServiceRequest ID into a clean human-readable code (e.g., SR-XXXX).
 */
export function formatServiceRequestCode(req: {
  id: string;
  requestNumber?: string | null;
  trackingNumber?: string | null;
}): string {
  const code = req.requestNumber?.trim() || req.trackingNumber?.trim();
  if (code) return code;
  if (req.id.startsWith("SR-")) return req.id;
  return `SR-${req.id.slice(-6).toUpperCase()}`;
}

/**
 * Format any raw database CUID/UUID or request ID into a concise UI reference badge (e.g. #5R0P).
 */
export function formatShortRequestRef(id: string): string {
  const cleaned = String(id || "").trim();
  if (!cleaned) return "#REQ";
  const segments = cleaned.split(/[-_]/).filter(Boolean);
  if (segments.length > 1) {
    const tail = segments[segments.length - 1];
    if (tail.length <= 6) {
      return `#${tail.toUpperCase()}`;
    }
  }
  const alnum = cleaned.replace(/[^a-zA-Z0-9]/g, "");
  return `#${alnum.slice(-4).toUpperCase()}`;
}

/**
 * Normalize a ServiceRequest payload from either Prisma/backend nested shape or flat local baseline.
 */
export function normalizeServiceRequest(raw: any): ServiceRequest {
  const cust = raw?.customer;
  const customerName =
    raw?.customerName ||
    cust?.companyName ||
    cust?.contactPerson ||
    "Customer Facility";
  const facilityAddress =
    raw?.facilityAddress ||
    cust?.address ||
    cust?.hub ||
    "Facility address on file";
  const assetName =
    raw?.assetName ||
    raw?.equipmentName ||
    "";
  const zone =
    extractZoneFromAddress(
      facilityAddress,
      raw?.zone ?? cust?.zone ?? cust?.hub ?? null
    ) ?? undefined;

  return {
    ...raw,
    id: raw.id,
    requestNumber: raw.requestNumber ?? raw.trackingNumber ?? undefined,
    trackingNumber: raw.trackingNumber ?? raw.requestNumber ?? undefined,
    customerId: raw.customerId ?? cust?.id ?? "",
    customerName,
    facilityAddress,
    zone,
    contactPhone: raw.contactPhone ?? cust?.phone ?? undefined,
    category: raw.category ?? "Facility maintenance",
    assetName,
    problemTitle: raw.problemTitle ?? "Service Breakdown",
    problemDescription: raw.problemDescription ?? raw.problemTitle ?? "",
    priority: raw.priority ?? "MEDIUM",
    status: raw.status ?? "NEW",
    submittedAt: raw.submittedAt ?? raw.createdAt ?? new Date().toISOString(),
  };
}

/**
 * Normalize a WorkOrder payload from either Prisma/backend nested shape or flat local baseline.
 */
export function normalizeWorkOrder(raw: any): WorkOrder {
  const sr = raw?.serviceRequest;
  const cust = raw?.customer;
  const tech = raw?.assignedTechnician;
  const techName =
    raw?.assignedTechnicianName ??
    tech?.user?.name ??
    tech?.fullName ??
    tech?.name ??
    undefined;

  const customerName =
    raw?.customerName ||
    cust?.companyName ||
    cust?.contactPerson ||
    "Customer Facility";

  const facilityAddress =
    raw?.facilityAddress ||
    sr?.facilityAddress ||
    cust?.address ||
    cust?.hub ||
    "Facility address on file";

  const zone =
    extractZoneFromAddress(
      facilityAddress,
      raw?.zone ?? sr?.zone ?? cust?.zone ?? cust?.hub ?? null
    ) ?? undefined;

  const assetName =
    raw?.assetName ||
    sr?.assetName ||
    sr?.problemTitle ||
    raw?.category ||
    "Facility Equipment";

  const problemSummary =
    raw?.problemSummary ||
    sr?.problemDescription ||
    sr?.problemTitle ||
    "Service breakdown reported";

  const rawReport = raw?.completionReport;
  const completionReport = rawReport
    ? {
        ...rawReport,
        completedAt: rawReport.completedAt ?? rawReport.createdAt ?? raw?.completedAt ?? new Date().toISOString(),
        notes: rawReport.notes ?? rawReport.workPerformed ?? rawReport.diagnosticFindings ?? "",
        diagnosis: rawReport.diagnosis ?? rawReport.diagnosticFindings ?? undefined,
        workPerformed: rawReport.workPerformed ?? undefined,
        materialsUsed:
          typeof rawReport.materialsUsed === "string"
            ? rawReport.materialsUsed
            : rawReport.partsUsed ?? rawReport.extraPartsDescription ?? (rawReport.materialsUsed ? JSON.stringify(rawReport.materialsUsed) : undefined),
        partsUsed: rawReport.partsUsed ?? rawReport.materialsUsed ?? rawReport.extraPartsDescription ?? undefined,
        extraPartsDescription: rawReport.extraPartsDescription ?? rawReport.materialsUsed ?? rawReport.partsUsed ?? undefined,
        extraPartsCost:
          rawReport.extraPartsCost !== undefined && rawReport.extraPartsCost !== null
            ? Number(rawReport.extraPartsCost)
            : raw?.extraPartsCost !== undefined && raw?.extraPartsCost !== null
            ? Number(raw.extraPartsCost)
            : undefined,
        noteForCustomer:
          rawReport.noteForCustomer ?? rawReport.dispatcherNote ?? raw?.noteForCustomer ?? raw?.dispatcherNote ?? undefined,
        dispatcherNote:
          rawReport.dispatcherNote ?? rawReport.noteForCustomer ?? raw?.dispatcherNote ?? raw?.noteForCustomer ?? undefined,
        dispatcherApprovedBy:
          rawReport.dispatcherApprovedBy ??
          rawReport.approvedByName ??
          rawReport.approvedBy?.name ??
          raw?.dispatcherApprovedBy ??
          raw?.approvedByName ??
          undefined,
        technicianName: rawReport.technicianName ?? techName ?? "Assigned Technician",
      }
    : undefined;

  const coveragePlan = normalizePlanCodeToCoveragePlan(
    raw?.coveragePlan ??
      raw?.planCode ??
      sr?.coveragePlan ??
      sr?.planCode ??
      cust?.coveragePlan ??
      cust?.subscription?.plan?.code ??
      cust?.activeSubscription?.plan?.code ??
      null
  );

  return {
    ...raw,
    id: raw.id,
    orderNumber: raw.orderNumber ?? undefined,
    requestId: raw.requestId ?? sr?.trackingNumber ?? raw.serviceRequestId ?? "",
    customerName,
    customerPhone: raw.customerPhone ?? sr?.contactPhone ?? cust?.phone ?? undefined,
    facilityAddress,
    zone,
    category: raw.category ?? sr?.category ?? "Facility maintenance",
    assetName,
    problemSummary,
    priority: raw.priority ?? sr?.priority ?? "MEDIUM",
    status: raw.status ?? "UNASSIGNED",
    assignedTechnicianId: raw.assignedTechnicianId ?? tech?.id ?? undefined,
    assignedTechnicianName: techName,
    assignedTechnicianStatus: raw.assignedTechnicianStatus ?? tech?.status ?? undefined,
    dispatcher: raw.dispatcher ?? undefined,
    coveragePlan: coveragePlan ?? raw?.coveragePlan ?? undefined,
    completionReport,
    slaDeadline: raw.slaDeadline ?? null,
    createdAt: raw.createdAt ?? new Date().toISOString(),
  };
}

function normalizeCandidate(
  raw: any,
  fallbackCategory: ServiceCategory = "Facility maintenance"
): TechnicianRecommendation {
  const activeJobCount =
    raw.activeJobCount ?? raw.activeWorkOrdersCount ?? raw.activeJobs ?? 0;
  const technicianName =
    raw.technicianName ?? raw.fullName ?? raw.name ?? "Technician";
  const recommendationTier: "TIER_1_PREFERRED" | "TIER_2_ELIGIBLE" | "INELIGIBLE" =
    raw.recommendationTier ??
    raw.tier ??
    (activeJobCount === 0 ? "TIER_1_PREFERRED" : "TIER_2_ELIGIBLE");
  const etaMinutes = raw.etaMinutes ?? 25;
  const matchScore = raw.matchScore ?? raw.score ?? 0;
  const branch = raw.branch ?? "Dhaka";
  const designation = raw.designation ?? `${branch} Hub`;

  return {
    ...raw,
    technicianId: raw.technicianId ?? raw.id,
    technicianName,
    employeeId: raw.employeeId ?? "",
    designation,
    category: raw.category ?? raw.trade ?? fallbackCategory,
    branch,
    status: raw.status ?? "AVAILABLE",
    etaMinutes,
    matchScore,
    recommendationTier,
    eligibilityFactors: raw.eligibilityFactors ?? {
      tradeMatched: true,
      licenseVerifiedAndActive: true,
      standbyAvailable: activeJobCount === 0,
      branchMatched: raw.scoreBreakdown?.proximityScore === 35,
    },
    skills: Array.isArray(raw.skills) ? raw.skills : [],
    certifications: Array.isArray(raw.certifications) ? raw.certifications : [],
    explanation: raw.explanation ?? "",
    isEligible: raw.isEligible ?? true,
    activeJobCount,
  };
}

/**
 * Normalize an individual technician availability item from GET /api/technicians/availability.
 */
export function normalizeTechnicianAvailabilityItem(raw: any): TechnicianAvailabilityItem {
  const id = String(raw?.id ?? raw?.technicianId ?? "");
  const name = raw?.name ?? raw?.fullName ?? raw?.user?.name ?? "Technician";
  const rawZone = raw?.zone ?? raw?.hub ?? raw?.branch ?? null;
  const zone = extractZoneFromAddress(rawZone, rawZone) || (typeof rawZone === "string" && rawZone.trim()) || "Dhaka";

  let trades: string[] = [];
  if (Array.isArray(raw?.trades)) {
    trades = raw.trades
      .map((t: any) => (typeof t === "string" ? t : t?.category ?? t?.name ?? ""))
      .filter((t: string) => t.trim().length > 0);
  } else if (Array.isArray(raw?.skills)) {
    trades = Array.from(
      new Set(
        raw.skills
          .map((s: any) => (typeof s === "string" ? s : s?.category ?? s?.name ?? ""))
          .filter((t: string) => t.trim().length > 0)
      )
    );
  } else if (typeof raw?.primaryTrade === "string" && raw.primaryTrade.trim()) {
    trades = [raw.primaryTrade.trim()];
  }

  const rawWo = raw?.activeWorkOrder;
  const activeWorkOrder =
    rawWo && typeof rawWo === "object"
      ? {
          id: String(rawWo.id ?? ""),
          code:
            typeof rawWo.code === "string" && rawWo.code.trim()
              ? rawWo.code.trim()
              : formatWorkOrderCode({
                  id: String(rawWo.id ?? "WO-ACTIVE"),
                  orderNumber: rawWo.orderNumber ?? null,
                }),
          title: rawWo.title ?? rawWo.problemSummary ?? null,
          location: rawWo.location ?? rawWo.facilityAddress ?? null,
          status: rawWo.status ?? null,
        }
      : null;

  const rawRating = raw?.rating;
  const rating =
    typeof rawRating === "number" && !Number.isNaN(rawRating)
      ? rawRating
      : rawRating != null && rawRating !== "" && !Number.isNaN(Number(rawRating))
      ? Number(rawRating)
      : null;

  return {
    id,
    userId: raw?.userId ?? raw?.user?.id ?? null,
    name,
    zone,
    trades,
    status: String(raw?.status ?? raw?.availabilityStatus ?? "AVAILABLE").toUpperCase(),
    rating,
    activeWorkOrder,
  };
}

/**
 * Normalize backend GET /api/technicians/availability payload (direct or `{ data }` wrapped).
 */
export function normalizeTechnicianAvailabilityResponse(
  payload: any,
  query?: TechnicianAvailabilityQuery
): TechnicianAvailabilityResponse | null {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
  if (payload.success === false) return null;

  const root =
    payload.data && typeof payload.data === "object" && !Array.isArray(payload.data)
      ? payload.data
      : payload;

  const hasBuckets =
    Array.isArray(root.available) ||
    Array.isArray(root.busy) ||
    Array.isArray(root.onLeave);

  if (!hasBuckets && !Array.isArray(root.technicians)) {
    return null;
  }

  let available: TechnicianAvailabilityItem[] = [];
  let busy: TechnicianAvailabilityItem[] = [];
  let onLeave: TechnicianAvailabilityItem[] = [];

  if (hasBuckets) {
    available = Array.isArray(root.available)
      ? root.available.map(normalizeTechnicianAvailabilityItem)
      : [];
    busy = Array.isArray(root.busy)
      ? root.busy.map(normalizeTechnicianAvailabilityItem)
      : [];
    onLeave = Array.isArray(root.onLeave)
      ? root.onLeave.map(normalizeTechnicianAvailabilityItem)
      : [];
  } else {
    const allItems: TechnicianAvailabilityItem[] = root.technicians.map(
      normalizeTechnicianAvailabilityItem
    );
    for (const item of allItems) {
      const st = String(item.status).toUpperCase();
      if (st === "ON_LEAVE" || st === "OFF_DUTY" || st === "UNAVAILABLE" || st === "BREAK") {
        onLeave.push(item);
      } else if (st === "ON_JOB" || st === "TRAVELLING" || st === "BUSY" || item.activeWorkOrder) {
        busy.push(item);
      } else {
        available.push(item);
      }
    }
  }

  const defaultZones = Array.from(
    new Set<string>([...LIVE_AVAILABILITY_ZONES, ...SERVICE_ZONES.map((z) => z.name)])
  );
  const zones =
    Array.isArray(root.zones) && root.zones.length > 0
      ? root.zones.filter((z: any): z is string => typeof z === "string" && z.trim().length > 0)
      : defaultZones;

  const rawSummary = root.summary && typeof root.summary === "object" ? root.summary : null;
  const availableCount =
    typeof rawSummary?.availableCount === "number" ? rawSummary.availableCount : available.length;
  const busyCount =
    typeof rawSummary?.busyCount === "number" ? rawSummary.busyCount : busy.length;
  const onLeaveCount =
    typeof rawSummary?.onLeaveCount === "number" ? rawSummary.onLeaveCount : onLeave.length;
  const totalCount =
    typeof rawSummary?.totalCount === "number"
      ? rawSummary.totalCount
      : availableCount + busyCount + onLeaveCount;

  return {
    zone: root.zone ?? (query?.zone && query.zone !== "ALL" ? query.zone : null),
    trade: root.trade ?? (query?.trade && query.trade !== "ALL" ? query.trade : null),
    zones,
    summary: {
      totalCount,
      availableCount,
      busyCount,
      onLeaveCount,
    },
    recommendedTechnicianId: root.recommendedTechnicianId ?? available[0]?.id ?? null,
    available,
    busy,
    onLeave,
  };
}

/**
 * Unwrap array payloads from direct arrays, `{ success, data }`, or paginated `{ data, meta }` responses.
 */
function unwrapArrayResponse<T>(payload: any): T[] | null {
  if (Array.isArray(payload)) return payload;
  if (payload && typeof payload === "object") {
    if (payload.success === false) return null;
    if (Array.isArray(payload.data)) return payload.data;
    if (Array.isArray(payload.data?.data)) return payload.data.data;
    if (Array.isArray(payload.requests)) return payload.requests;
    if (Array.isArray(payload.workOrders)) return payload.workOrders;
    if (Array.isArray(payload.technicians)) return payload.technicians;
    if (Array.isArray(payload.items)) return payload.items;
  }
  return null;
}

/**
 * Unwrap dispatcher metrics from either a flat object or `{ success, data }` / `{ data }` envelope.
 */
function unwrapMetricsResponse(payload: any): DispatcherMetrics | null {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
  if (payload.success === false) return null;

  const raw =
    payload.data && typeof payload.data === "object" && !Array.isArray(payload.data)
      ? payload.data
      : payload;

  const hasKnownMetricField =
    "activeWorkOrders" in raw ||
    "unassignedWorkOrders" in raw ||
    "pendingRequests" in raw ||
    "unassignedRequests" in raw ||
    "availableTechnicians" in raw ||
    "techniciansOnDuty" in raw ||
    "slaComplianceRate" in raw ||
    "urgentSlaWatch" in raw ||
    "totalCompletedToday" in raw;

  if (!hasKnownMetricField) return null;

  const unassignedRequests = Number(
    raw.unassignedRequests ?? raw.pendingRequests ?? raw.unassignedWorkOrders ?? 0
  );
  const activeWorkOrders = Number(raw.activeWorkOrders ?? 0);
  const techniciansOnDuty = Number(raw.techniciansOnDuty ?? raw.availableTechnicians ?? 0);
  const slaComplianceRate =
    typeof raw.slaComplianceRate === "number" ? raw.slaComplianceRate : undefined;
  const urgentSlaWatch = Number(
    raw.urgentSlaWatch ??
      (slaComplianceRate !== undefined ? Math.max(0, Math.round(100 - slaComplianceRate)) : 0)
  );
  const totalCompletedToday = Number(raw.totalCompletedToday ?? raw.completedToday ?? 0);
  const tradeCoverage = Array.isArray(raw.tradeCoverage)
    ? raw.tradeCoverage
    : CANONICAL_SERVICE_CATEGORIES.map((category) => ({
        category,
        availableCount: 0,
        activeCount: 0,
      }));

  return {
    unassignedRequests,
    activeWorkOrders,
    techniciansOnDuty,
    urgentSlaWatch,
    slaComplianceRate,
    totalCompletedToday,
    tradeCoverage,
  };
}

export const dispatcherService = {
  /**
   * Probe backend connectivity to provide truthful UI state indicator
   */
  async pingBackend(): Promise<boolean> {
    try {
      const response = await api.get("/health", { timeout: 2500 });
      return response.status === 200;
    } catch {
      return false;
    }
  },

  /**
   * Fetch operational overview metrics
   */
  async getMetrics(): Promise<DispatcherApiResponse<DispatcherMetrics>> {
    try {
      const res = await api.get("/dispatcher/metrics");
      const metrics = unwrapMetricsResponse(res.data);
      if (metrics) {
        return {
          success: true,
          data: metrics,
          isOffline: false,
          timestamp: new Date().toISOString(),
        };
      }
      throw new DispatcherApiError("Malformed response: expected metrics data object from server", {
        isMalformedResponse: true,
      });
    } catch (err: any) {
      if (err instanceof DispatcherApiError) throw err;
      handleDispatcherHttpError(err, { isCollectionQuery: true, actionName: "getMetrics" });
    }

    // Compute truthful metrics from baseline state
    const localRequests = getLocalRequests();
    const localWorkOrders = getLocalWorkOrders();
    const localTechnicians = getLocalTechnicians();

    const unassignedRequests = localRequests.filter((r) => r.status === "NEW" || r.status === "REVIEWING").length;
    const activeWorkOrders = localWorkOrders.filter(
      (w) => w.status === "ASSIGNED" || w.status === "TRAVELLING" || w.status === "ON_SITE"
    ).length;
    const techniciansOnDuty = localTechnicians.filter(
      (t) => t.status === "AVAILABLE" || t.status === "ON_JOB" || t.status === "TRAVELLING"
    ).length;
    const urgentSlaWatch = localRequests.filter(
      (r) => r.priority === "URGENT" && r.status !== "CONVERTED" && r.status !== "CANCELLED"
    ).length;
    const totalCompletedToday = localWorkOrders.filter((w) => w.status === "COMPLETED").length;

    const tradeCoverage = CANONICAL_SERVICE_CATEGORIES.map((cat) => {
      const techsInTrade = localTechnicians.filter((t) => t.skills.some((s) => s.category === cat));
      const availableCount = techsInTrade.filter((t) => t.status === "AVAILABLE").length;
      const activeCount = techsInTrade.filter((t) => t.status === "ON_JOB" || t.status === "TRAVELLING").length;
      return { category: cat, availableCount, activeCount };
    });

    return {
      success: true,
      data: {
        unassignedRequests,
        activeWorkOrders,
        techniciansOnDuty,
        urgentSlaWatch,
        totalCompletedToday,
        tradeCoverage,
      },
      isOffline: true,
      message: "[Local Preview] Backend offline or router unmounted. Displaying local demonstration metrics.",
      timestamp: new Date().toISOString(),
    };
  },

  /**
   * Fetch inbound customer service breakdown requests
   */
  async getServiceRequests(params?: ServiceRequestFilterParams): Promise<DispatcherApiResponse<ServiceRequest[]>> {
    try {
      const cleanParams: Record<string, string> = {};
      if (params?.search?.trim()) cleanParams.search = params.search.trim();
      if (params?.status && params.status !== "ALL") cleanParams.status = params.status;
      if (params?.category && params.category !== "ALL") cleanParams.category = params.category;
      if (params?.priority && params.priority !== "ALL") cleanParams.priority = params.priority;

      const res = await api.get("/dispatcher/requests", {
        params: Object.keys(cleanParams).length > 0 ? cleanParams : undefined,
      });
      const items = unwrapArrayResponse<any>(res.data);
      if (items !== null) {
        return {
          success: true,
          data: items.map(normalizeServiceRequest),
          isOffline: false,
          timestamp: new Date().toISOString(),
        };
      }
      throw new DispatcherApiError("Malformed response: expected array of service requests from server", {
        isMalformedResponse: true,
      });
    } catch (err: any) {
      if (err instanceof DispatcherApiError) throw err;
      handleDispatcherHttpError(err, { isCollectionQuery: true, actionName: "getServiceRequests" });
    }

    let results = [...getLocalRequests()];

    if (params?.search) {
      const q = params.search.toLowerCase().trim();
      results = results.filter(
        (r) =>
          r.id.toLowerCase().includes(q) ||
          r.customerName.toLowerCase().includes(q) ||
          r.problemTitle.toLowerCase().includes(q) ||
          r.assetName.toLowerCase().includes(q) ||
          r.facilityAddress.toLowerCase().includes(q)
      );
    }

    if (params?.status && params.status !== "ALL") {
      results = results.filter((r) => r.status === params.status);
    }

    if (params?.category && params.category !== "ALL") {
      results = results.filter((r) => r.category === params.category);
    }

    if (params?.priority && params.priority !== "ALL") {
      results = results.filter((r) => r.priority === params.priority);
    }

    return {
      success: true,
      data: results,
      isOffline: true,
      message: "[Local Preview] Operating on local demonstration requests baseline.",
      timestamp: new Date().toISOString(),
    };
  },

  /**
   * Triage and convert an inbound service request into an actionable Work Order
   */
  async convertRequestToWorkOrder(dto: CreateWorkOrderDTO): Promise<DispatcherApiResponse<WorkOrder>> {
    try {
      const res = await api.post("/work-orders", {
        serviceRequestId: dto.requestId,
        ...dto,
      });
      const workOrderData = res.data?.data ?? res.data?.workOrder;
      if (workOrderData && typeof workOrderData === "object") {
        return {
          success: true,
          data: normalizeWorkOrder(workOrderData),
          isOffline: false,
          timestamp: new Date().toISOString(),
        };
      }
      throw new DispatcherApiError("Malformed response: expected work order data object from server", {
        isMalformedResponse: true,
      });
    } catch (err: any) {
      if (err instanceof DispatcherApiError) throw err;
      handleDispatcherHttpError(err, { resourceId: dto.requestId, actionName: "convertRequestToWorkOrder" });
    }

    // Atomic local validation before modifying state
    const localRequests = getLocalRequests();
    const request = localRequests.find((r) => r.id === dto.requestId);
    if (!request) {
      throw new DispatcherApiError(`Service request ${dto.requestId} not found in local baseline.`, {
        status: 404,
        isResourceNotFound: true,
      });
    }

    if (request.status === "CONVERTED") {
      throw new DispatcherApiError(`Service request ${dto.requestId} is already converted into a Work Order.`, {
        code: "ALREADY_CONVERTED",
      });
    }

    const plan = dto.coveragePlan || request.coveragePlan || "247-standard";
    let slaDeadline: string | null = null;

    if (dto.slaDeadline !== undefined) {
      slaDeadline = dto.slaDeadline;
    } else if (plan === "247-priority") {
      // Plan C (24/7 Priority SLA): 30–40 min physical arrival SLA (40m deterministic ceiling)
      slaDeadline = new Date(Date.now() + 40 * 60 * 1000).toISOString();
    } else {
      // Plan A (Pay-As-You-Go), Plan B (Office Care AMC), or Plan D (Custom): no automatic emergency arrival SLA
      slaDeadline = null;
    }

    const localWorkOrders = getLocalWorkOrders();
    const newWorkOrderId = `WO-${3000 + localWorkOrders.length + 1}`;
    const newWorkOrder: WorkOrder = {
      id: newWorkOrderId,
      requestId: request.id,
      customerName: request.customerName,
      facilityAddress: request.facilityAddress,
      zone: request.zone ?? extractZoneFromAddress(request.facilityAddress) ?? undefined,
      category: request.category,
      assetName: request.assetName,
      problemSummary: request.problemTitle,
      priority: dto.priority || request.priority,
      status: "UNASSIGNED",
      coveragePlan: plan,
      slaDeadline,
      createdAt: new Date().toISOString(),
      workNotes: dto.notes,
    };

    // Update local state atomically
    request.status = "CONVERTED";
    request.workOrderId = newWorkOrderId;
    localWorkOrders.unshift(newWorkOrder);
    setLocalWorkOrders(localWorkOrders);
    setLocalRequests(localRequests);

    // Record audit event
    const localEvents = getLocalEvents();
    localEvents.unshift({
      id: `EVT-D-${Date.now()}`,
      timestamp: new Date().toISOString(),
      action: "ORDER_CREATED",
      actorName: "Tania Akter (Dispatcher)",
      targetId: newWorkOrderId,
      summary: `Converted request ${request.id} into Work Order ${newWorkOrderId} (${request.category}). Plan: ${plan}.`,
      severity: dto.priority === "URGENT" ? "CRITICAL" : "INFO",
    });
    setLocalEvents(localEvents);

    return {
      success: true,
      data: newWorkOrder,
      isOffline: true,
      message: `[Local Demonstration Session] Work Order ${newWorkOrderId} created in local preview. (Will not persist to remote backend).`,
      timestamp: new Date().toISOString(),
    };
  },

  /**
   * Fetch active work orders ledger
   */
  async getWorkOrders(params?: WorkOrderFilterParams): Promise<DispatcherApiResponse<WorkOrder[]>> {
    try {
      const res = await api.get("/dispatcher/work-orders", { params });
      const items = unwrapArrayResponse<any>(res.data);
      if (items !== null) {
        return {
          success: true,
          data: items.map(normalizeWorkOrder),
          isOffline: false,
          timestamp: new Date().toISOString(),
        };
      }
      throw new DispatcherApiError("Malformed response: expected array of work orders from server", {
        isMalformedResponse: true,
      });
    } catch (err: any) {
      if (err instanceof DispatcherApiError) throw err;
      handleDispatcherHttpError(err, { isCollectionQuery: true, actionName: "getWorkOrders" });
    }

    let results = [...getLocalWorkOrders()];

    if (params?.search) {
      const q = params.search.toLowerCase().trim();
      results = results.filter(
        (w) =>
          w.id.toLowerCase().includes(q) ||
          w.customerName.toLowerCase().includes(q) ||
          w.problemSummary.toLowerCase().includes(q) ||
          w.assetName.toLowerCase().includes(q) ||
          (w.assignedTechnicianName && w.assignedTechnicianName.toLowerCase().includes(q))
      );
    }

    if (params?.status && params.status !== "ALL") {
      if (params.status === "ASSIGNED") {
        results = results.filter((w) => w.status === "ASSIGNED" || w.status === "TRAVELLING" || w.status === "ON_SITE");
      } else {
        results = results.filter((w) => w.status === params.status);
      }
    }

    if (params?.category && params.category !== "ALL") {
      results = results.filter((w) => w.category === params.category);
    }

    if (params?.priority && params.priority !== "ALL") {
      results = results.filter((w) => w.priority === params.priority);
    }

    return {
      success: true,
      data: results,
      isOffline: true,
      message: "[Local Preview] Operating on local demonstration work orders baseline.",
      timestamp: new Date().toISOString(),
    };
  },

  /**
   * Fetch field technicians list
   */
  async getTechnicians(category?: ServiceCategory, branch?: string): Promise<DispatcherApiResponse<TechnicianProfile[]>> {
    try {
      const res = await api.get("/dispatcher/technicians", { params: { category, branch } });
      const items = unwrapArrayResponse<TechnicianProfile>(res.data);
      if (items !== null) {
        return {
          success: true,
          data: items,
          isOffline: false,
          timestamp: new Date().toISOString(),
        };
      }
      throw new DispatcherApiError("Malformed response: expected array of technicians from server", {
        isMalformedResponse: true,
      });
    } catch (err: any) {
      if (err instanceof DispatcherApiError) throw err;
      handleDispatcherHttpError(err, { isCollectionQuery: true, actionName: "getTechnicians" });
    }

    let results = [...getLocalTechnicians()];

    if (category && category !== ("ALL" as any)) {
      results = results.filter((t) => t.skills.some((s) => s.category === category));
    }

    if (branch && branch !== "ALL") {
      const q = branch.toLowerCase();
      results = results.filter(
        (t) =>
          t.branch.toLowerCase().includes(q) ||
          (t.zone ? t.zone.toLowerCase().includes(q) : false)
      );
    }

    return {
      success: true,
      data: results,
      isOffline: true,
      timestamp: new Date().toISOString(),
    };
  },

  /**
   * Fetch live zone + trade technician availability from GET /api/technicians/availability.
   * Supports optional `?zone=...&trade=...` filters and deterministic offline fallback across
   * all 7 canonical trades for Mirpur 1 and Mirpur 2 (2 Available, 1 Busy per trade).
   */
  async getTechnicianAvailability(
    query?: TechnicianAvailabilityQuery
  ): Promise<DispatcherApiResponse<TechnicianAvailabilityResponse>> {
    const cleanZone =
      query?.zone && query.zone.trim() && query.zone.trim().toUpperCase() !== "ALL"
        ? query.zone.trim()
        : undefined;
    const cleanTrade =
      query?.trade && query.trade.trim() && query.trade.trim().toUpperCase() !== "ALL"
        ? query.trade.trim()
        : undefined;

    try {
      const params: Record<string, string> = {};
      if (cleanZone) params.zone = cleanZone;
      if (cleanTrade) params.trade = cleanTrade;

      const res = await api.get("/technicians/availability", {
        params: Object.keys(params).length > 0 ? params : undefined,
      });

      const normalized = normalizeTechnicianAvailabilityResponse(res.data, {
        zone: cleanZone,
        trade: cleanTrade,
      });
      if (normalized) {
        return {
          success: true,
          data: normalized,
          isOffline: false,
          timestamp: new Date().toISOString(),
        };
      }
      throw new DispatcherApiError(
        "Malformed response: expected technician availability payload from server",
        { isMalformedResponse: true }
      );
    } catch (err: any) {
      if (err instanceof DispatcherApiError) throw err;
      handleDispatcherHttpError(err, {
        isCollectionQuery: true,
        actionName: "getTechnicianAvailability",
      });
    }

    // Deterministic offline fallback synchronized with local operationalStore assignments
    const localWorkOrders = getLocalWorkOrders();
    const localTechnicians = getLocalTechnicians();

    const activeWoByTechId = new Map<string, WorkOrder>();
    for (const wo of localWorkOrders) {
      if (
        wo.assignedTechnicianId &&
        wo.status !== "COMPLETED" &&
        wo.status !== "CANCELLED" &&
        wo.status !== "UNASSIGNED"
      ) {
        if (!activeWoByTechId.has(wo.assignedTechnicianId)) {
          activeWoByTechId.set(wo.assignedTechnicianId, wo);
        }
      }
    }

    const poolItems: TechnicianAvailabilityItem[] = MIRPUR_ZONE_AVAILABILITY_POOL.map((seed) => {
      const liveWo = activeWoByTechId.get(seed.id);
      if (liveWo) {
        return {
          ...seed,
          trades: [...seed.trades],
          status: liveWo.status === "TRAVELLING" ? "TRAVELLING" : "ON_JOB",
          activeWorkOrder: {
            id: liveWo.id,
            code: formatWorkOrderCode(liveWo),
            title: liveWo.problemSummary || liveWo.assetName,
            location: liveWo.facilityAddress,
            status: liveWo.status,
          },
        };
      }
      return {
        ...seed,
        trades: [...seed.trades],
        activeWorkOrder: seed.activeWorkOrder ? { ...seed.activeWorkOrder } : null,
      };
    });

    const seenIds = new Set(poolItems.map((i) => i.id));
    for (const tech of localTechnicians) {
      if (seenIds.has(tech.id)) continue;
      const liveWo = activeWoByTechId.get(tech.id);
      const resolvedZone =
        extractZoneFromAddress(tech.branch, tech.zone ?? tech.branch) || tech.branch || "Dhaka";
      const trades = Array.from(new Set(tech.skills.map((s) => s.category)));
      const activeWorkOrder = liveWo
        ? {
            id: liveWo.id,
            code: formatWorkOrderCode(liveWo),
            title: liveWo.problemSummary || liveWo.assetName,
            location: liveWo.facilityAddress,
            status: liveWo.status,
          }
        : tech.activeWorkOrderCode
        ? {
            id: tech.activeWorkOrderId || tech.activeWorkOrderCode,
            code: tech.activeWorkOrderCode,
            title: "Active Site Assignment",
            location: resolvedZone,
            status: tech.status,
          }
        : tech.status === "ON_JOB" || tech.status === "TRAVELLING" || tech.activeJobCount > 0
        ? {
            id: `wo-active-${tech.id}`,
            code: `WO-${tech.employeeId.replace(/[^A-Z0-9]/gi, "").slice(-4) || "3000"}`,
            title: "Active Site Assignment",
            location: tech.currentArea || resolvedZone,
            status: tech.status,
          }
        : null;

      poolItems.push({
        id: tech.id,
        userId: null,
        name: tech.name,
        zone: resolvedZone,
        trades,
        status: liveWo ? (liveWo.status === "TRAVELLING" ? "TRAVELLING" : "ON_JOB") : tech.status,
        rating: tech.rating ?? 4.7,
        activeWorkOrder,
      });
    }

    const normalizedZoneFilter = cleanZone
      ? extractZoneFromAddress(cleanZone, cleanZone) || cleanZone
      : null;

    const filtered = poolItems.filter((item) => {
      if (normalizedZoneFilter) {
        const itemZoneNorm = extractZoneFromAddress(item.zone, item.zone) || item.zone;
        if (itemZoneNorm.toLowerCase() !== normalizedZoneFilter.toLowerCase()) {
          return false;
        }
      }
      if (cleanTrade) {
        const matchesTrade = item.trades.some(
          (t) => t.toLowerCase() === cleanTrade.toLowerCase()
        );
        if (!matchesTrade) return false;
      }
      return true;
    });

    const available: TechnicianAvailabilityItem[] = [];
    const busy: TechnicianAvailabilityItem[] = [];
    const onLeave: TechnicianAvailabilityItem[] = [];

    for (const item of filtered) {
      const st = String(item.status).toUpperCase();
      if (st === "ON_LEAVE" || st === "OFF_DUTY" || st === "UNAVAILABLE" || st === "BREAK") {
        onLeave.push(item);
      } else if (st === "ON_JOB" || st === "TRAVELLING" || st === "BUSY" || item.activeWorkOrder) {
        busy.push(item);
      } else {
        available.push(item);
      }
    }

    const zones = Array.from(
      new Set<string>([...LIVE_AVAILABILITY_ZONES, ...SERVICE_ZONES.map((z) => z.name)])
    );

    return {
      success: true,
      data: {
        zone: normalizedZoneFilter,
        trade: cleanTrade ?? null,
        zones,
        summary: {
          totalCount: available.length + busy.length + onLeave.length,
          availableCount: available.length,
          busyCount: busy.length,
          onLeaveCount: onLeave.length,
        },
        recommendedTechnicianId: available[0]?.id ?? null,
        available,
        busy,
        onLeave,
      },
      isOffline: true,
      message: "[Local Preview] Deterministic Mirpur 1 / Mirpur 2 zone availability active.",
      timestamp: new Date().toISOString(),
    };
  },

  /**
   * Arithmetic Matching Engine: Computes ranked eligible technicians for a work order.
   * Hard constraints:
   * 1. Must possess at least one skill in target trade (primary or secondary)
   * 2. Must possess an active, non-expired verified certification in trade
   * 3. Must not be UNAVAILABLE, ON_LEAVE, or OFF_DUTY
   * 4. Must not exceed maximum active concurrent jobs (< 3 jobs)
   *
   * Transparent Tiering:
   * - TIER_1_PREFERRED: Trade certified, active license, 0 active jobs (standby)
   * - TIER_2_ELIGIBLE: Trade certified, active license, currently has 1-2 active jobs
   * - INELIGIBLE: Disqualified by hard constraints (filtered out)
   */
  async getMatchingTechnicians(workOrderId: string): Promise<DispatcherApiResponse<TechnicianRecommendation[]>> {
    try {
      const res = await api.get(`/dispatch/match/${workOrderId}`);
      const items = unwrapArrayResponse<any>(res.data?.candidates ?? res.data);
      if (items !== null) {
        return {
          success: true,
          data: items.map((c) => normalizeCandidate(c)),
          isOffline: false,
          timestamp: new Date().toISOString(),
        };
      }
      throw new DispatcherApiError("Malformed response: expected array of recommendations from server", {
        isMalformedResponse: true,
      });
    } catch (err: any) {
      if (err instanceof DispatcherApiError) throw err;
      handleDispatcherHttpError(err, { resourceId: workOrderId, actionName: "getMatchingTechnicians" });
    }

    const order = getLocalWorkOrders().find((w) => w.id === workOrderId);
    if (!order) {
      throw new DispatcherApiError(`Work order ${workOrderId} not found in local baseline.`, {
        status: 404,
        isResourceNotFound: true,
      });
    }

    const recommendations: TechnicianRecommendation[] = [];
    const localTechnicians = getLocalTechnicians();

    for (const tech of localTechnicians) {
      // Hard check 1: Status exclusion (off duty, on leave, unavailable)
      if (tech.status === "UNAVAILABLE" || tech.status === "ON_LEAVE" || tech.status === "OFF_DUTY") {
        continue;
      }

      // Hard check 2: Overloaded technician exclusion (max concurrent active jobs is 2)
      if (tech.activeJobCount >= 3) {
        continue;
      }

      // Hard check 3: Trade skill constraint (primary or secondary trade competency)
      const hasSkill = tech.skills.some((s) => s.category === order.category);
      if (!hasSkill) {
        continue;
      }

      // Hard check 4: License verification and expiry constraint
      // Must have at least one verified AND unexpired certification
      const activeVerifiedCerts = tech.certifications.filter((c) => {
        if (!c.verified) return false;
        if (!c.expiryDate) return true; // Indefinite valid license
        const exp = new Date(c.expiryDate);
        return !isNaN(exp.getTime()) && exp.getTime() >= Date.now();
      });

      if (activeVerifiedCerts.length === 0) {
        continue; // Hard constraint: No active, verified license
      }

      const isStandby = tech.status === "AVAILABLE" && tech.activeJobCount === 0;

      // Proximity / branch affinity
      const facilityLower = order.facilityAddress.toLowerCase();
      const branchLower = tech.branch.toLowerCase();
      const branchMatched =
        (facilityLower.includes("epz") && branchLower.includes("epz")) ||
        (facilityLower.includes("gazipur") && branchLower.includes("gazipur")) ||
        (facilityLower.includes("tejgaon") && branchLower.includes("tejgaon")) ||
        (facilityLower.includes("uttara") && branchLower.includes("uttara")) ||
        ((facilityLower.includes("rupganj") || facilityLower.includes("narsingdi")) && branchLower.includes("epz"));

      // Arithmetic Score Calculation (Deterministic Heuristic)
      let score = 50; // Trade skill matched
      score += 25; // Verified active license
      if (isStandby) {
        score += 15;
      } else if (tech.activeJobCount === 1) {
        score += 10;
      } else if (tech.activeJobCount === 2) {
        score += 5;
      }

      let eta = 28;
      if (branchMatched && isStandby) {
        score += 10;
        eta = 15;
      } else if (branchMatched) {
        score += 10;
        eta = 22;
      } else if (isStandby) {
        eta = 25;
      } else {
        eta = 35;
      }

      score = Math.min(100, Math.max(0, score));

      const recommendationTier: "TIER_1_PREFERRED" | "TIER_2_ELIGIBLE" =
        isStandby ? "TIER_1_PREFERRED" : "TIER_2_ELIGIBLE";

      const tierBadge = recommendationTier === "TIER_1_PREFERRED" ? "Tier 1: Preferred" : "Tier 2: Eligible";
      const explanation = `${tierBadge} — Verified: ${activeVerifiedCerts.map((c) => c.name).join(", ")}. ${
        isStandby ? "Standby (0 active jobs)" : `Active with ${tech.activeJobCount} in-flight job(s)`
      }. Location: ${branchMatched ? "Local branch match" : "Cross-zone dispatch"} (~${eta}m ETA).`;

      recommendations.push({
        technicianId: tech.id,
        technicianName: tech.name,
        employeeId: tech.employeeId,
        designation: tech.designation,
        category: order.category,
        branch: tech.branch,
        status: tech.status,
        etaMinutes: eta,
        matchScore: score,
        recommendationTier,
        eligibilityFactors: {
          tradeMatched: true,
          licenseVerifiedAndActive: true,
          standbyAvailable: isStandby,
          branchMatched,
        },
        skills: tech.skills.filter((s) => s.category === order.category).map((s) => s.name),
        certifications: activeVerifiedCerts.map((c) => c.name),
        explanation,
        isEligible: true,
        activeJobCount: tech.activeJobCount,
      });
    }

    // Rank descending by match score
    recommendations.sort((a, b) => b.matchScore - a.matchScore);

    return {
      success: true,
      data: recommendations,
      isOffline: true,
      message: "[Local Preview] Ranked via transparent arithmetic matching engine.",
      timestamp: new Date().toISOString(),
    };
  },

  /**
   * Human Dispatcher final assignment confirmation (AI is strictly advisory)
   */
  async assignTechnician(dto: AssignTechnicianDTO): Promise<DispatcherApiResponse<WorkOrder>> {
    try {
      const res = await api.patch(`/work-orders/${dto.workOrderId}/assign`, dto);
      const workOrderData = res.data?.data ?? res.data?.workOrder;
      if (workOrderData && typeof workOrderData === "object") {
        return {
          success: true,
          data: normalizeWorkOrder(workOrderData),
          isOffline: false,
          timestamp: new Date().toISOString(),
        };
      }
      throw new DispatcherApiError("Malformed response: expected assigned work order object from server", {
        isMalformedResponse: true,
      });
    } catch (err: any) {
      if (err instanceof DispatcherApiError) throw err;
      handleDispatcherHttpError(err, { resourceId: dto.workOrderId, actionName: "assignTechnician" });
    }

    // Atomic local validation before modifying state
    const localWorkOrders = getLocalWorkOrders();
    const order = localWorkOrders.find((w) => w.id === dto.workOrderId);
    if (!order) {
      throw new DispatcherApiError(`Work order ${dto.workOrderId} not found in local baseline.`, {
        status: 404,
        isResourceNotFound: true,
      });
    }

    // Duplicate assignment prevention: cannot assign if already ASSIGNED or in-flight
    if (order.status !== "UNASSIGNED") {
      throw new DispatcherApiError(
        `Cannot assign technician to work order ${order.id} with status "${order.status}". Work order must be UNASSIGNED.`,
        { code: "INVALID_STATUS" }
      );
    }

    const localTechnicians = getLocalTechnicians();
    const tech = localTechnicians.find((t) => t.id === dto.technicianId);
    const mirpurPoolTech = !tech
      ? MIRPUR_ZONE_AVAILABILITY_POOL.find((t) => t.id === dto.technicianId)
      : undefined;

    if (!tech && !mirpurPoolTech) {
      throw new DispatcherApiError(`Technician ${dto.technicianId} not found in local baseline.`, {
        status: 404,
        isResourceNotFound: true,
      });
    }

    if (mirpurPoolTech) {
      const alreadyAssignedWo = localWorkOrders.find(
        (w) =>
          w.assignedTechnicianId === mirpurPoolTech.id &&
          w.status !== "COMPLETED" &&
          w.status !== "CANCELLED"
      );
      if (mirpurPoolTech.activeWorkOrder || alreadyAssignedWo) {
        const busyCode = alreadyAssignedWo
          ? formatWorkOrderCode(alreadyAssignedWo)
          : mirpurPoolTech.activeWorkOrder?.code || "active job";
        throw new DispatcherApiError(
          `Cannot dispatch ${mirpurPoolTech.name}: technician is currently busy on ${busyCode}.`,
          { status: 409, code: "TECHNICIAN_BUSY" }
        );
      }

      order.status = "ASSIGNED";
      order.assignedTechnicianId = mirpurPoolTech.id;
      order.assignedTechnicianName = mirpurPoolTech.name;
      if (dto.dispatcherNotes) {
        order.workNotes = order.workNotes
          ? `${order.workNotes} | Dispatch: ${dto.dispatcherNotes}`
          : dto.dispatcherNotes;
      }

      setLocalWorkOrders(localWorkOrders);

      const localEvents = getLocalEvents();
      localEvents.unshift({
        id: `EVT-D-${Date.now()}`,
        timestamp: new Date().toISOString(),
        action: "TECH_DISPATCHED",
        actorName: "Tania Akter (Dispatcher)",
        targetId: order.id,
        summary: `Assigned technician ${mirpurPoolTech.name} (${mirpurPoolTech.zone}) to ${order.id} (${order.customerName}).`,
        severity: "INFO",
      });
      setLocalEvents(localEvents);

      return {
        success: true,
        data: order,
        isOffline: true,
        message: `[Local Demonstration Session] Technician ${mirpurPoolTech.name} assigned to ${order.id} locally.`,
        timestamp: new Date().toISOString(),
      };
    }

    // Overload safeguard: technician cannot take a 4th job
    if (tech!.activeJobCount >= 3) {
      throw new DispatcherApiError(
        `Cannot dispatch ${tech!.name}: technician has ${tech!.activeJobCount} active jobs and is overloaded (maximum is 2).`,
        { code: "TECHNICIAN_OVERLOADED" }
      );
    }

    // Update work order state atomically
    order.status = "ASSIGNED";
    order.assignedTechnicianId = tech!.id;
    order.assignedTechnicianName = `${tech!.name} (${tech!.designation})`;
    if (dto.dispatcherNotes) {
      order.workNotes = order.workNotes ? `${order.workNotes} | Dispatch: ${dto.dispatcherNotes}` : dto.dispatcherNotes;
    }

    // Reconcile technician workload and operational status
    reconcileTechnicianOperationalStatus(tech!, localWorkOrders);

    setLocalWorkOrders(localWorkOrders);
    setLocalTechnicians(localTechnicians);

    // Record audit event
    const localEvents = getLocalEvents();
    localEvents.unshift({
      id: `EVT-D-${Date.now()}`,
      timestamp: new Date().toISOString(),
      action: "TECH_DISPATCHED",
      actorName: "Tania Akter (Dispatcher)",
      targetId: order.id,
      summary: `Assigned technician ${tech!.name} to ${order.id} (${order.customerName}).`,
      severity: "INFO",
    });
    setLocalEvents(localEvents);

    return {
      success: true,
      data: order,
      isOffline: true,
      message: `[Local Demonstration Session] Technician ${tech!.name} assigned to ${order.id} locally. (Simulation only; real technician not notified).`,
      timestamp: new Date().toISOString(),
    };
  },

  /**
   * Update work order operational lifecycle status with linear validation guard
   */
  async updateWorkOrderStatus(
    id: string,
    status: WorkOrder["status"],
    notes?: string
  ): Promise<DispatcherApiResponse<WorkOrder>> {
    // 1. Lifecycle transition validation guard - reject invalid transitions BEFORE calling network
    const localWorkOrders = getLocalWorkOrders();
    const localOrder = localWorkOrders.find((w) => w.id === id);
    if (localOrder) {
      const allowedTransitions = VALID_WORK_ORDER_TRANSITIONS[localOrder.status] || [];
      if (!allowedTransitions.includes(status)) {
        throw new DispatcherApiError(
          `Invalid status transition: Cannot transition Work Order ${localOrder.id} from "${localOrder.status}" to "${status}". Allowed transitions are: [${
            allowedTransitions.length ? allowedTransitions.join(", ") : "none (terminal state)"
          }].`,
          { code: "INVALID_TRANSITION" }
        );
      }
    }

    try {
      const res = await api.patch(`/work-orders/${id}/status`, { status, notes });
      const workOrderData = res.data?.data ?? res.data?.workOrder;
      if (workOrderData && typeof workOrderData === "object") {
        return {
          success: true,
          data: normalizeWorkOrder(workOrderData),
          isOffline: false,
          timestamp: new Date().toISOString(),
        };
      }
      throw new DispatcherApiError("Malformed response: expected updated work order from server", {
        isMalformedResponse: true,
      });
    } catch (err: any) {
      if (err instanceof DispatcherApiError) throw err;
      handleDispatcherHttpError(err, { resourceId: id, actionName: "updateWorkOrderStatus" });
    }

    if (!localOrder) {
      throw new DispatcherApiError(`Work order ${id} not found in local baseline.`, {
        status: 404,
        isResourceNotFound: true,
      });
    }

    const previousStatus = localOrder.status;
    localOrder.status = status;
    if (status === "TRAVELLING" && !localOrder.startedAt) {
      localOrder.startedAt = new Date().toISOString();
    }
    if (status === "COMPLETED") {
      localOrder.completedAt = new Date().toISOString();
      // Free technician
      if (localOrder.assignedTechnicianId) {
        const localTechnicians = getLocalTechnicians();
        const tech = localTechnicians.find((t) => t.id === localOrder.assignedTechnicianId);
        if (tech && tech.activeJobCount > 0) {
          tech.activeJobCount -= 1;
          if (tech.activeJobCount === 0) tech.status = "AVAILABLE";
        }
        setLocalTechnicians(localTechnicians);
      }

      // Generate invoice in operational store using deterministic plan billing rules
      const bill = calculateWorkOrderInvoiceTotal({
        coveragePlan: localOrder.coveragePlan,
        extraPartsCost: localOrder.completionReport?.extraPartsCost,
      });
      if (bill.totalAmount > 0) {
        const invoices = operationalStore.getInvoices();
        const invoiceId = `INV-${4100 + invoices.length + 1}`;
        const items = buildWorkOrderInvoiceItems(invoiceId, {
          technicianFee: bill.technicianFee,
          extraPartsCost: bill.extraPartsCost,
          extraPartsDescription:
            localOrder.completionReport?.extraPartsDescription ||
            localOrder.completionReport?.materialsUsed,
        });
        const newInvoice = {
          id: invoiceId,
          invoiceCode: invoiceId,
          workOrderId: localOrder.id,
          workOrderCode: formatWorkOrderCode(localOrder),
          customerId: "cust-epz-01",
          customerName: localOrder.customerName,
          assetName: localOrder.assetName,
          billingDate: new Date().toISOString().split("T")[0],
          dueDate: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
          status: "UNPAID" as const,
          items,
          subtotal: bill.totalAmount,
          taxRate: 0,
          taxAmount: 0,
          totalAmount: bill.totalAmount,
          visitFee: bill.technicianFee || undefined,
          extraPartsCost: bill.extraPartsCost || undefined,
          extraPartsDescription:
            localOrder.completionReport?.extraPartsDescription ||
            localOrder.completionReport?.materialsUsed ||
            undefined,
        };
        operationalStore.setInvoices([newInvoice, ...invoices]);
      }
    }

    if (notes) {
      localOrder.workNotes = localOrder.workNotes ? `${localOrder.workNotes} | ${notes}` : notes;
    }

    setLocalWorkOrders(localWorkOrders);

    const localEvents = getLocalEvents();
    localEvents.unshift({
      id: `EVT-D-${Date.now()}`,
      timestamp: new Date().toISOString(),
      action: "STATUS_CHANGED",
      actorName: "Tania Akter (Dispatcher)",
      targetId: localOrder.id,
      summary: `Work Order ${localOrder.id} status transitioned from ${previousStatus} to ${status}.`,
      severity: "INFO",
    });
    setLocalEvents(localEvents);

    return {
      success: true,
      data: localOrder,
      isOffline: true,
      message: `[Local Demonstration Session] Work Order ${localOrder.id} transitioned to ${status} locally.`,
      timestamp: new Date().toISOString(),
    };
  },

  /**
   * Fetch recent dispatch activity events
   */
  async getDispatchEvents(): Promise<DispatcherApiResponse<DispatchEventLog[]>> {
    try {
      const res = await api.get("/dispatcher/events");
      const items = unwrapArrayResponse<DispatchEventLog>(res.data);
      if (items !== null) {
        return {
          success: true,
          data: filterAuditNoise(items),
          isOffline: false,
          timestamp: new Date().toISOString(),
        };
      }
      throw new DispatcherApiError("Malformed response: expected array of events from server", {
        isMalformedResponse: true,
      });
    } catch (err: any) {
      if (err instanceof DispatcherApiError) throw err;
      handleDispatcherHttpError(err, { isCollectionQuery: true, actionName: "getDispatchEvents" });
    }

    return {
      success: true,
      data: filterAuditNoise([...getLocalEvents()]),
      isOffline: true,
      timestamp: new Date().toISOString(),
    };
  },

  /**
   * Dispatcher reviews and formally approves technician completion report.
   * Finalizes Work Order to COMPLETED and generates customer invoice.
   */
  async approveCompletionReport(
    workOrderId: string,
    optionsOrDispatcherName:
      | string
      | {
          dispatcherName?: string;
          extraPartsDescription?: string;
          extraPartsCost?: number;
          laborFee?: number;
          noteForCustomer?: string;
        } = "Tania Akter (Dispatcher)"
  ): Promise<DispatcherApiResponse<WorkOrder>> {
    const opts =
      typeof optionsOrDispatcherName === "string"
        ? { dispatcherName: optionsOrDispatcherName }
        : optionsOrDispatcherName || {};
    const dispatcherName = opts.dispatcherName || "Tania Akter (Dispatcher)";

    try {
      const payload: Record<string, any> = {};
      if (opts.extraPartsDescription) {
        payload.extraPartsDescription = opts.extraPartsDescription;
      }
      if (typeof opts.extraPartsCost === "number" && !Number.isNaN(opts.extraPartsCost)) {
        payload.extraPartsCost = opts.extraPartsCost;
      }
      if (typeof opts.laborFee === "number" && !Number.isNaN(opts.laborFee)) {
        payload.laborFee = opts.laborFee;
      }
      if (opts.noteForCustomer) {
        payload.noteForCustomer = opts.noteForCustomer;
        payload.dispatcherNote = opts.noteForCustomer;
      }
      const res = await api.post(`/work-orders/${workOrderId}/sign-off`, payload);
      const workOrderData = res.data?.workOrder ?? res.data?.data;
      if (workOrderData && typeof workOrderData === "object") {
        return {
          success: true,
          data: normalizeWorkOrder(workOrderData),
          isOffline: false,
          timestamp: new Date().toISOString(),
        };
      }
      throw new DispatcherApiError("Malformed response: expected signed-off work order from server", {
        isMalformedResponse: true,
      });
    } catch (err: any) {
      if (err instanceof DispatcherApiError) throw err;
      handleDispatcherHttpError(err, { resourceId: workOrderId, actionName: "approveCompletionReport" });
    }

    const localWorkOrders = getLocalWorkOrders();
    const order = localWorkOrders.find((w) => w.id === workOrderId);
    if (!order) {
      throw new DispatcherApiError(`Work Order ${workOrderId} not found.`, { status: 404 });
    }

    order.status = "COMPLETED";
    order.completedAt = new Date().toISOString();
    if (!order.completionReport) {
      order.completionReport = {
        completedAt: new Date().toISOString(),
        notes: "Work completed and verified on site.",
        technicianName: order.assignedTechnicianName || "Assigned Technician",
      };
    }

    if (opts.extraPartsDescription) {
      order.completionReport.materialsUsed = opts.extraPartsDescription;
      order.completionReport.extraPartsDescription = opts.extraPartsDescription;
    }
    if (typeof opts.extraPartsCost === "number" && !Number.isNaN(opts.extraPartsCost)) {
      order.completionReport.extraPartsCost = opts.extraPartsCost;
    }
    if (opts.noteForCustomer) {
      order.completionReport.noteForCustomer = opts.noteForCustomer;
      order.completionReport.dispatcherNote = opts.noteForCustomer;
    }

    order.completionReport.dispatcherApproved = true;
    order.completionReport.dispatcherApprovedAt = new Date().toISOString();
    order.completionReport.dispatcherApprovedBy = dispatcherName;
    order.completionReport.correctionRequested = false;

    // Free technician
    if (order.assignedTechnicianId) {
      const localTechnicians = getLocalTechnicians();
      const tech = localTechnicians.find((t) => t.id === order.assignedTechnicianId);
      if (tech) {
        reconcileTechnicianOperationalStatus(tech, localWorkOrders);
        setLocalTechnicians(localTechnicians);
      }
    }

    // Update customer service request if linked
    const requests = operationalStore.getRequests();
    const req = requests.find((r) => r.id === order.requestId);
    if (req) {
      req.status = "RESOLVED";
      operationalStore.setRequests([...requests]);
    }

    // Generate invoice in operational store using deterministic plan billing rules
    const bill = calculateWorkOrderInvoiceTotal({
      coveragePlan: order.coveragePlan,
      extraPartsCost: opts.extraPartsCost ?? order.completionReport?.extraPartsCost,
      laborFee: opts.laborFee,
    });
    if (bill.totalAmount > 0) {
      const invoices = operationalStore.getInvoices();
      const invoiceId = `INV-${4100 + invoices.length + 1}`;
      const items = buildWorkOrderInvoiceItems(invoiceId, {
        technicianFee: bill.technicianFee,
        extraPartsCost: bill.extraPartsCost,
        extraPartsDescription:
          opts.extraPartsDescription ||
          order.completionReport?.extraPartsDescription ||
          order.completionReport?.materialsUsed,
      });
      const newInvoice = {
        id: invoiceId,
        invoiceCode: invoiceId,
        workOrderId: order.id,
        workOrderCode: formatWorkOrderCode(order),
        customerId: "cust-epz-01",
        customerName: order.customerName,
        assetName: order.assetName,
        billingDate: new Date().toISOString().split("T")[0],
        dueDate: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
        status: "UNPAID" as const,
        items,
        subtotal: bill.totalAmount,
        taxRate: 0,
        taxAmount: 0,
        totalAmount: bill.totalAmount,
        visitFee: bill.technicianFee || undefined,
        extraPartsCost: bill.extraPartsCost || undefined,
        extraPartsDescription:
          opts.extraPartsDescription ||
          order.completionReport?.extraPartsDescription ||
          order.completionReport?.materialsUsed ||
          undefined,
      };
      operationalStore.setInvoices([newInvoice, ...invoices]);
    }
    setLocalWorkOrders(localWorkOrders);

    // Notify Customer
    notificationService.addNotification({
      role: "CUSTOMER",
      userId: "cust-epz-01",
      title: "Work Order Completed & Approved",
      message: `Work Order ${order.id} (${order.assetName}) has been completed and approved by Dispatcher. Review report and confirm satisfaction.`,
      type: "success",
      link: "/customer",
      actionLabel: "View Report & Rate",
    });

    // Notify Technician
    notificationService.addNotification({
      role: "TECHNICIAN",
      title: "Completion Report Approved",
      message: `Your completion report for Work Order ${order.id} was reviewed and approved by ${dispatcherName}.`,
      type: "success",
      link: "/technician/jobs",
    });

    // Add dispatch event log
    const localEvents = getLocalEvents();
    localEvents.unshift({
      id: `EVT-D-${Date.now()}`,
      timestamp: new Date().toISOString(),
      action: "STATUS_CHANGED",
      actorName: dispatcherName,
      targetId: order.id,
      summary: `Work Order ${order.id} completion report approved by ${dispatcherName}. Marked as COMPLETED.`,
      severity: "INFO",
    });
    setLocalEvents(localEvents);

    return {
      success: true,
      data: order,
      isOffline: true,
      message: `[Local Preview] Work Order ${order.id} approved and finalized as COMPLETED.`,
      timestamp: new Date().toISOString(),
    };
  },

  /**
   * Dispatcher requests correction on technician completion report with reason.
   */
  async requestCompletionCorrection(
    workOrderId: string,
    reason: string,
    dispatcherName: string = "Tania Akter (Dispatcher)"
  ): Promise<DispatcherApiResponse<WorkOrder>> {
    try {
      const res = await api.patch(`/work-orders/${workOrderId}/status`, {
        status: "ON_SITE",
        reason,
      });
      const workOrderData = res.data?.workOrder ?? res.data?.data;
      if (workOrderData && typeof workOrderData === "object") {
        return {
          success: true,
          data: normalizeWorkOrder(workOrderData),
          isOffline: false,
          timestamp: new Date().toISOString(),
        };
      }
      throw new DispatcherApiError("Malformed response: expected updated work order from server", {
        isMalformedResponse: true,
      });
    } catch (err: any) {
      if (err instanceof DispatcherApiError) throw err;
      handleDispatcherHttpError(err, { resourceId: workOrderId, actionName: "requestCompletionCorrection" });
    }

    const localWorkOrders = getLocalWorkOrders();
    const order = localWorkOrders.find((w) => w.id === workOrderId);
    if (!order) {
      throw new DispatcherApiError(`Work Order ${workOrderId} not found.`, { status: 404 });
    }

    order.status = "ON_SITE"; // Returns to ON_SITE for technician correction
    if (order.completionReport) {
      order.completionReport.correctionRequested = true;
      order.completionReport.correctionReason = reason;
      order.completionReport.dispatcherApproved = false;
    }

    setLocalWorkOrders(localWorkOrders);

    // Notify Technician
    notificationService.addNotification({
      role: "TECHNICIAN",
      title: "Report Correction Requested",
      message: `Dispatcher ${dispatcherName} requested correction for Work Order ${order.id}: "${reason}".`,
      type: "warning",
      link: "/technician/jobs",
      actionLabel: "Edit Report",
    });

    const localEvents = getLocalEvents();
    localEvents.unshift({
      id: `EVT-D-${Date.now()}`,
      timestamp: new Date().toISOString(),
      action: "STATUS_CHANGED",
      actorName: dispatcherName,
      targetId: order.id,
      summary: `Correction requested for Work Order ${order.id}: ${reason}`,
      severity: "WARNING",
    });
    setLocalEvents(localEvents);

    return {
      success: true,
      data: order,
      isOffline: true,
      message: `[Local Preview] Correction requested for Work Order ${order.id}.`,
      timestamp: new Date().toISOString(),
    };
  },

  /**
   * Reset demonstration state (useful for test runs)
   */
  resetDemonstrationState() {
    operationalStore.reset();
  },
};
