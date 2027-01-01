import type { CoveragePlanId, InvoiceLineItem } from "../types";

export const PAYG_TECHNICIAN_FEE = 350;

export function parseNonNegativeBdt(value: unknown): number {
  if (typeof value === "number") {
    return Number.isFinite(value) && value > 0 ? Math.round(value * 100) / 100 : 0;
  }
  if (typeof value === "string") {
    const cleaned = value.replace(/[৳,\s]/g, "").trim();
    if (!cleaned) return 0;
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed * 100) / 100 : 0;
  }
  return 0;
}

export function normalizePlanCodeToCoveragePlan(raw?: string | null): CoveragePlanId | undefined {
  const key = String(raw || "").trim().toLowerCase();
  if (!key) return undefined;
  if (
    key === "8hr" ||
    key === "8hr-daily" ||
    key === "plan_a" ||
    key === "pay-as-you-go" ||
    key === "pay_as_you_go" ||
    key === "payg"
  ) {
    return "8hr";
  }
  if (
    key === "247-standard" ||
    key === "standard" ||
    key === "plan_b" ||
    key === "office-care" ||
    key === "amc"
  ) {
    return "247-standard";
  }
  if (
    key === "247-priority" ||
    key === "priority" ||
    key === "plan_c" ||
    key === "priority-sla"
  ) {
    return "247-priority";
  }
  if (
    key === "custom" ||
    key === "custom-coverage" ||
    key === "plan_d" ||
    key === "enterprise" ||
    key === "enterprise-custom"
  ) {
    return "custom";
  }
  return undefined;
}

export function isPayAsYouGoPlan(plan?: string | null): boolean {
  return normalizePlanCodeToCoveragePlan(plan) === "8hr";
}

export function getDefaultTechnicianFee(plan?: string | null): number {
  return isPayAsYouGoPlan(plan) ? PAYG_TECHNICIAN_FEE : 0;
}

export function getBillingPlanRuleLabel(plan?: string | null): string {
  if (isPayAsYouGoPlan(plan)) {
    return `Pay-As-You-Go: ৳${PAYG_TECHNICIAN_FEE} technician fee + parts`;
  }
  return "Subscription: Technician fee covered (৳0) + parts only";
}

export function calculateWorkOrderInvoiceTotal(options: {
  coveragePlan?: string | null;
  extraPartsCost?: unknown;
  laborFee?: unknown;
}): {
  isPayAsYouGo: boolean;
  technicianFee: number;
  extraPartsCost: number;
  totalAmount: number;
} {
  const isPayg = isPayAsYouGoPlan(options.coveragePlan);
  const technicianFee = isPayg
    ? options.laborFee !== undefined && options.laborFee !== null && options.laborFee !== ""
      ? parseNonNegativeBdt(options.laborFee)
      : PAYG_TECHNICIAN_FEE
    : 0;
  const extraPartsCost = parseNonNegativeBdt(options.extraPartsCost);
  return {
    isPayAsYouGo: isPayg,
    technicianFee,
    extraPartsCost,
    totalAmount: technicianFee + extraPartsCost,
  };
}

export function buildWorkOrderInvoiceItems(
  idPrefix: string,
  options: {
    technicianFee: number;
    extraPartsCost: number;
    extraPartsDescription?: string | null;
  }
): InvoiceLineItem[] {
  const items: InvoiceLineItem[] = [];
  const techFee = parseNonNegativeBdt(options.technicianFee);
  const partsCost = parseNonNegativeBdt(options.extraPartsCost);
  const partsDesc = String(options.extraPartsDescription || "").trim();

  if (techFee > 0) {
    items.push({
      id: `${idPrefix}-tech-fee`,
      description: "Technician Fee",
      quantity: 1,
      unitPrice: techFee,
      totalPrice: techFee,
    });
  }
  if (partsCost > 0) {
    items.push({
      id: `${idPrefix}-parts`,
      description: partsDesc ? `Extra Parts · ${partsDesc}` : "Extra Parts",
      quantity: 1,
      unitPrice: partsCost,
      totalPrice: partsCost,
    });
  }
  return items;
}
