import { CoveragePlanId } from "../config/coveragePricing";

const PENDING_PLAN_KEYS = ["voltops_pending_plan", "pendingPlan"] as const;

const VALID_PENDING_PLANS = new Set<CoveragePlanId>([
  "8hr",
  "247-standard",
  "247-priority",
  "custom",
]);

export const PLAN_TIER_RANK: Record<CoveragePlanId, number> = {
  "8hr": 1,
  "247-standard": 2,
  "247-priority": 3,
  custom: 4,
};

export function normalizePendingPlanValue(raw?: string | null): CoveragePlanId | null {
  if (!raw) return null;
  const cleaned = raw.trim().toLowerCase();
  if (
    cleaned === "8hr" ||
    cleaned === "8hr-daily" ||
    cleaned === "plan_a" ||
    cleaned === "pay-as-you-go" ||
    cleaned === "payg"
  ) {
    return "8hr";
  }
  if (
    cleaned === "standard" ||
    cleaned === "247-standard" ||
    cleaned === "plan_b" ||
    cleaned === "office-care" ||
    cleaned === "amc"
  ) {
    return "247-standard";
  }
  if (
    cleaned === "priority" ||
    cleaned === "247-priority" ||
    cleaned === "plan_c" ||
    cleaned === "priority-sla"
  ) {
    return "247-priority";
  }
  if (
    cleaned === "custom" ||
    cleaned === "custom-coverage" ||
    cleaned === "plan_d" ||
    cleaned === "enterprise" ||
    cleaned === "enterprise-custom"
  ) {
    return "custom";
  }
  return VALID_PENDING_PLANS.has(cleaned as CoveragePlanId) ? (cleaned as CoveragePlanId) : null;
}

export function getPendingPlan(): CoveragePlanId | null {
  for (const key of PENDING_PLAN_KEYS) {
    try {
      const fromSession = sessionStorage.getItem(key);
      const normalizedSession = normalizePendingPlanValue(fromSession);
      if (normalizedSession) return normalizedSession;
    } catch {
      // Ignore storage access errors
    }
    try {
      const fromLocal = localStorage.getItem(key);
      const normalizedLocal = normalizePendingPlanValue(fromLocal);
      if (normalizedLocal) return normalizedLocal;
    } catch {
      // Ignore storage access errors
    }
  }
  return null;
}

export function setPendingPlan(planId: CoveragePlanId): void {
  try {
    sessionStorage.setItem("voltops_pending_plan", planId);
  } catch {
    // Ignore storage access errors
  }
}

export function clearPendingPlan(): void {
  for (const key of PENDING_PLAN_KEYS) {
    try {
      sessionStorage.removeItem(key);
    } catch {
      // Ignore storage access errors
    }
    try {
      localStorage.removeItem(key);
    } catch {
      // Ignore storage access errors
    }
  }
}

export function doesSubscriptionSupersedePending(
  activePlan: CoveragePlanId | null | undefined,
  pendingPlan: CoveragePlanId | null | undefined
): boolean {
  if (!activePlan || !pendingPlan) return false;
  return (PLAN_TIER_RANK[activePlan] ?? 0) >= (PLAN_TIER_RANK[pendingPlan] ?? 0);
}
