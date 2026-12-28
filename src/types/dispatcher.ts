// Dispatcher Operations Module TypeScript Definitions
// Strictly aligned with AGENTS.md, canonical 7 trades, and Admin design contract.

import {
  ServiceCategory,
  PriorityLevel,
  RequestStatus,
  WorkOrderStatus,
  TechnicianStatus,
  ServiceRequest,
  WorkOrder,
  TechnicianProfile,
} from "./index";

export interface WorkOrderFilterParams {
  search?: string;
  status?: WorkOrderStatus | "ALL";
  category?: ServiceCategory | "ALL";
  priority?: PriorityLevel | "ALL";
  branch?: string;
}

export interface ServiceRequestFilterParams {
  search?: string;
  status?: RequestStatus | "ALL";
  category?: ServiceCategory | "ALL";
  priority?: PriorityLevel | "ALL";
}

export interface TechnicianRecommendation {
  technicianId: string;
  technicianName: string;
  employeeId: string;
  designation: string;
  category: ServiceCategory;
  branch: string;
  zone?: string;
  status: TechnicianStatus;
  etaMinutes: number;
  matchScore: number; // Deterministic heuristic score (0..100)
  recommendationTier: "TIER_1_PREFERRED" | "TIER_2_ELIGIBLE" | "INELIGIBLE";
  eligibilityFactors: {
    tradeMatched: boolean;
    licenseVerifiedAndActive: boolean;
    standbyAvailable: boolean;
    branchMatched: boolean;
  };
  skills: string[];
  certifications: string[];
  explanation: string;
  isEligible: boolean;
  isAvailable?: boolean;
  activeJobCount: number;
  activeWorkOrderCode?: string | null;
}

export interface TechnicianActiveWorkOrderSummary {
  id: string;
  code: string;
  title?: string | null;
  location?: string | null;
  status?: string | null;
}

export interface TechnicianAvailabilityItem {
  id: string;
  userId?: string | null;
  name: string;
  zone: string;
  trades: string[];
  status: TechnicianStatus | string;
  rating?: number | null;
  activeWorkOrder: TechnicianActiveWorkOrderSummary | null;
}

export interface TechnicianAvailabilitySummary {
  totalCount: number;
  availableCount: number;
  busyCount: number;
  onLeaveCount: number;
}

export interface TechnicianAvailabilityResponse {
  zone: string | null;
  trade: string | null;
  zones: string[];
  summary: TechnicianAvailabilitySummary;
  recommendedTechnicianId: string | null;
  available: TechnicianAvailabilityItem[];
  busy: TechnicianAvailabilityItem[];
  onLeave: TechnicianAvailabilityItem[];
}

export interface TechnicianAvailabilityQuery {
  zone?: string;
  trade?: string;
}

export interface CreateWorkOrderDTO {
  requestId: string;
  priority: PriorityLevel;
  slaDeadline?: string | null; // ISO 8601 or null if no physical arrival SLA
  coveragePlan?: "8hr" | "247-standard" | "247-priority" | "custom";
  notes?: string;
}

export interface AssignTechnicianDTO {
  workOrderId: string;
  technicianId: string;
  dispatcherNotes?: string;
}

export interface DispatcherMetrics {
  unassignedRequests: number;
  activeWorkOrders: number;
  techniciansOnDuty: number;
  urgentSlaWatch: number;
  slaComplianceRate?: number;
  totalCompletedToday: number;
  tradeCoverage: {
    category: ServiceCategory;
    availableCount: number;
    activeCount: number;
  }[];
}

export interface DispatcherApiResponse<T> {
  success: boolean;
  data: T;
  isOffline: boolean;
  message?: string;
  timestamp: string;
}

export interface DispatchEventLog {
  id: string;
  timestamp: string;
  createdAt?: string;
  action:
    | "REQUEST_REVIEWED"
    | "ORDER_CREATED"
    | "TECH_DISPATCHED"
    | "STATUS_CHANGED"
    | "CANCELLED"
    | string;
  type?: string;
  actorName?: string;
  actorRole?: string;
  targetLabel?: string | null;
  targetId?: string;
  targetEntity?: string;
  summary?: string;
  details?: string;
  severity: "INFO" | "WARNING" | "CRITICAL";
}
