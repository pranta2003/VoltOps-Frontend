// ============================================================================
// VoltOps Centralized Hybrid Pricing, SLA & Fair Billing Configuration
// ============================================================================
// SINGLE SOURCE OF TRUTH FOR:
// - Landing Page 4-tier hybrid plan cards & Compare All Plans matrix
// - Fair Billing Policy & Sample Flat-Rate Price Book (with live API hydration)
// - Registration / Login pending plan summaries
// - Checkout breakdown (PLAN_A direct activation vs PLAN_B/C 5% VAT + SSLCommerz)
// - Demonstration receipts & Customer Portal subscription entitlements
// ============================================================================

import api from "../api/axios";
import { ServiceCategory } from "../types";

export type CoveragePlanId = "8hr" | "247-standard" | "247-priority" | "custom";
export type BackendPlanCode = "PLAN_A" | "PLAN_B" | "PLAN_C" | "PLAN_D";
export type BillingStyle =
  | "PAY_AS_YOU_GO"
  | "MONTHLY_AMC"
  | "PRIORITY_SLA"
  | "CUSTOM_ENTERPRISE";

export interface CoveragePlanPricing {
  id: CoveragePlanId;
  code: "Plan A" | "Plan B" | "Plan C" | "Plan D";
  backendCode: BackendPlanCode;
  name: string;
  cardTitle: string;
  shortName: string;
  subtitle?: string;
  topBadge?: string;
  tagline: string;
  billingStyle: BillingStyle;
  billingStyleLabel: string;
  requiresPaymentGateway: boolean;
  vatApplicable: boolean;
  vatRate: number;
  vatNote: string;
  cardPriceNote: string;
  highlightPill: string;
  inspectionFeeBdt: number | null;
  inspectionFeeLabel: string;
  preventiveCheckupsPerMonth: number | null;
  preventiveCheckupsLabel: string;
  flatRateDiscountPct: number;
  flatRateDiscountLabel: string;
  coverageWindow: string;
  includedVisits: number | null; // null for PLAN_A (unbounded pay-per-job) & PLAN_D (negotiated)
  includedVisitsLabel: string;
  arrivalSlaMinutes: number | null; // 40 ceiling (30–40 min window) for PLAN_C; null otherwise
  arrivalSlaLabel: string;
  monthlyBdtPrice: number | null; // 0 for PLAN_A, 3500 for PLAN_B, 8000 for PLAN_C, null for PLAN_D
  formattedPrice: string;
  cardPrice: string;
  billingUnit: string;
  ctaLabel: string;
  prototypeNotice: string;
  cardBullets: string[];
  features: string[];
  isPopular?: boolean;
}

export const VOLTOPS_VAT_RATE = 0.05;
export const VOLTOPS_INSPECTION_FEE_BDT = 350;
export const VOLTOPS_REWORK_WARRANTY_DAYS = 7;

export const COVERAGE_PLANS: Record<CoveragePlanId, CoveragePlanPricing> = {
  "8hr": {
    id: "8hr",
    code: "Plan A",
    backendCode: "PLAN_A",
    name: "Pay-As-You-Go",
    cardTitle: "Pay-As-You-Go",
    shortName: "Plan A · Pay-As-You-Go",
    tagline: "Zero monthly commitment — pay only when you book a verified job",
    billingStyle: "PAY_AS_YOU_GO",
    billingStyleLabel: "Pay per job",
    requiresPaymentGateway: false,
    vatApplicable: false,
    vatRate: 0,
    vatNote: "Pay per job",
    cardPriceNote: "Pay per job",
    highlightPill: "৳350 visit fee",
    inspectionFeeBdt: 350,
    inspectionFeeLabel: "৳350 inspection/visit fee",
    preventiveCheckupsPerMonth: 0,
    preventiveCheckupsLabel: "On-demand only",
    flatRateDiscountPct: 0,
    flatRateDiscountLabel: "Standard Flat-Rate",
    coverageWindow: "08:00 – 17:00 Scheduling",
    includedVisits: null,
    includedVisitsLabel: "Pay-Per-Job (No Visit Cap)",
    arrivalSlaMinutes: null,
    arrivalSlaLabel: "08:00–17:00 scheduled",
    monthlyBdtPrice: 0,
    formattedPrice: "৳0",
    cardPrice: "৳0",
    billingUnit: "/ mo",
    ctaLabel: "Start Pay-As-You-Go",
    prototypeNotice: "No Monthly Retainer • ৳350 Inspection + Flat-Rate Tasks",
    cardBullets: [
      "Flat-rate task pricing",
      "08:00–17:00 window",
      "All 7 trades",
    ],
    features: [
      "৳0 monthly subscription fee — activate immediately",
      "৳350 inspection/visit fee with upfront capped quote",
      "Standard Flat-Rate Price Book across all 7 canonical trades",
      "Daytime scheduling window (08:00 – 17:00)",
      "7-Day Free Rework labor warranty included",
    ],
  },
  "247-standard": {
    id: "247-standard",
    code: "Plan B",
    backendCode: "PLAN_B",
    name: "Office Care",
    cardTitle: "Office Care",
    shortName: "Plan B · Office Care",
    tagline: "Preventive monthly maintenance and discounted flat-rate repairs",
    billingStyle: "MONTHLY_AMC",
    billingStyleLabel: "Monthly AMC",
    requiresPaymentGateway: true,
    vatApplicable: true,
    vatRate: VOLTOPS_VAT_RATE,
    vatNote: "+ 5% VAT",
    cardPriceNote: "+ 5% VAT",
    highlightPill: "10% off flat rates",
    inspectionFeeBdt: 0,
    inspectionFeeLabel: "Included (up to 4 visits)",
    preventiveCheckupsPerMonth: 1,
    preventiveCheckupsLabel: "1 Preventive Checkup / mo",
    flatRateDiscountPct: 10,
    flatRateDiscountLabel: "10% off flat-rate tasks",
    coverageWindow: "08:00 – 17:00 Window",
    includedVisits: 4,
    includedVisitsLabel: "4 standard visits / cycle",
    arrivalSlaMinutes: null,
    arrivalSlaLabel: "08:00–17:00 AMC window",
    monthlyBdtPrice: 3500,
    formattedPrice: "৳3,500",
    cardPrice: "৳3,500",
    billingUnit: "/ mo",
    ctaLabel: "Select Office Care",
    prototypeNotice: "Monthly AMC • ৳3,500/mo + 5% VAT (৳3,675 total)",
    cardBullets: [
      "4 visits / cycle",
      "1 preventive checkup / mo",
      "08:00–17:00 · All 7 trades",
    ],
    features: [
      "1 scheduled Preventive Checkup per month",
      "4 standard service visits included per billing cycle",
      "10% member discount on all Flat-Rate Price Book tasks",
      "Business hours window (08:00 – 17:00) across all 7 trades",
      "7-Day Free Rework guarantee & digital sign-off",
    ],
  },
  "247-priority": {
    id: "247-priority",
    code: "Plan C",
    backendCode: "PLAN_C",
    name: "24/7 Priority SLA",
    cardTitle: "24/7 Priority",
    shortName: "Plan C · 24/7 Priority SLA",
    topBadge: "FASTEST RESPONSE",
    tagline: "Round-the-clock rapid emergency response for critical operations",
    billingStyle: "PRIORITY_SLA",
    billingStyleLabel: "24/7 Priority SLA",
    requiresPaymentGateway: true,
    vatApplicable: true,
    vatRate: VOLTOPS_VAT_RATE,
    vatNote: "+ 5% VAT",
    cardPriceNote: "+ 5% VAT",
    highlightPill: "30–40 min SLA",
    inspectionFeeBdt: 0,
    inspectionFeeLabel: "Included (up to 8 visits)",
    preventiveCheckupsPerMonth: 2,
    preventiveCheckupsLabel: "2 Preventive Checkups / mo",
    flatRateDiscountPct: 0,
    flatRateDiscountLabel: "Priority Flat-Rate Book",
    coverageWindow: "24/7 Emergency Priority",
    includedVisits: 8,
    includedVisitsLabel: "8 visits / cycle",
    arrivalSlaMinutes: 40,
    arrivalSlaLabel: "30–40 min arrival SLA",
    monthlyBdtPrice: 8000,
    formattedPrice: "৳8,000",
    cardPrice: "৳8,000",
    billingUnit: "/ mo",
    ctaLabel: "Select Priority",
    prototypeNotice: "24/7 Priority SLA • ৳8,000/mo + 5% VAT (৳8,400 total)",
    cardBullets: [
      "8 visits / cycle",
      "2 preventive checkups / mo",
      "24/7 emergency · All 7 trades",
    ],
    features: [
      "30–40 minute guaranteed physical technician arrival SLA",
      "2 scheduled Preventive Checkups per month",
      "8 service visits included per billing cycle",
      "Top 24/7 emergency dispatch priority across all 7 trades",
      "Senior certified technicians & 7-Day Free Rework warranty",
    ],
    isPopular: true,
  },
  custom: {
    id: "custom",
    code: "Plan D",
    backendCode: "PLAN_D",
    name: "Enterprise Custom",
    cardTitle: "Enterprise",
    shortName: "Plan D · Enterprise Custom",
    tagline: "Multi-facility complexes & tailored operational SLA contracts",
    billingStyle: "CUSTOM_ENTERPRISE",
    billingStyleLabel: "Custom Contract",
    requiresPaymentGateway: false,
    vatApplicable: false,
    vatRate: VOLTOPS_VAT_RATE,
    vatNote: "Negotiated terms",
    cardPriceNote: "Tailored billing",
    highlightPill: "Custom SLA",
    inspectionFeeBdt: null,
    inspectionFeeLabel: "Contractual terms",
    preventiveCheckupsPerMonth: null,
    preventiveCheckupsLabel: "Tailored preventive plan",
    flatRateDiscountPct: 0,
    flatRateDiscountLabel: "Enterprise volume tariff",
    coverageWindow: "Custom / Multi-Shift",
    includedVisits: null,
    includedVisitsLabel: "Tailored visit pool",
    arrivalSlaMinutes: null,
    arrivalSlaLabel: "Custom SLA",
    monthlyBdtPrice: null,
    formattedPrice: "Custom Quote",
    cardPrice: "Custom",
    billingUnit: "",
    ctaLabel: "Contact Sales",
    prototypeNotice: "Enterprise Negotiated • Quotation Basis",
    cardBullets: [
      "Custom visit allowance",
      "Multi-facility coverage",
      "Dedicated account lead",
    ],
    features: [
      "Tailored preventive maintenance & multi-site visit pool",
      "Custom arrival SLA windows negotiated per facility",
      "Multi-facility scaling across Dhaka, EPZ & Chittagong hubs",
      "Dedicated enterprise dispatch desk & quarterly audits",
      "All 7 canonical commercial service trades covered",
    ],
  },
};

export interface FairBillingPolicyItem {
  id: string;
  title: string;
  badge: string;
  description: string;
}

export const FAIR_BILLING_POLICIES: FairBillingPolicyItem[] = [
  {
    id: "flat-rate-book",
    title: "Flat-Rate Price Book",
    badge: "Fixed Tariff",
    description:
      "Fixed rate per standard repair, whether it takes 10 minutes or 2 hours.",
  },
  {
    id: "inspection-upfront-quote",
    title: "Inspection + Upfront Quote",
    badge: "Upfront Quote",
    description:
      "৳350 inspection for unknown faults with an approved capped quote before work starts.",
  },
  {
    id: "seven-day-rework",
    title: "7-Day Free Rework",
    badge: "7-Day Warranty",
    description:
      "If the same issue returns within 7 days, we fix it at zero extra labor cost.",
  },
];

export interface PriceBookTask {
  id: string;
  category: ServiceCategory | string;
  taskName: string;
  standardRateBdt: number;
  officeCareRateBdt: number;
  notes?: string;
}

export const SAMPLE_FLAT_RATE_GUIDE: PriceBookTask[] = [
  {
    id: "pb-elec-01",
    category: "Electrical and power systems",
    taskName: "MCB / Distribution Breaker Replacement & Load Test",
    standardRateBdt: 900,
    officeCareRateBdt: 810,
  },
  {
    id: "pb-hvac-01",
    category: "AC, HVAC, and cooling",
    taskName: "Commercial Split / Cassette AC Servicing & Pressure Check",
    standardRateBdt: 1500,
    officeCareRateBdt: 1350,
  },
  {
    id: "pb-cctv-01",
    category: "CCTV and security",
    taskName: "IP Camera / NVR Channel Fault Diagnosis & Re-termination",
    standardRateBdt: 800,
    officeCareRateBdt: 720,
  },
  {
    id: "pb-net-01",
    category: "Internet, networking, and hardware",
    taskName: "Managed Switch Port / Patch Cable Termination & Link Test",
    standardRateBdt: 1000,
    officeCareRateBdt: 900,
  },
  {
    id: "pb-it-01",
    category: "IT and software support",
    taskName: "Commercial Workstation / POS OS & Driver Recovery",
    standardRateBdt: 1200,
    officeCareRateBdt: 1080,
  },
  {
    id: "pb-plumb-01",
    category: "Plumbing and water systems",
    taskName: "Booster Pump Mechanical Seal / Check Valve Replacement",
    standardRateBdt: 1100,
    officeCareRateBdt: 990,
  },
  {
    id: "pb-fac-01",
    category: "Facility maintenance",
    taskName: "Auto-Door Sensor Calibration / Shutter Track Adjustment",
    standardRateBdt: 1000,
    officeCareRateBdt: 900,
  },
];

export interface PricingCatalogResponse {
  currency: "BDT";
  vatRate: number;
  inspectionFeeBdt: number;
  reworkWarrantyDays: number;
  fairBillingPolicy: FairBillingPolicyItem[];
  priceBookSummary: PriceBookTask[];
  isLive: boolean;
}

function normalizePriceBookRow(raw: any, idx: number): PriceBookTask | null {
  if (!raw || typeof raw !== "object") return null;
  const taskName = String(
    raw.taskName ?? raw.name ?? raw.title ?? raw.serviceName ?? raw.description ?? ""
  ).trim();
  const category = String(
    raw.category ?? raw.trade ?? raw.serviceCategory ?? "Facility maintenance"
  ).trim();
  const rawPrice = Number(
    raw.standardRateBdt ??
      raw.flatRateBdt ??
      raw.standardPriceBdt ??
      raw.basePriceBdt ??
      raw.priceBdt ??
      raw.rateBdt ??
      raw.price ??
      raw.rate
  );
  if (!taskName || !Number.isFinite(rawPrice) || rawPrice <= 0) return null;
  const discounted = Number(
    raw.officeCareRateBdt ?? raw.amcRateBdt ?? Math.round(rawPrice * 0.9)
  );
  return {
    id: String(raw.id ?? raw.code ?? `pb-live-${idx + 1}`),
    category,
    taskName,
    standardRateBdt: Math.round(rawPrice),
    officeCareRateBdt: Number.isFinite(discounted) && discounted > 0 ? Math.round(discounted) : Math.round(rawPrice * 0.9),
    notes: typeof raw.notes === "string" ? raw.notes : undefined,
  };
}

function normalizeFairBillingItems(raw: unknown): FairBillingPolicyItem[] {
  if (!Array.isArray(raw) || raw.length === 0) return FAIR_BILLING_POLICIES;
  const mapped: FairBillingPolicyItem[] = [];
  raw.forEach((item: any, idx: number) => {
    if (!item || typeof item !== "object") return;
    const title = String(item.title ?? item.name ?? "").trim();
    const description = String(item.description ?? item.summary ?? item.detail ?? "").trim();
    if (!title || !description) return;
    const fallback = FAIR_BILLING_POLICIES[idx];
    mapped.push({
      id: String(item.id ?? fallback?.id ?? `fb-${idx + 1}`),
      title,
      badge: String(item.badge ?? fallback?.badge ?? "Fair Billing"),
      description,
    });
  });
  return mapped.length >= 3 ? mapped.slice(0, 3) : FAIR_BILLING_POLICIES;
}

/**
 * Fetch live hybrid pricing catalog from GET /api/pricing/catalog with graceful local fallback.
 */
export async function fetchPricingCatalog(): Promise<PricingCatalogResponse> {
  try {
    const res = await api.get("/pricing/catalog", { timeout: 6000 });
    const payload = res.data?.data ?? res.data ?? {};
    const rawSummary = Array.isArray(payload.priceBookSummary)
      ? payload.priceBookSummary
      : Array.isArray(payload.priceBook)
      ? payload.priceBook
      : [];
    const normalizedSummary = rawSummary
      .map((row: any, idx: number) => normalizePriceBookRow(row, idx))
      .filter((row: PriceBookTask | null): row is PriceBookTask => row !== null);

    return {
      currency: "BDT",
      vatRate: typeof payload.vatRate === "number" ? payload.vatRate : VOLTOPS_VAT_RATE,
      inspectionFeeBdt:
        typeof payload.inspectionFeeBdt === "number"
          ? payload.inspectionFeeBdt
          : VOLTOPS_INSPECTION_FEE_BDT,
      reworkWarrantyDays:
        typeof payload.reworkWarrantyDays === "number"
          ? payload.reworkWarrantyDays
          : VOLTOPS_REWORK_WARRANTY_DAYS,
      fairBillingPolicy: normalizeFairBillingItems(payload.fairBillingPolicy),
      priceBookSummary:
        normalizedSummary.length > 0 ? normalizedSummary : SAMPLE_FLAT_RATE_GUIDE,
      isLive: true,
    };
  } catch {
    return {
      currency: "BDT",
      vatRate: VOLTOPS_VAT_RATE,
      inspectionFeeBdt: VOLTOPS_INSPECTION_FEE_BDT,
      reworkWarrantyDays: VOLTOPS_REWORK_WARRANTY_DAYS,
      fairBillingPolicy: FAIR_BILLING_POLICIES,
      priceBookSummary: SAMPLE_FLAT_RATE_GUIDE,
      isLive: false,
    };
  }
}

/**
 * Fetch the full 15-task Flat-Rate Price Book from GET /api/pricing/price-book with local fallback.
 */
export async function fetchPriceBook(): Promise<{ tasks: PriceBookTask[]; isLive: boolean }> {
  try {
    const res = await api.get("/pricing/price-book", { timeout: 6000 });
    const payload = res.data?.data ?? res.data;
    const list = Array.isArray(payload)
      ? payload
      : Array.isArray(payload?.tasks)
      ? payload.tasks
      : Array.isArray(payload?.priceBook)
      ? payload.priceBook
      : Array.isArray(payload?.items)
      ? payload.items
      : [];
    const normalized = list
      .map((row: any, idx: number) => normalizePriceBookRow(row, idx))
      .filter((row: PriceBookTask | null): row is PriceBookTask => row !== null);
    if (normalized.length > 0) {
      return { tasks: normalized, isLive: true };
    }
  } catch {
    // Graceful local fallback when offline or unmounted
  }
  return { tasks: SAMPLE_FLAT_RATE_GUIDE, isLive: false };
}

/**
 * Safely retrieve plan pricing configuration with alias normalization and fallback
 */
export function getCoveragePlanPricing(planId?: string | null): CoveragePlanPricing {
  if (!planId) return COVERAGE_PLANS["247-priority"];
  const key = planId.toLowerCase().trim();
  if (key === "8hr" || key === "8hr-daily" || key === "plan_a" || key === "pay-as-you-go" || key === "payg") {
    return COVERAGE_PLANS["8hr"];
  }
  if (key === "247-standard" || key === "standard" || key === "plan_b" || key === "office-care" || key === "amc") {
    return COVERAGE_PLANS["247-standard"];
  }
  if (key === "247-priority" || key === "priority" || key === "plan_c" || key === "priority-sla") {
    return COVERAGE_PLANS["247-priority"];
  }
  if (key === "custom" || key === "custom-coverage" || key === "plan_d" || key === "enterprise" || key === "enterprise-custom") {
    return COVERAGE_PLANS.custom;
  }
  return COVERAGE_PLANS[key as CoveragePlanId] || COVERAGE_PLANS["247-priority"];
}

/**
 * Format any BDT numerical currency amount cleanly
 */
export function formatBdt(amount: number): string {
  return `৳${amount.toLocaleString("en-BD", { maximumFractionDigits: 0 })}`;
}

export type RateCardTradeFilter =
  | "All"
  | "Electrical"
  | "HVAC"
  | "CCTV"
  | "Network"
  | "IT"
  | "Plumbing"
  | "Facility";

export const RATE_CARD_TRADE_TABS: readonly RateCardTradeFilter[] = [
  "All",
  "Electrical",
  "HVAC",
  "CCTV",
  "Network",
  "IT",
  "Plumbing",
  "Facility",
];

/**
 * Map verbose canonical trade names to crisp 1-word rate card display badges.
 */
export function getTradeShortLabel(category: string): Exclude<RateCardTradeFilter, "All"> {
  const lower = String(category || "").toLowerCase();
  if (lower.includes("electrical") || lower.includes("power")) return "Electrical";
  if (lower.includes("hvac") || lower.includes("cooling") || lower.includes("ac,") || lower === "ac") return "HVAC";
  if (lower.includes("cctv") || lower.includes("security")) return "CCTV";
  if (lower.includes("network") || lower.includes("internet") || lower.includes("hardware")) return "Network";
  if (lower.includes("software") || lower.startsWith("it ") || lower === "it") return "IT";
  if (lower.includes("plumb") || lower.includes("water")) return "Plumbing";
  return "Facility";
}

const RATE_CARD_TITLE_RULES: readonly [RegExp, string][] = [
  [/63a|mcb.*breaker|distribution breaker/i, "Breaker replacement (up to 63A)"],
  [/thermal.*lug|db.*thermal|busbar|lug.*check/i, "DB thermal & lug check"],
  [/generator.*diagnos|genset.*service|generator.*service/i, "Generator diagnostic service"],
  [/ats.*contactor|ats.*relay|changeover/i, "ATS contactor & relay check"],
  [/jet[-\s]?wash|split.*cassette.*ac|split ac.*servic/i, "Split AC jet-wash service"],
  [/ac.*capacitor|compressor.*capacitor|capacitor.*replace/i, "AC capacitor replacement"],
  [/gas.*top|refrigerant|ac.*pressure/i, "AC gas top-up & pressure test"],
  [/ip camera|nvr.*fault|cctv.*fault|re-termination/i, "CCTV fault & cable termination"],
  [/access control|biometric|mag[-\s]?lock/i, "Access control & mag-lock service"],
  [/switch.*port|patch.*cable|link.*test/i, "Switch port & patch cable termination"],
  [/router|wifi|access point|ap.*config/i, "Commercial Wi-Fi / router recovery"],
  [/workstation|pos.*os|driver.*recovery/i, "Workstation / POS OS recovery"],
  [/printer|scanner|peripheral/i, "Office printer & peripheral setup"],
  [/booster.*pump|check.*valve|mechanical.*seal/i, "Booster pump seal & valve service"],
  [/leak.*repair|pipe.*joint|drain.*unblock/i, "Commercial pipe leak & drain repair"],
  [/auto[-\s]?door|shutter.*track|door.*sensor/i, "Auto-door & shutter calibration"],
];

/**
 * Format verbose API price-book task names into crisp, scannable rate card titles,
 * safely falling back to the raw API title for any unrecognized task.
 */
export function formatRateCardTaskTitle(taskName: string): string {
  const cleaned = String(taskName || "").trim();
  if (!cleaned) return "";
  for (const [pattern, shortTitle] of RATE_CARD_TITLE_RULES) {
    if (pattern.test(cleaned)) {
      return shortTitle;
    }
  }
  return cleaned;
}

/**
 * Select 1 flagship task per trade (up to 7 distinct trades in canonical tab order)
 * for the default collapsed "All" rate card preview.
 */
export function selectFlagshipTasksPerTrade(tasks: readonly PriceBookTask[]): PriceBookTask[] {
  const byTrade = new Map<Exclude<RateCardTradeFilter, "All">, PriceBookTask>();
  for (const task of tasks) {
    const label = getTradeShortLabel(task.category);
    if (!byTrade.has(label)) {
      byTrade.set(label, task);
    }
  }
  const ordered: PriceBookTask[] = [];
  for (const tab of RATE_CARD_TRADE_TABS) {
    if (tab === "All") continue;
    const match = byTrade.get(tab);
    if (match) ordered.push(match);
  }
  return ordered;
}
