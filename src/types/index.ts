// Shared TypeScript definitions for VoltOps
// Single source of truth across all forms, tables, dashboards, and API clients.

// ── 1. User Roles & Authentication ───────────────────────────────────────
export type Role = "ADMIN" | "DISPATCHER" | "TECHNICIAN" | "CUSTOMER";

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  initials?: string;
  company?: string;
  avatarUrl?: string;
}

export interface LoginResponse {
  token: string;
  user: AuthUser;
}

// ── 2. Canonical 7 Service Categories (Strict Standard across VoltOps) ───
export const CANONICAL_SERVICE_CATEGORIES = [
  "Electrical and power systems",
  "AC, HVAC, and cooling",
  "CCTV and security",
  "Internet, networking, and hardware",
  "IT and software support",
  "Plumbing and water systems",
  "Facility maintenance",
] as const;

export type ServiceCategory = (typeof CANONICAL_SERVICE_CATEGORIES)[number];

// ── 3. Priorities & Urgency Levels ───────────────────────────────────────
// Request urgency describes operational impact and failure severity.
// Guaranteed physical technician arrival times are strictly governed by Coverage Plans.
export type PriorityLevel = "URGENT" | "HIGH" | "MEDIUM" | "LOW";

export interface PriorityInfo {
  level: PriorityLevel;
  label: string;
  impactDescription: string;
  badgeColorClass: string;
}

export * from "./coverage";

// ── 4. Service Requests (Customer -> Dispatcher) ──────────────────────────
export type RequestStatus = "NEW" | "REVIEWING" | "CONVERTED" | "RESOLVED" | "CANCELLED";

export interface ServiceRequest {
  id: string; // e.g. "SR-001" or "SR-1024" or CUID from backend
  requestNumber?: string;
  trackingNumber?: string;
  customerId: string;
  customerName: string;
  facilityAddress: string;
  zone?: string;
  contactPhone?: string;
  category: ServiceCategory;
  assetName: string; // e.g. "Generator G-01", "Transformer T-04"
  problemTitle: string;
  problemDescription: string;
  priority: PriorityLevel;
  status: RequestStatus;
  submittedAt: string; // ISO 8601
  preferredDateTime?: string;
  coveragePlan?: "8hr" | "247-standard" | "247-priority" | "custom";
  slaRemainingMinutes?: number | null;
  workOrderId?: string;
}

// ── 5. Work Orders (Dispatcher -> Technician) ─────────────────────────────
export type WorkOrderStatus =
  | "UNASSIGNED"
  | "ASSIGNED"
  | "TRAVELLING"
  | "ON_SITE"
  | "WORK_COMPLETED_AWAITING_CONFIRMATION"
  | "COMPLETED"
  | "CANCELLED";

export interface WorkOrderCompletionReport {
  completedAt: string;
  notes: string;
  materialsUsed?: string;
  partsUsed?: string;
  extraPartsDescription?: string;
  extraPartsCost?: number;
  noteForCustomer?: string;
  dispatcherNote?: string;
  workPerformed?: string;
  diagnosis?: string;
  technicianId?: string;
  technicianName: string;
  confirmedByCustomer?: boolean;
  confirmedAt?: string;
  dispatcherApproved?: boolean;
  dispatcherApprovedAt?: string;
  dispatcherApprovedBy?: string;
  correctionRequested?: boolean;
  correctionReason?: string;
}

export interface DispatcherContactSummary {
  id: string | null;
  name: string;
  role: "DISPATCHER";
  phone: string;
  email: string;
  channel: "ASSIGNED_DISPATCHER" | "DISPATCH_DESK";
}

export interface WorkOrder {
  id: string; // e.g. "WO-1024" or "WO-2048" or CUID from backend
  orderNumber?: string;
  requestId: string;
  customerName: string;
  customerPhone?: string;
  facilityAddress: string;
  zone?: string;
  category: ServiceCategory;
  assetName: string;
  problemSummary: string;
  priority: PriorityLevel;
  status: WorkOrderStatus;
  assignedTechnicianId?: string;
  assignedTechnicianName?: string;
  assignedTechnicianStatus?: string;
  dispatcher?: DispatcherContactSummary;
  coveragePlan?: "8hr" | "247-standard" | "247-priority" | "custom";
  slaDeadline?: string | null; // ISO 8601 or null for plans without a guaranteed physical arrival SLA
  createdAt: string;
  startedAt?: string;
  completedAt?: string;
  workNotes?: string;
  completionReport?: WorkOrderCompletionReport;
  dispatcherApproved?: boolean;
  dispatcherApprovedAt?: string;
  dispatcherApprovedBy?: string;
}

// ── 6. Technicians & Skills ───────────────────────────────────────────────
export type TechnicianStatus = "AVAILABLE" | "ON_JOB" | "TRAVELLING" | "BREAK" | "OFF_DUTY" | "ON_LEAVE" | "UNAVAILABLE";

export interface TechnicianSkill {
  id: string;
  name: string;
  category: ServiceCategory;
}

export interface TechnicianCertification {
  id: string;
  name: string;
  issuedBy: string;
  expiryDate: string;
  verified: boolean;
}

export interface TechnicianProfile {
  id: string;
  employeeId: string;
  name: string;
  email: string;
  phone: string;
  branch: string;
  zone?: string;
  designation: string;
  status: TechnicianStatus;
  currentArea?: string;
  skills: TechnicianSkill[];
  certifications: TechnicianCertification[];
  activeJobCount: number;
  activeWorkOrderId?: string | null;
  activeWorkOrderCode?: string | null;
  rating?: number | null;
  matchScore?: number; // 0..100 computed by Matching Engine
  matchReason?: string; // Plain English generated explanation
}

// ── 7. Customers & Assets ─────────────────────────────────────────────────
export interface CustomerAsset {
  id: string;
  name: string;
  tagNumber: string;
  category: ServiceCategory;
  location: string;
  installedDate?: string;
  lastServiceDate?: string;
  status: "OPERATIONAL" | "NEEDS_SERVICE" | "OUT_OF_ORDER";
}

export interface CustomerProfile {
  id: string;
  companyName: string;
  contactPerson: string;
  email: string;
  phone: string;
  address: string;
  coveragePlan: "8hr" | "247-standard" | "247-priority" | "custom";
  assets: CustomerAsset[];
}

// ── 8. Invoices & Billing ─────────────────────────────────────────────────
// Payment confirmation requires external payment gateway webhook or banking settlement.
export type InvoiceStatus = "PAYMENT_DUE" | "PAYMENT_PENDING" | "PAID" | "UNPAID" | "CANCELLED";

export type CoveragePlanId = "8hr" | "247-standard" | "247-priority" | "custom";

export interface InvoiceLineItem {
  id: string;
  description: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
}

export interface Invoice {
  id: string; // e.g. "INV-4091"
  workOrderId: string;
  customerId: string;
  customerName: string;
  assetName: string;
  billingDate: string;
  dueDate: string;
  status: InvoiceStatus;
  items: InvoiceLineItem[];
  subtotal: number;
  taxRate: number; // e.g. 0.05
  taxAmount: number;
  totalAmount: number;
  invoiceCode?: string;
  workOrderCode?: string;
  visitFee?: number;
  extraPartsCost?: number;
  extraPartsDescription?: string;
  paymentMethod?: string;
  payerReference?: string;
  transactionId?: string;
  paidAt?: string;
  paymentNotice?: string;
}

// ── 9. Coverage Subscription Purchases & Demonstration Receipts ───────────
export interface CustomerPurchase {
  purchaseId: string; // e.g. "PUR-819201"
  receiptId: string; // e.g. "REC-DEMO-819201"
  date: string; // ISO string
  customerId: string;
  customerName: string;
  company: string;
  facilityAddress: string;
  planId: CoveragePlanId;
  planName: string;
  includedVisits: number | null;
  arrivalSla: string;
  billingPeriod: "Monthly" | "Annual";
  amount: number; // Base in BDT
  vatAmount: number; // 5% VAT in BDT (0 for Pay-As-You-Go)
  totalAmount: number; // Total in BDT
  currency: "BDT";
  paymentMethod: "DEMO_PAYMENT" | "REAL_GATEWAY" | "DIRECT_ACTIVATION";
  paymentStatus: "DEMO_PAID" | "PENDING_INTEGRATION" | "ACTIVE_FREE" | "ACTIVATED";
  gatewayName?: string;
  transactionId?: string;
}

