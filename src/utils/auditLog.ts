// Shared Audit Log formatting, noise filtering, and field-resolution utilities
// Used by both /dispatcher/audit (DispatchAuditLog) and /admin/audit (AuditLog).

export interface AuditRecordLike {
  id?: string | null;
  timestamp?: string | null;
  createdAt?: string | null;
  action?: string | null;
  type?: string | null;
  severity?: string | null;
  category?: string | null;
  actorName?: string | null;
  actorRole?: string | null;
  actorIp?: string | null;
  targetLabel?: string | null;
  targetEntity?: string | null;
  targetName?: string | null;
  targetId?: string | null;
  summary?: string | null;
  details?: string | null;
  message?: string | null;
}

const ACTION_LABEL_MAP: Record<string, string> = {
  LEAVE_REQUEST_APPROVED: "Leave Approved",
  LEAVE_APPROVED: "Leave Approved",
  LEAVE_REQUEST_REJECTED: "Leave Rejected",
  LEAVE_REJECTED: "Leave Rejected",
  LEAVE_REQUEST_SUBMITTED: "Leave Requested",
  LEAVE_REQUEST_ESCALATED: "Leave Escalated",
  WORK_ORDER_ASSIGNED: "Work Order Assigned",
  WORK_ORDER_REASSIGNED: "Work Order Reassigned",
  WORK_ORDER_CREATED: "Order Created",
  ORDER_CREATED: "Order Created",
  WORK_ORDER_COMPLETED: "Completed",
  WORK_ORDER_CANCELLED: "Cancelled",
  CANCELLED: "Cancelled",
  WORK_ORDER_PRIORITY_CHANGED: "Priority Updated",
  TECH_DISPATCHED: "Assigned",
  STATUS_CHANGED: "Status Update",
  REQUEST_REVIEWED: "Reviewed",
  SERVICE_REQUEST_NEW: "New Request",
  SERVICE_REQUEST_CREATED: "New Request",
  REQUEST_CREATED: "New Request",
  SUBSCRIPTION_ACTIVATED: "Plan Activated",
  SUBSCRIPTION_ACTIVATED_PAYG: "Plan Activated",
  SUBSCRIPTION_UPDATED: "Plan Updated",
  PAYMENT_CONFIRMED: "Payment Confirmed",
  STAFF_REPORT_SUBMITTED: "Staff Report",
  TECHNICIAN_REPORT_SUBMITTED: "Technician Report",
  VERIFICATION_STATUS_CHANGED: "Credential Review",
  VERIFICATION_NEEDED: "Verification Needed",
  CREDENTIAL_EXPIRING: "Credential Expiring",
  EXTRA_PARTS_SUBMITTED: "Extra Parts Submitted",
  EXTRA_PARTS_APPROVED: "Extra Parts Approved",
  EXTRA_PARTS_REJECTED: "Extra Parts Rejected",
  EXTRA_PARTS_BILLED: "Extra Parts Billed",
  COMPLETION_REPORT_SUBMITTED: "Completion Submitted",
  COMPLETION_AWAITING_APPROVAL: "Completion Submitted",
  COMPLETION_APPROVED: "Completion Approved",
  COMPLETION_REJECTED: "Correction Requested",
  INVOICE_READY: "Invoice Ready",
  SLA_WARNING: "SLA Warning",
  SLA_BREACH: "SLA Breach",
  URGENT_ESCALATION: "Urgent Escalation",
  PAYMENT_ANOMALY: "Payment Alert",
  USER_CREATED: "User Created",
  USER_STATUS_CHANGED: "Account Status Updated",
  ROLE_CHANGED: "Role Updated",
  LOGIN_SUCCESS: "User Sign In",
  LOGIN_FAILED: "Failed Sign In",
};

/**
 * Safety guard: hide chat message notification noise from operational audit ledgers.
 */
export function isHiddenAuditNoise(record: AuditRecordLike | null | undefined): boolean {
  if (!record) return true;
  const action = String(record.action || "").trim().toUpperCase();
  const type = String(record.type || "").trim().toUpperCase();
  return action === "MESSAGE_RECEIVED" || type === "MESSAGE_RECEIVED";
}

export function filterAuditNoise<T extends AuditRecordLike>(records: T[]): T[] {
  return records.filter((item) => !isHiddenAuditNoise(item));
}

/**
 * Convert raw uppercase enum codes (e.g. LEAVE_REQUEST_APPROVED) into friendly labels.
 * Leaves already human-readable sentences untouched.
 */
export function formatAuditActionLabel(rawAction?: string | null): string {
  const value = String(rawAction || "").trim();
  if (!value) return "System Event";

  const upper = value.toUpperCase();
  if (ACTION_LABEL_MAP[upper]) {
    return ACTION_LABEL_MAP[upper];
  }

  if (/^[A-Z0-9_]+$/.test(value)) {
    return value
      .toLowerCase()
      .split("_")
      .filter(Boolean)
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(" ");
  }

  return value;
}

/**
 * Format timestamps into compact local format like "Dec 23, 12:22 AM".
 * Never returns raw ISO-8601 strings (e.g. 2026-12-22T18:23:13.694Z) in the UI.
 */
export function formatAuditTimestamp(raw?: string | null): string {
  const value = String(raw || "").trim();
  if (!value) return "Recent";

  const parsed = new Date(value);
  if (!Number.isNaN(parsed.getTime())) {
    const datePart = parsed.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    });
    const timePart = parsed.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
    return `${datePart}, ${timePart}`;
  }

  return value.replace(/\d{4}-\d{2}-\d{2}T[\d:.]+Z?/g, "").trim() || "Recent";
}

export function resolveAuditActor(record: AuditRecordLike): string {
  return String(record.actorName || "").trim();
}

const INTERNAL_TARGET_ENTITIES = new Set([
  "customersubscription",
  "servicerequest",
  "workorder",
  "notification",
]);

function isRawInternalId(value: string): boolean {
  if (!value) return false;
  if (value.startsWith("notification_")) return true;
  if (/^c[a-z0-9]{20,}$/i.test(value)) return true;
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) return true;
  return false;
}

/**
 * Resolve target display label.
 * When `targetLabel` is explicitly present (even if empty/null), honor it strictly
 * so missing targets are omitted rather than showing raw internal IDs.
 */
export function resolveAuditTarget(record: AuditRecordLike): string {
  if ("targetLabel" in record) {
    const label = String(record.targetLabel || "").trim();
    if (!label || INTERNAL_TARGET_ENTITIES.has(label.toLowerCase()) || isRawInternalId(label)) {
      return "";
    }
    return label;
  }
  const entity = String(record.targetEntity || record.targetName || "").trim();
  if (entity && !INTERNAL_TARGET_ENTITIES.has(entity.toLowerCase()) && !isRawInternalId(entity)) {
    return entity;
  }

  const targetId = String(record.targetId || "").trim();
  if (!targetId || isRawInternalId(targetId)) return "";
  return targetId;
}

export function sanitizeAuditText(text: string): string {
  return text
    .replace(/\bPLAN_A\s*\(([^)]+)\)/gi, "$1")
    .replace(/\bPLAN_B\s*\(([^)]+)\)/gi, "$1")
    .replace(/\bPLAN_C\s*\(([^)]+)\)/gi, "$1")
    .replace(/\bPLAN_D\s*\(([^)]+)\)/gi, "$1")
    .replace(/\bPLAN_A\b/g, "Pay-As-You-Go")
    .replace(/\bPLAN_B\b/g, "Office Care")
    .replace(/\bPLAN_C\b/g, "24/7 Priority")
    .replace(/\bPLAN_D\b/g, "Enterprise")
    .replace(/Pay-As-You-Go,\s*৳0\/mo/gi, "Pay-As-You-Go (৳0/mo)")
    .replace(/\s*via\s+zero_fee_direct/gi, "")
    .replace(/\s*via\s+sslcommerz(?:_sandbox)?/gi, "")
    .replace(/\s*\(Ref:\s*[^)]+\)/gi, "")
    .replace(/\bCustomerSubscription\b/gi, "")
    .replace(/\bc[a-z0-9]{20,}\b/gi, "")
    .replace(/\s{2,}/g, " ")
    .replace(/\(\s*\)/g, "")
    .trim();
}

export function resolveAuditSummary(record: AuditRecordLike): string {
  const raw = String(record.summary || record.details || record.message || "").trim();
  if (!raw) return "";

  if (raw.startsWith("{") && raw.endsWith("}")) {
    try {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      if (typeof parsed.auditNote === "string" && parsed.auditNote.trim()) {
        return sanitizeAuditText(parsed.auditNote.trim());
      }
      if (typeof parsed.summary === "string" && parsed.summary.trim()) {
        return sanitizeAuditText(parsed.summary.trim());
      }
      if (typeof parsed.newStatus === "string") {
        return `Status set to ${formatAuditActionLabel(parsed.newStatus)}`;
      }
    } catch {
      // Fall back to raw string
    }
  }

  return sanitizeAuditText(raw);
}

/**
 * Build a crisp 1-line plain-English activity sentence for an audit row.
 */
export function formatAuditSentence(record: AuditRecordLike): string {
  const actor = resolveAuditActor(record);
  const target = resolveAuditTarget(record);
  const summary = resolveAuditSummary(record);

  if (summary) {
    // If summary already starts with the actor's name, avoid repeating it
    if (actor && !summary.toLowerCase().startsWith(actor.toLowerCase())) {
      const lowered = summary.charAt(0).toLowerCase() + summary.slice(1);
      const base = `${actor} ${lowered}`;
      return target && !base.toLowerCase().includes(target.toLowerCase())
        ? `${base} (${target})`
        : base;
    }
    return target && !summary.toLowerCase().includes(target.toLowerCase())
      ? `${summary} · ${target}`
      : summary;
  }

  const label = formatAuditActionLabel(record.action).toLowerCase();
  if (actor && target) return `${actor} · ${label} · ${target}`;
  if (actor) return `${actor} · ${label}`;
  if (target) return `${label} · ${target}`;
  return formatAuditActionLabel(record.action);
}

export function getAuditActionBadgeClass(action?: string | null, severity?: string | null): string {
  const upper = String(action || "").toUpperCase();
  const sev = String(severity || "").toUpperCase();

  if (
    upper.includes("APPROVED") ||
    upper.includes("COMPLETED") ||
    upper.includes("VERIFIED")
  ) {
    return "bg-emerald-50 text-emerald-800 border-emerald-300 dark:bg-emerald-500/10 dark:text-emerald-300 dark:border-emerald-500/20";
  }
  if (
    upper.includes("REJECTED") ||
    upper.includes("CANCELLED") ||
    upper.includes("BREACH") ||
    upper.includes("FAILED") ||
    upper.includes("REPORT_SUBMITTED") ||
    sev === "CRITICAL"
  ) {
    return "bg-rose-50 text-[#8a1858] border-rose-300 dark:bg-[#b8287a]/15 dark:text-[#e879b9] dark:border-[#b8287a]/30";
  }
  if (
    upper.includes("ASSIGNED") ||
    upper.includes("DISPATCHED") ||
    upper.includes("CREATED")
  ) {
    return "bg-blue-50 text-blue-800 border-blue-300 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800/40";
  }
  if (
    upper.includes("REVIEW") ||
    upper.includes("VERIFICATION") ||
    upper.includes("WARNING") ||
    upper.includes("ESCALATED") ||
    upper.includes("LEAVE_REQUEST_SUBMITTED") ||
    sev === "WARNING"
  ) {
    return "bg-cyan-50 text-cyan-800 border-cyan-300 dark:bg-[#06b6d4]/15 dark:text-[#06b6d4] dark:border-[#06b6d4]/30";
  }
  return "bg-slate-100 text-slate-800 border-slate-300 dark:bg-zinc-800 dark:text-zinc-200 dark:border-white/10";
}

export function getAuditSeverityBadgeClass(severity?: string | null): string {
  switch (String(severity || "").toUpperCase()) {
    case "CRITICAL":
      return "bg-rose-50 text-[#8a1858] border-rose-300 dark:bg-[#b8287a]/15 dark:text-[#e879b9] dark:border-[#b8287a]/30";
    case "WARNING":
      return "bg-cyan-50 text-cyan-800 border-cyan-300 dark:bg-[#06b6d4]/15 dark:text-[#06b6d4] dark:border-[#06b6d4]/30";
    case "INFO":
    default:
      return "bg-slate-100 text-slate-700 border-slate-300 dark:bg-zinc-800 dark:text-zinc-300 dark:border-white/10";
  }
}
