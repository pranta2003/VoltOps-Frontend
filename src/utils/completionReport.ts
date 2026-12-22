import type { WorkOrderCompletionReport } from "../types";

/**
 * Strip legacy `[Labor: ...]` suffixes from completion notes for clean display.
 */
export function stripLegacyLaborTag(text?: string | null): string {
  if (!text) return "";
  return String(text)
    .replace(/\s*\[Labor:\s*[^\]]+\]/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/**
 * Normalize parts/materials display string, hiding empty or legacy placeholder values.
 */
export function cleanPartsDisplay(parts?: string | null): string | null {
  if (!parts) return null;
  const trimmed = String(parts).trim();
  if (!trimmed) return null;
  if (/^no replacement parts required/i.test(trimmed)) return null;
  return trimmed;
}

export interface CompletedCardDetails {
  workDone: string;
  partsUsed: string | null;
  extraPartsCost: number;
  dispatcherNote: string | null;
  approvedBy: string | null;
}

export function extractCompletedWorkCardDetails(
  completionReport?: Partial<WorkOrderCompletionReport> | null,
  workNotes?: string | null
): CompletedCardDetails {
  const rawSummary =
    completionReport?.workPerformed ||
    completionReport?.notes ||
    workNotes ||
    "";
  const workDone = stripLegacyLaborTag(rawSummary) || "Service verified and completed.";
  const partsUsed = cleanPartsDisplay(
    completionReport?.partsUsed ||
      completionReport?.materialsUsed ||
      completionReport?.extraPartsDescription
  );
  const rawCost = Number(completionReport?.extraPartsCost ?? 0);
  const extraPartsCost = Number.isFinite(rawCost) && rawCost > 0 ? rawCost : 0;
  const dispatcherNote =
    (completionReport?.noteForCustomer || completionReport?.dispatcherNote || "").trim() || null;
  const approvedBy =
    (completionReport?.dispatcherApprovedBy || "").trim() || null;

  return {
    workDone,
    partsUsed,
    extraPartsCost,
    dispatcherNote,
    approvedBy,
  };
}

