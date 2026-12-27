// Canonical VoltOps Hybrid Coverage Plans & SLA Business Rules
// Strictly defines the 4 approved commercial facility coverage plans:
// Plan A (PLAN_A): Pay-As-You-Go (৳0/mo, 08:00 - 17:00 scheduling, unbounded pay-per-job, NO physical arrival SLA)
// Plan B (PLAN_B): Office Care — Monthly AMC (৳3,500/mo + 5% VAT, 08:00 - 17:00 window, 4 visits/cycle, 1 checkup/mo, 10% off flat-rate)
// Plan C (PLAN_C): 24/7 Priority SLA (৳8,000/mo + 5% VAT, 30–40 min physical arrival SLA [40m ceiling], 8 visits/cycle, 2 checkups/mo)
// Plan D (PLAN_D): Enterprise Custom (Negotiated terms, Custom SLA, tailored preventive & visit pool)

export type CoveragePlanId = "8hr" | "247-standard" | "247-priority" | "custom";

export interface CoveragePlanDefinition {
  id: CoveragePlanId;
  name: string;
  code: string;
  dailyWindow: string;
  physicalArrivalSlaMinutes: number | null; // 40 (ceiling of 30–40 min window) for Plan C; null for A, B, D
  includedVisits: number | null; // null for Plan A (pay-per-job) and Plan D (custom negotiated)
  preventiveCheckupsPerMonth: number | null;
  flatRateDiscountPct: number;
  slaLabel: string;
  description: string;
  isGuaranteedSla: boolean;
}

export const APPROVED_COVERAGE_PLANS: Record<CoveragePlanId, CoveragePlanDefinition> = {
  "8hr": {
    id: "8hr",
    name: "Pay-As-You-Go",
    code: "Plan A",
    dailyWindow: "08:00 – 17:00 Scheduling",
    physicalArrivalSlaMinutes: null,
    includedVisits: null,
    preventiveCheckupsPerMonth: 0,
    flatRateDiscountPct: 0,
    slaLabel: "Scheduled Business Hours (No Physical Arrival SLA)",
    description: "Zero monthly fee. Pay per job with ৳350 inspection/visit fee and transparent Flat-Rate pricing.",
    isGuaranteedSla: false,
  },
  "247-standard": {
    id: "247-standard",
    name: "Office Care",
    code: "Plan B",
    dailyWindow: "08:00 – 17:00 Monthly AMC Window",
    physicalArrivalSlaMinutes: null,
    includedVisits: 4,
    preventiveCheckupsPerMonth: 1,
    flatRateDiscountPct: 10,
    slaLabel: "Monthly AMC · 08:00–17:00 Window",
    description: "Monthly AMC with 1 preventive checkup/mo, 4 standard visits/cycle, and 10% off flat-rate tasks.",
    isGuaranteedSla: false,
  },
  "247-priority": {
    id: "247-priority",
    name: "24/7 Priority SLA",
    code: "Plan C",
    dailyWindow: "24/7 Emergency Priority",
    physicalArrivalSlaMinutes: 40,
    includedVisits: 8,
    preventiveCheckupsPerMonth: 2,
    flatRateDiscountPct: 0,
    slaLabel: "30–40 Min Physical Arrival SLA",
    description: "Top 24/7 emergency priority with a 30–40 minute physical arrival SLA, 2 preventive checkups/mo, and 8 visits/cycle.",
    isGuaranteedSla: true,
  },
  custom: {
    id: "custom",
    name: "Enterprise Custom",
    code: "Plan D",
    dailyWindow: "Custom Negotiated Schedule",
    physicalArrivalSlaMinutes: null,
    includedVisits: null,
    preventiveCheckupsPerMonth: null,
    flatRateDiscountPct: 0,
    slaLabel: "Custom SLA (Negotiated Terms)",
    description: "Tailored multi-facility preventive & visit plan with negotiated enterprise SLA.",
    isGuaranteedSla: false,
  },
};

/**
 * Computes guaranteed physical arrival SLA deadline in minutes based strictly
 * on the coverage plan. Request urgency describes failure severity, NOT arrival SLA.
 */
export function getPhysicalArrivalSlaMinutes(plan: CoveragePlanId | string | undefined): number | null {
  if (!plan) return null;
  const canonical = APPROVED_COVERAGE_PLANS[plan as CoveragePlanId];
  return canonical ? canonical.physicalArrivalSlaMinutes : null;
}

/**
 * Returns formatted arrival SLA window label for UI display.
 */
export function getCoveragePlanSlaLabel(plan: CoveragePlanId | string | undefined): string {
  if (!plan) return "Standard Operating Window";
  const canonical = APPROVED_COVERAGE_PLANS[plan as CoveragePlanId];
  return canonical ? canonical.slaLabel : "Standard Operating Window";
}
