# VoltOps Live Zone + Trade Technician Availability — Design Specification

> **Status**: Planning & Design Specification (Pre-Implementation — Zero Application Code Modified)
> **Repository**: `VoltOps-Frontend`
> **Scope**: Customer Service Request zone selection (`Mirpur 1`, `Mirpur 2`, and existing zones), Dispatcher **Zone & Trade Match Panel** during assignment (`WorkOrders.tsx`, `DispatcherDashboard.tsx`, `ServiceRequests.tsx`), **Live Zone Availability Board** inside the Dispatcher Portal, `dispatcherService.ts` / `customerService.ts` API integration + offline fallback, and automated test coverage.

---

## 1. Codebase Audit Summary

An audit of `NewServiceRequest.tsx`, `DispatcherDashboard.tsx`, `ServiceRequests.tsx`, `WorkOrders.tsx`, `TechnicianRoster.tsx`, `dispatcherService.ts`, `customerService.ts`, `operationalReach.ts`, `mockDispatcherData.ts`, `types/index.ts`, `types/dispatcher.ts`, and `tests/` identified the following current gaps:

| File | Current State | Gap / Required Update |
|---|---|---|
| `src/config/operationalReach.ts` | Defines `OPERATIONAL_REACH_METRICS` (24+ zones, 85+ technicians, 140+ facilities, 99.4% SLA) and disclaimer only. No canonical zone registry. | Export canonical `SERVICE_ZONES` / `DEMO_LIVE_ZONES` (`Mirpur 1`, `Mirpur 2`, plus existing hubs: `Savar DEPZ`, `Gazipur Industrial Zone`, `Tejgaon Hub`, `Uttara`), short trade labels (`TRADE_SHORT_LABELS`), and zone normalization helper (`extractZoneFromAddress`). |
| `src/types/index.ts` | `ServiceRequest` and `WorkOrder` carry `facilityAddress` only (no explicit `zone?: string`). `TechnicianProfile` carries `branch` and `currentArea` (no `zone?: string` or `activeWorkOrderCode?: string`). | Add optional `zone?: string` to `ServiceRequest`, `WorkOrder`, and `TechnicianProfile`, plus `activeWorkOrderId?: string` / `activeWorkOrderCode?: string` on `TechnicianProfile`. |
| `src/types/dispatcher.ts` | `TechnicianRecommendation` has `branch`, `status`, `activeJobCount`, `matchScore`, `etaMinutes`, `isEligible`. No explicit `zone`, `availabilityState` (`"AVAILABLE" \| "BUSY"`), `activeWorkOrderCode`, or grouped availability response DTO. | Add `ZoneTechnicianAvailability`, `ZoneTradeAvailabilityResponse`, and extend `TechnicianRecommendation` with optional `zone`, `activeWorkOrderCode`, and `isAvailable`. |
| `src/pages/customer/NewServiceRequest.tsx` | Form has 4 steps (Category, Asset, Problem, Urgency). `facilityAddress` is silently defaulted from `user?.company` or `"Plot 14-18, Sector 3, Savar DEPZ, Dhaka"` with **no zone selector**. | Add a clean, minimal **Facility Zone** selector (highlighting `Mirpur 1` and `Mirpur 2` alongside existing zones) + optional street/building detail, passing `zone` and structured `facilityAddress` to `customerService.createRequest(...)`. |
| `src/services/customerService.ts` | `CreateServiceRequestDTO` sends `facilityAddress` without `zone`. | Add `zone?: string` to `CreateServiceRequestDTO`, forward `zone` in `POST /requests` payload (and embed zone cleanly in `facilityAddress` when absent), and preserve `zone` in local `operationalStore`. |
| `src/services/dispatcherService.ts` | `getMatchingTechnicians(workOrderId)` calls `GET /dispatch/match/:workOrderId` and returns a flat list of eligible techs (omitting busy techs in some cases and lacking a dedicated zone+trade availability endpoint). `normalizeServiceRequest` / `normalizeWorkOrder` do not extract `zone`. | 1) Preserve/derive `zone` in `normalizeServiceRequest`, `normalizeWorkOrder`, and `convertRequestToWorkOrder`.<br>2) Add `getZoneTradeAvailability({ zone, category, workOrderId? })` consuming the live backend Zone + Trade Availability API with `handleDispatcherHttpError` discipline and deterministic offline fallback.<br>3) Extend `assignTechnician` local reconciliation to update `activeWorkOrderCode` and flip assigned tech from `AVAILABLE` → `BUSY` immediately. |
| `src/services/mockDispatcherData.ts` | Seeds 13 technicians across EPZ, Gazipur, and Tejgaon only — zero `Mirpur 1` / `Mirpur 2` coverage. | Add deterministic offline preview fixtures for **`Mirpur 1`** and **`Mirpur 2`** across all **7 canonical trades** (3 verified technicians per `(zone, trade)`: **2 `AVAILABLE`**, **1 `BUSY`** with an active `WO-M1-...` / `WO-M2-...` code) while keeping existing EPZ/Gazipur/Tejgaon fixtures intact so existing tests never regress. |
| `src/pages/dispatcher/WorkOrders.tsx` | Assignment modal renders a flat `matchingTechs` list requiring click-to-select + bottom confirm button; no zone+trade header, no clear Available vs. Busy separation, no `WO-...` busy reference. | Replace flat list inside the Assign modal with the reusable **`ZoneTradeMatchPanel`** (header `Mirpur 1 · CCTV & Security — 2 Available · 1 Busy`, **Available Now** with one-click `Assign`, **Currently Busy** with `Busy · WO-...` and disabled button). |
| `src/pages/dispatcher/DispatcherDashboard.tsx` | Has a hardcoded 4-option branch dropdown (`ALL`, `EPZ`, `Gazipur`, `Tejgaon`), donut/bar charts, active work orders table, and a duplicate flat Assignment Modal. | 1) Embed the minimal **`LiveZoneAvailabilityBoard`** (filterable by `Mirpur 1` / `Mirpur 2` and any of the 7 trades) directly in the Dispatcher Dashboard for instant defense-demo switching.<br>2) Update branch dropdown to include `Mirpur 1` and `Mirpur 2`.<br>3) Reuse **`ZoneTradeMatchPanel`** inside the dashboard's Assign modal (eliminating modal duplication). |
| `src/pages/dispatcher/ServiceRequests.tsx` | Triage modal converts a request to a Work Order and redirects to `/dispatcher/work-orders`. Does not display the request's zone or live availability preview during triage/assignment. | 1) Display the request's `zone` chip cleanly in the table row and detail drawer.<br>2) In the Triage modal, show a compact inline **`ZoneTradeMatchPanel`** preview (or instant "Convert & Assign" path) for the request's `(zone, trade)` so dispatchers can immediately inspect available vs. busy technicians or one-click assign right after conversion. |
| `src/pages/dispatcher/TechnicianRoster.tsx` | `HUB_OPTIONS` lists only `EPZ Industrial Core`, `Gazipur Zone`, `Tejgaon Hub`, `Central Hub`. | Add `Mirpur 1` and `Mirpur 2` to `HUB_OPTIONS` and branch filter dropdown so roster filtering stays consistent with the Live Zone Availability Board. |
| `tests/dispatcherService.test.mjs` & `tests/workflowIntegration.test.mjs` | Test matching constraints, HTTP errors, and hybrid pricing workflows; no tests for zone extraction, `(zone, trade)` 2-available / 1-busy partitioning, or busy-tech assignment guard. | Add focused unit tests in a new `tests/zoneAvailability.test.mjs` (plus targeted assertions in `tests/dispatcherService.test.mjs`) without breaking any existing 117 passing tests. |

---

## 2. Canonical Zones, Trades & Roster Model

### 2.1 Service Zones Registry (`src/config/operationalReach.ts`)
Keep existing industrial corridors intact and add `Mirpur 1` and `Mirpur 2` as primary featured zones at the top of the selector:

```ts
export interface ServiceZoneOption {
  id: string;              // e.g. "mirpur-1"
  name: string;            // Canonical zone label sent to API: "Mirpur 1"
  shortLabel: string;      // Compact badge text
  corridor: string;        // Brief area cue (e.g. "Dhaka North")
  isLiveDemoZone?: boolean; // true for Mirpur 1 & Mirpur 2
}

export const SERVICE_ZONES: readonly ServiceZoneOption[] = [
  { id: "mirpur-1", name: "Mirpur 1", shortLabel: "Mirpur 1", corridor: "Dhaka North", isLiveDemoZone: true },
  { id: "mirpur-2", name: "Mirpur 2", shortLabel: "Mirpur 2", corridor: "Dhaka North", isLiveDemoZone: true },
  { id: "epz", name: "EPZ Industrial Core", shortLabel: "Savar DEPZ", corridor: "Savar", isLiveDemoZone: false },
  { id: "gazipur", name: "Gazipur Industrial Zone", shortLabel: "Gazipur", corridor: "Gazipur", isLiveDemoZone: false },
  { id: "tejgaon", name: "Tejgaon Hub", shortLabel: "Tejgaon", corridor: "Dhaka Central", isLiveDemoZone: false },
  { id: "uttara", name: "Uttara", shortLabel: "Uttara", corridor: "Dhaka North", isLiveDemoZone: false },
] as const;

export const LIVE_AVAILABILITY_ZONES = ["Mirpur 1", "Mirpur 2"] as const;
export type LiveAvailabilityZone = (typeof LIVE_AVAILABILITY_ZONES)[number];
```

### 2.2 Canonical 7 Trades & Compact Display Labels
All queries and API payloads continue to use the exact 7 `CANONICAL_SERVICE_CATEGORIES` strings (`src/types/index.ts`), paired with concise UI display labels so panel headers stay crisp and single-line:

| Canonical `ServiceCategory` (API / State Value) | Compact Header Label |
|---|---|
| `Electrical and power systems` | `Electrical & Power` |
| `AC, HVAC, and cooling` | `AC, HVAC & Cooling` |
| `CCTV and security` | `CCTV & Security` |
| `Internet, networking, and hardware` | `Networking & Hardware` |
| `IT and software support` | `IT & Software` |
| `Plumbing and water systems` | `Plumbing & Water` |
| `Facility maintenance` | `Facility Maintenance` |

### 2.3 Deterministic 3-Technician-Per-(Zone, Trade) Baseline
For every combination of **`zone ∈ {Mirpur 1, Mirpur 2}`** and **`trade ∈ CANONICAL_SERVICE_CATEGORIES (7 trades)`** (14 cells × 3 verified technicians = 42 technicians in offline preview / mirrored by backend seed):
- **2 `AVAILABLE` technicians**: `status: "AVAILABLE"`, `activeJobCount: 0`, `activeWorkOrderCode: null`, verified unexpired license, `etaMinutes` (`15`–`22` min).
- **1 `BUSY` technician**: `status: "ON_JOB"` (or `"TRAVELLING"`), `activeJobCount: 1`, `activeWorkOrderCode: "WO-..."` (e.g., `WO-4103`), verified unexpired license, disabled for one-click assignment until their active job completes.

---

## 3. Component Architecture & Minimal UI Layouts

All new UI strictly follows the VoltOps internal console rule (**"Show information, not explanations"**) — crisp headers, scannable rows, zero instructional paragraphs, and full dark/light theme parity.

### 3.1 Exact Files to Create & Update

**New Reusable Components (2 files):**
1. `src/components/dispatcher/ZoneTradeMatchPanel.tsx` — Minimal Zone + Trade assignment panel shared by `WorkOrders.tsx`, `DispatcherDashboard.tsx`, and `ServiceRequests.tsx`.
2. `src/components/dispatcher/LiveZoneAvailabilityBoard.tsx` — Compact live availability board (filterable by `Mirpur 1` / `Mirpur 2` and all 7 trades) embedded in `DispatcherDashboard.tsx`.

**Updated Existing Files (10 files):**
1. `src/config/operationalReach.ts` — Export `SERVICE_ZONES`, `LIVE_AVAILABILITY_ZONES`, `TRADE_SHORT_LABELS`, and `extractZoneFromAddress()`.
2. `src/types/index.ts` — Add optional `zone?: string` to `ServiceRequest`, `WorkOrder`, `TechnicianProfile`, and `activeWorkOrderCode?: string | null` to `TechnicianProfile`.
3. `src/types/dispatcher.ts` — Add `ZoneTechnicianAvailability`, `ZoneTradeAvailabilitySummary`, `ZoneTradeAvailabilityResponse`, and extend `TechnicianRecommendation`.
4. `src/services/customerService.ts` — Accept & send `zone` in `CreateServiceRequestDTO` and persist it cleanly in local store fallback.
5. `src/services/dispatcherService.ts` — Add `getZoneTradeAvailability()`, preserve `zone` in normalizers & conversion, and keep busy/available state synchronized after `assignTechnician()`.
6. `src/services/mockDispatcherData.ts` — Add deterministic `MIRPUR_ZONE_TECHNICIANS` generator (2 `AVAILABLE` + 1 `BUSY` with active `WO-...` for each of the 14 `Mirpur 1` / `Mirpur 2` × 7 trade slots) consumed by `getZoneTradeAvailability()` offline fallback without disturbing legacy tests.
7. `src/pages/customer/NewServiceRequest.tsx` — Add clean Facility Zone selector (`Mirpur 1`, `Mirpur 2`, + existing zones) right above or alongside the trade selection.
8. `src/pages/dispatcher/WorkOrders.tsx` — Upgrade Assignment Modal to render `<ZoneTradeMatchPanel />` with one-click `Assign` on available rows and disabled `Busy · WO-...` rows, plus `data-lenis-prevent` on modal scroll containers.
9. `src/pages/dispatcher/DispatcherDashboard.tsx` — Embed `<LiveZoneAvailabilityBoard />`, add `Mirpur 1` / `Mirpur 2` to branch filter, and swap duplicate assignment modal list for `<ZoneTradeMatchPanel />`.
10. `src/pages/dispatcher/ServiceRequests.tsx` — Show `zone` badge in table/drawer and render compact `<ZoneTradeMatchPanel />` preview / quick-assign inside the Triage modal.
*(Optional consistency touch: add `Mirpur 1` & `Mirpur 2` to `HUB_OPTIONS` in `src/pages/dispatcher/TechnicianRoster.tsx`.)*

---

### 3.2 Customer Service Request — Zone Selector (`NewServiceRequest.tsx`)

Placed cleanly inside the existing form card as a compact step before/with the 7-trade picker:

```text
+-------------------------------------------------------------------+
| 1. Facility Zone *                                                |
| [ Mirpur 1 ]  [ Mirpur 2 ]  [ More zones v: Savar DEPZ / ... ]    |
| Facility address (optional): [ House 12, Road 4, Mirpur 1      ]  |
+-------------------------------------------------------------------+
| 2. Service Category *                                             |
| [ Electrical & power ] [ AC, HVAC & cooling ] [ CCTV & security ] |
| [ Networking & hw    ] [ IT & software      ] [ Plumbing        ] |
| [ Facility maintenance ]                                          |
+-------------------------------------------------------------------+
```

- **Interaction**:
  - Quick-select pill buttons for `Mirpur 1` and `Mirpur 2` (1-click during live demo) right beside a clean `<select>` covering all `SERVICE_ZONES` (`Mirpur 1`, `Mirpur 2`, `EPZ Industrial Core`, `Gazipur Industrial Zone`, `Tejgaon Hub`, `Uttara`).
  - Default selection: `Mirpur 1` (or user's saved zone if present), so the form is always valid with minimal typing.
  - Optional single-line address input pre-filled with a concise placeholder (`e.g. Block C, Road 4, Mirpur 1, Dhaka`); on submit, `zone` is sent explicitly and `facilityAddress` always contains the selected zone name for full backend & legacy-matcher compatibility.

---

### 3.3 Dispatcher Assignment — `ZoneTradeMatchPanel.tsx`

Rendered inside the Assignment Modal (`WorkOrders.tsx`, `DispatcherDashboard.tsx`) and Triage Modal (`ServiceRequests.tsx`). Replaces multi-step click-then-scroll-to-confirm with immediate visual clarity and one-click assignment:

```text
+-------------------------------------------------------------------+
| Mirpur 1 · CCTV & Security              [ 2 Available · 1 Busy ]  |
+-------------------------------------------------------------------+
| AVAILABLE NOW (2)                                                 |
| +---------------------------------------------------------------+ |
| | [MH] Mahmudul Hasan     [● Available]                 [Assign]| |
| |      Licensed · ~16m ETA                                      | |
| +---------------------------------------------------------------+ |
| | [SR] Sakib Rahman       [● Available]                 [Assign]| |
| |      Licensed · ~19m ETA                                      | |
| +---------------------------------------------------------------+ |
|                                                                   |
| CURRENTLY BUSY (1)                                                |
| +---------------------------------------------------------------+ |
| | [TA] Tanvir Ahmed       [● Busy · WO-4103]      [Unavailable] | |
| |      On active job · Mirpur 1                                 | |
| +---------------------------------------------------------------+ |
|                                                                   |
| Dispatch note (optional): [_____________________________________] |
+-------------------------------------------------------------------+
```

- **Key UI Rules**:
  - **Compact Status Header**: Single horizontal bar displaying `<Zone> · <ShortTrade>` on the left and a concise two-part count chip (`2 Available · 1 Busy`) on the right.
  - **Available Now Section (Top)**: Lists all `AVAILABLE` technicians sorted by ETA / match score. Each row shows avatar initials, full name, verified license + ETA metadata (1 single line), a green **`Available`** badge, and a crisp one-click **`Assign`** button (`disabled` while a dispatch request is in flight, displaying `Assigning…` on the active row).
  - **Currently Busy Section (Below)**: Lists all `ON_JOB` / `TRAVELLING` technicians in the same `(zone, trade)` with slightly muted row opacity (`opacity-80`), an amber/rose **`Busy · WO-XXXX`** pill badge (using `formatWorkOrderCode` or backend `activeWorkOrderCode`), and a clearly disabled button (`Busy` / `disabled`, `aria-disabled="true"`).
  - **Optional Dispatch Note**: Single compact `<input>` (not a tall textarea) below the lists so one-click `Assign` passes the note if typed without adding extra modal clicks.
  - **Cross-Zone Fallback**: If a work order belongs to a zone outside `Mirpur 1` / `Mirpur 2` (or if 0 technicians are available in that zone), the panel cleanly shows available certified technicians from the nearest hub with a subtle `Cross-zone` tag — never a dead end.
  - **Lenis Scroll Safety**: Modals and drawers hosting `ZoneTradeMatchPanel` include `data-lenis-prevent` on their scrollable container so wheel scrolling works natively inside the modal.

---

### 3.4 Dispatcher Portal — `LiveZoneAvailabilityBoard.tsx`

Embedded in `DispatcherDashboard.tsx` directly below the 4 metric KPI cards (above the charts/ledger) so reviewers see live zone + trade availability immediately upon opening the Dispatcher portal:

```text
+------------------------------------------------------------------------+
| Live Zone Availability                 [ Mirpur 1 | Mirpur 2 ]  [All]  |
|                                        Trade: [ All 7 Trades       v ] |
+------------------------------------------------------------------------+
| Mirpur 1 · 14 Available · 7 Busy                                       |
+------------------------------------------------------------------------+
| [ Electrical & Power  ]   2 Available · 1 Busy    > (click to expand)  |
|   Available: Rafiqul Islam, Hasan Mahmud                               |
|   Busy:      Kamrul Hasan (WO-4101)                                    |
+------------------------------------------------------------------------+
| [ AC, HVAC & Cooling  ]   2 Available · 1 Busy                         |
| ...                                                                    |
+------------------------------------------------------------------------+
```

- **Two Compact Views (Auto-Adapting by Filter)**:
  1. **Trade = `"ALL"` (Overview Grid)**: Clean responsive 2-column (or 3-column on `xl`) compact card grid — one mini-card per canonical trade for the selected zone (`Mirpur 1` or `Mirpur 2`). Each card displays:
     - Trade title + right-aligned `2 Avail · 1 Busy` pills.
     - 3 compact single-line technician rows (green dot + name + `Available` badge for the 2 free techs; amber/rose dot + name + `Busy · WO-...` badge for the 1 busy tech).
     - Clicking any trade card filters directly into that trade's focused view.
  2. **Specific Trade Selected (Focused Strip)**: Displays the exact **`ZoneTradeMatchPanel`** (in read-only / live-status mode, or quick-filter link to open work orders) for `(selectedZone, selectedTrade)`.
- **Live Sync**: Whenever a dispatcher assigns a technician in `DispatcherDashboard.tsx`, `loadDashboardData()` refreshes both active work orders and `LiveZoneAvailabilityBoard` so the newly assigned technician immediately flips from **`Available`** → **`Busy · WO-...`** live on screen during the defense demo!

---

## 4. Dark & Light Theme Token Contract

All components strictly use existing VoltOps Tailwind + CSS variable tokens (`src/index.css`) to maintain WCAG 2.2 AA contrast in both light and dark modes with zero custom hardcoded colors outside the VoltOps palette:

| Element | Light Theme Classes | Dark Theme Classes |
|---|---|---|
| **Board / Panel Surface** | `bg-white border border-slate-300 shadow-md` | `dark:bg-zinc-900 dark:border-white/10 dark:shadow-none` |
| **Inner Section / Well** | `bg-slate-50 border border-slate-200` | `dark:bg-zinc-950 dark:border-white/5` |
| **Header / Primary Text** | `text-slate-950` (`--text-primary`) | `dark:text-zinc-50` |
| **Secondary / Meta Text** | `text-slate-600` (`--text-secondary`) | `dark:text-zinc-400` |
| **Zone Segmented Toggle (Active)** | `bg-emerald-600 text-white shadow-xs` | `dark:bg-[#10b981] dark:text-zinc-950` |
| **Zone Segmented Toggle (Idle)** | `bg-slate-100 text-slate-700 hover:bg-slate-200` | `dark:bg-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-200` |
| **`Available` Badge** | `bg-emerald-50 text-emerald-800 border border-emerald-300` | `dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30` |
| **`Available` Status Dot** | `bg-emerald-600` | `dark:bg-emerald-400` |
| **`Busy · WO-...` Badge** | `bg-amber-50 text-amber-800 border border-amber-300` *(or rose accent for urgent)* | `dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30` |
| **`Busy` Status Dot** | `bg-amber-500` | `dark:bg-amber-400` |
| **One-Click `Assign` Button** | `bg-emerald-600 hover:bg-emerald-700 text-white` | `dark:bg-[#10b981] dark:hover:bg-[#34d399] dark:text-zinc-950` |
| **Disabled Busy Button** | `bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed` | `dark:bg-zinc-800/60 dark:text-zinc-500 dark:border-white/5 cursor-not-allowed` |
| **Row Hover (Available)** | `hover:border-emerald-400 hover:bg-emerald-50/40` | `dark:hover:border-emerald-500/40 dark:hover:bg-emerald-500/5` |
| **Modal Backdrop** | `bg-black/60 backdrop-blur-sm` | `bg-black/60 backdrop-blur-sm` |

---

## 5. Backend Zone + Trade Availability API Consumption

### 5.1 Primary Endpoints & Query Contract

The frontend `dispatcherService.ts` will consume the backend Zone + Trade Availability API with resilient payload normalization so minor backend shape variations never break the UI:

#### A. Zone + Trade Live Availability Endpoint
- **Preferred endpoint**: `GET /api/dispatcher/availability`
  - Query params:
    - `zone?: string` — e.g. `"Mirpur 1"` or `"Mirpur 2"` (optional when loading all zones)
    - `category?: ServiceCategory` — canonical trade name (optional; omit to load all 7 trades for the selected zone)
    - `workOrderId?: string` — optional context for ETA/match-score enrichment during assignment
- **Secondary fallback endpoint (during assignment)**: `GET /api/dispatch/match/:workOrderId`
  - Used if `/dispatcher/availability` is not yet mounted (unmounted 404), normalizing any returned `available` / `busy` or `candidates` arrays into the same `ZoneTradeAvailabilityResponse` shape.

#### B. Expected Live JSON Response Shape (Normalized)
```json
{
  "success": true,
  "data": {
    "zone": "Mirpur 1",
    "category": "CCTV and security",
    "summary": {
      "total": 3,
      "available": 2,
      "busy": 1
    },
    "available": [
      {
        "technicianId": "tech-m1-cctv-1",
        "employeeId": "EMP-M1-C01",
        "name": "Mahmudul Hasan",
        "designation": "Security Systems Engineer",
        "zone": "Mirpur 1",
        "category": "CCTV and security",
        "status": "AVAILABLE",
        "isAvailable": true,
        "activeJobCount": 0,
        "activeWorkOrderId": null,
        "activeWorkOrderCode": null,
        "etaMinutes": 16,
        "matchScore": 98,
        "licenseVerified": true
      }
    ],
    "busy": [
      {
        "technicianId": "tech-m1-cctv-3",
        "employeeId": "EMP-M1-C03",
        "name": "Tanvir Ahmed",
        "designation": "CCTV & Access Tech",
        "zone": "Mirpur 1",
        "category": "CCTV and security",
        "status": "ON_JOB",
        "isAvailable": false,
        "activeJobCount": 1,
        "activeWorkOrderId": "clxyz...",
        "activeWorkOrderCode": "WO-4103",
        "etaMinutes": null,
        "matchScore": null,
        "licenseVerified": true
      }
    ]
  }
}
```

#### C. Multi-Trade Zone Board Response Shape (`category` omitted)
When `GET /api/dispatcher/availability?zone=Mirpur%201` is called without `category`:
- Accepts either:
  1. `{ data: { zone, trades: ZoneTradeAvailabilityResponse[] } }` (pre-grouped by backend), **or**
  2. `{ data: TechnicianRow[] }` (flat array of technicians in that zone, which `normalizeZoneAvailability()` deterministically groups into the 7 canonical trades and partitions into `available` vs `busy`).
- Partitioning rule (single source of truth in `dispatcherService.ts`):
  - **`available`**: `status === "AVAILABLE"` AND `(activeJobCount ?? 0) === 0` AND `!activeWorkOrderCode`.
  - **`busy`**: `status === "ON_JOB" || status === "TRAVELLING"` OR `(activeJobCount ?? 0) > 0` OR Boolean(`activeWorkOrderCode`).
  - Technicians who are `OFF_DUTY`, `ON_LEAVE`, or `UNAVAILABLE` are excluded from both active dispatch lists.

### 5.2 Customer Request & Assignment Write Contracts
1. **Create Request**: `POST /api/requests`
   - Sends `zone` alongside `facilityAddress`, `category`, `assetName`, `problemTitle`, `problemDescription`, `priority`.
   - If the backend rejects unknown fields in strict Zod schemas, `customerService.ts` ensures `facilityAddress` always includes the selected zone (e.g. `"Block C, Mirpur 1, Dhaka"` or `"Mirpur 1, Dhaka"`) so both explicit `zone` and address-based zone extraction resolve cleanly.
2. **Assign Technician**: `PATCH /api/work-orders/:workOrderId/assign`
   - Payload: `{ workOrderId, technicianId, dispatcherNotes }`.
   - Guardrails:
     - Frontend disables the Assign button for all `busy` technicians (`isAvailable === false`).
     - Service layer additionally throws `DispatcherApiError` (`code: "TECHNICIAN_BUSY"`) in offline mode if an attempt is made to assign a technician already marked `ON_JOB` / `TRAVELLING` with an active work order in the zone demo pool.
   - On success: callers immediately re-fetch both work orders and zone availability so the newly assigned technician transitions from **Available Now** (`2 Available · 1 Busy`) to **Currently Busy** (`1 Available · 2 Busy`, showing `Busy · WO-XXXX`).

### 5.3 Error Classification & Offline Preview Discipline
`getZoneTradeAvailability()` strictly reuses `handleDispatcherHttpError`:
- **401 / 403 / 5xx / 400**: Throws `DispatcherApiError` and displays an honest inline error + Retry button (never silently fakes live data).
- **Network Error or Confirmed Unmounted Route (`404 Route not found` / `Cannot GET`)**: Falls back deterministically to the synchronized local `operationalStore` + `MIRPUR_ZONE_TECHNICIANS` baseline (2 `AVAILABLE`, 1 `BUSY` with `WO-...` per `(zone, trade)`), marking `isOffline: true` and persisting local assignments across views during the session.

---

## 6. Risk Controls & Non-Regression Guarantees

1. **Zero Breaking Changes to Legacy Data**: Existing EPZ, Gazipur, and Tejgaon work orders, service requests, and technicians remain untouched; `Mirpur 1` and `Mirpur 2` extend the zone list cleanly.
2. **Zero UI Bloat**: Every row in `ZoneTradeMatchPanel` and `LiveZoneAvailabilityBoard` is capped at 2 short lines (Name + Badge/Action on line 1; minimal metadata on line 2). No explanatory paragraphs or marketing copy.
3. **Single Assignment Component**: Replacing the duplicated modal lists in `WorkOrders.tsx` and `DispatcherDashboard.tsx` with `<ZoneTradeMatchPanel />` guarantees identical UX across every dispatch entry point.
4. **Test Stability**: All 117 existing automated tests continue passing alongside new unit tests covering zone extraction, `(zone, trade)` partitioning, busy-tech protection, and API error handling.
