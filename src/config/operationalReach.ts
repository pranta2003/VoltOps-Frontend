// ============================================================================
// VoltOps Operational Reach & Commercial Scale Configuration
// ============================================================================
// Illustrative demonstration figures for university demonstration & evaluation.
// Centralized configuration so figures can be edited or connected to live telemetry.
// ============================================================================

import type { ServiceCategory } from "../types";

export interface OperationalReachMetric {
  id: string;
  targetValue: number;
  suffix: string;
  decimals?: number;
  label: string;
  description: string;
  highlight?: boolean;
}

export interface ServiceZoneOption {
  id: string;
  name: string;
  shortLabel: string;
  corridor: string;
  isLiveDemoZone?: boolean;
}

export const LIVE_AVAILABILITY_ZONES = ["Mirpur 1", "Mirpur 2"] as const;
export type LiveAvailabilityZone = (typeof LIVE_AVAILABILITY_ZONES)[number];

export const SERVICE_ZONES: readonly ServiceZoneOption[] = [
  { id: "mirpur-1", name: "Mirpur 1", shortLabel: "Mirpur 1", corridor: "Dhaka North", isLiveDemoZone: true },
  { id: "mirpur-2", name: "Mirpur 2", shortLabel: "Mirpur 2", corridor: "Dhaka North", isLiveDemoZone: true },
  { id: "epz", name: "EPZ Industrial Core", shortLabel: "Savar DEPZ", corridor: "Savar", isLiveDemoZone: false },
  { id: "gazipur", name: "Gazipur Industrial Zone", shortLabel: "Gazipur", corridor: "Gazipur", isLiveDemoZone: false },
  { id: "tejgaon", name: "Tejgaon Hub", shortLabel: "Tejgaon", corridor: "Dhaka Central", isLiveDemoZone: false },
  { id: "uttara", name: "Uttara", shortLabel: "Uttara", corridor: "Dhaka North", isLiveDemoZone: false },
] as const;

export const TRADE_SHORT_LABELS: Record<ServiceCategory, string> = {
  "Electrical and power systems": "Electrical & Power",
  "AC, HVAC, and cooling": "AC, HVAC & Cooling",
  "CCTV and security": "CCTV & Security",
  "Internet, networking, and hardware": "Networking & Hardware",
  "IT and software support": "IT & Software",
  "Plumbing and water systems": "Plumbing & Water",
  "Facility maintenance": "Facility Maintenance",
};

export function getShortTradeLabel(trade?: string | null): string {
  if (!trade) return "All Trades";
  return (TRADE_SHORT_LABELS as Record<string, string>)[trade] || trade;
}

/**
 * Extract canonical service zone from an explicit zone field or facility address.
 * Uses strict boundary checks so "Mirpur 10" does not match "Mirpur 1".
 */
export function extractZoneFromAddress(
  address?: string | null,
  explicitZone?: string | null
): string | null {
  const candidates = [explicitZone, address].filter(
    (v): v is string => typeof v === "string" && v.trim().length > 0
  );

  for (const raw of candidates) {
    const trimmed = raw.trim();
    if (/mirpur[\s-]*1(?![\d])/i.test(trimmed)) return "Mirpur 1";
    if (/mirpur[\s-]*2(?![\d])/i.test(trimmed)) return "Mirpur 2";
    if (/(epz|depz|savar)/i.test(trimmed)) return "EPZ Industrial Core";
    if (/gazipur/i.test(trimmed)) return "Gazipur Industrial Zone";
    if (/tejgaon/i.test(trimmed)) return "Tejgaon Hub";
    if (/uttara/i.test(trimmed)) return "Uttara";
  }

  return explicitZone?.trim() || null;
}

export const OPERATIONAL_REACH_METRICS: OperationalReachMetric[] = [
  {
    id: "service-zones",
    targetValue: 24,
    suffix: "+",
    label: "Industrial Service Zones",
    description: "Active coverage corridors across Dhaka, Savar EPZ & Chittagong",
    highlight: false,
  },
  {
    id: "technician-network",
    targetValue: 85,
    suffix: "+",
    label: "Verified Field Technicians",
    description: "Trade-licensed specialists standby for deterministic emergency dispatch",
    highlight: true,
  },
  {
    id: "facilities-covered",
    targetValue: 140,
    suffix: "+",
    label: "Commercial Facilities Covered",
    description: "Manufacturing plants, export zones, server facilities & corporate towers",
    highlight: false,
  },
  {
    id: "sla-compliance",
    targetValue: 99.4,
    suffix: "%",
    decimals: 1,
    label: "SLA Arrival Compliance",
    description: "Physical arrivals fulfilled strictly within contractual SLA targets",
    highlight: false,
  },
];

export const OPERATIONAL_REACH_DISCLAIMER =
  "Illustrative platform figures for academic demonstration and system evaluation. Not independently audited corporate records.";
