# VoltOps Live Zone + Trade Technician Availability — Implementation Plan

> **Status**: Ready for Implementation (Zero application code modified yet)
> **Design Reference**: [ZONE_AVAILABILITY_DESIGN.md](file:///e:/BUBT-CSE-4th%20yr/SDP-4/VoltOps/voltops-frontend/voltops-frontend/docs/ZONE_AVAILABILITY_DESIGN.md)
> **Branch Target**: `feat/zone-trade-availability` (branched from `main`)

---

## Step-by-Step Implementation Checklist

### Phase 1 — Zone Configuration & Shared Types
- [ ] **`src/config/operationalReach.ts`**
  - Add `ServiceZoneOption` interface, `SERVICE_ZONES` (`Mirpur 1`, `Mirpur 2`, `EPZ Industrial Core`, `Gazipur Industrial Zone`, `Tejgaon Hub`, `Uttara`), and `LIVE_AVAILABILITY_ZONES = ["Mirpur 1", "Mirpur 2"] as const`.
  - Add `TRADE_SHORT_LABELS: Record<ServiceCategory, string>` for compact single-line panel headers (`CCTV & Security`, `Electrical & Power`, etc.).
  - Add pure helper `extractZoneFromAddress(address?: string | null, explicitZone?: string | null): string | null` that matches `Mirpur 1`, `Mirpur 2`, and legacy hubs case-insensitively without colliding `Mirpur 1` with `Mirpur 10`/`Mirpur 2`.
- [ ] **`src/types/index.ts`**
  - Add optional `zone?: string` to `ServiceRequest`, `WorkOrder`, and `TechnicianProfile`.
  - Add optional `activeWorkOrderId?: string | null` and `activeWorkOrderCode?: string | null` to `TechnicianProfile`.
- [ ] **`src/types/dispatcher.ts`**
  - Add `ZoneTechnicianAvailability` (`technicianId`, `employeeId`, `name`, `designation`, `zone`, `category`, `status`, `isAvailable`, `activeJobCount`, `activeWorkOrderId`, `activeWorkOrderCode`, `etaMinutes`, `matchScore`, `licenseVerified`).
  - Add `ZoneTradeAvailabilityGroup` (`zone`, `category`, `shortTradeLabel`, `availableCount`, `busyCount`, `available: ZoneTechnicianAvailability[]`, `busy: ZoneTechnicianAvailability[]`).
  - Extend `TechnicianRecommendation` with optional `zone?: string`, `activeWorkOrderCode?: string | null`, and `isAvailable?: boolean`.

### Phase 2 — Service Layer, Backend API Consumption & Deterministic Fallback
- [ ] **`src/services/mockDispatcherData.ts`**
  - Export deterministic `buildMirpurZoneTechnicians()` (or `MIRPUR_ZONE_TECHNICIANS`) seeding **3 verified technicians** for each `(zone, trade)` across **`Mirpur 1`** & **`Mirpur 2`** × all **7 canonical trades** (42 total):
    - 2 `AVAILABLE` technicians (`activeJobCount: 0`, `activeWorkOrderCode: null`, unexpired verified license).
    - 1 `BUSY` technician (`status: "ON_JOB"`, `activeJobCount: 1`, realistic `activeWorkOrderCode` e.g. `WO-4101`..`WO-4114`, unexpired verified license).
  - Keep existing `INITIAL_SERVICE_REQUESTS`, `INITIAL_WORK_ORDERS`, and `INITIAL_FIELD_TECHNICIANS` intact so legacy tests remain unaffected.
- [ ] **`src/services/customerService.ts`**
  - Add `zone?: string` to `CreateServiceRequestDTO`.
  - In `createRequest()`, include `zone` in the `POST /requests` payload and ensure `facilityAddress` incorporates the selected zone when not already present.
  - Store `zone` on the locally created `ServiceRequest` in `operationalStore`.
- [ ] **`src/services/dispatcherService.ts`**
  - Update `normalizeServiceRequest()` and `normalizeWorkOrder()` to populate `zone` via `extractZoneFromAddress(facilityAddress, raw.zone ?? raw.serviceRequest?.zone)`.
  - Update `convertRequestToWorkOrder()` to carry `zone` from the `ServiceRequest` onto the generated `WorkOrder`.
  - Add `normalizeZoneAvailabilityPayload()` helper supporting grouped (`{ zone, available, busy }`, `{ zone, trades }`) and flat technician array API responses, partitioning deterministically into `available` vs `busy` with `activeWorkOrderCode`.
  - Add `dispatcherService.getZoneTradeAvailability(params: { zone: string; category?: ServiceCategory; workOrderId?: string })`:
    - Calls `GET /api/dispatcher/availability` with `{ zone, category, workOrderId }`.
    - Enforces `handleDispatcherHttpError` (propagates 401/403/5xx/400; falls back cleanly only on network error or unmounted 404).
    - In offline fallback, queries the synchronized local roster (base + Mirpur 1/2 pool) and reconciles live assignments from `operationalStore.getWorkOrders()` so newly assigned work orders immediately move a technician from `available` → `busy` with the new `WO-XXXX` code.
  - Ensure `assignTechnician()` updates local Mirpur-pool technicians cleanly and rejects assigning a technician already `BUSY` on an active job when `strictSingleJob` / zone-demo guard applies.

### Phase 3 — Customer Service Request Zone Selector
- [ ] **`src/pages/customer/NewServiceRequest.tsx`**
  - Add `selectedZone` state (default `"Mirpur 1"`) and optional `facilityDetail` input state.
  - Render a clean, compact **Facility Zone** section at the top of the form:
    - Quick-select pill buttons for **`Mirpur 1`** and **`Mirpur 2`** (highlighted in emerald when active) beside a dropdown containing all `SERVICE_ZONES` (`Mirpur 1`, `Mirpur 2`, `EPZ Industrial Core`, `Gazipur Industrial Zone`, `Tejgaon Hub`, `Uttara`).
    - Compact single-line street/building address field (optional; defaults cleanly to `"<Zone>, Dhaka"`).
  - Pass `zone: selectedZone` and structured `facilityAddress` to `customerService.createRequest(...)`.
  - Keep all 7 canonical trade cards, asset selector, urgency selector, and Plan A/B/C/D SLA summary intact.

### Phase 4 — Reusable Minimal Dispatcher Components
- [ ] **`src/components/dispatcher/ZoneTradeMatchPanel.tsx`** *(New)*
  - Props: `zone`, `category`, `workOrderId?`, `availability: ZoneTradeAvailabilityGroup | null`, `isLoading`, `error?`, `onRetry?`, `onAssign?: (tech: ZoneTechnicianAvailability, notes?: string) => Promise<void>`, `assigningTechId?: string | null`, `readOnly?: boolean`.
  - Layout:
    1. Compact status header: `<Zone> · <ShortTrade>` on the left, `X Available · Y Busy` pill badges on the right.
    2. **Available Now** section: green `Available` badge + one-click `Assign` button per row (or status-only when `readOnly`).
    3. **Currently Busy** section right below: amber/rose `Busy · WO-XXXX` badge + disabled button (`Busy`, `disabled`) per row.
    4. Optional compact single-line dispatch note input (shown only when `onAssign` is provided).
  - Full VoltOps dark & light theme styling per Section 4 of `ZONE_AVAILABILITY_DESIGN.md`.
- [ ] **`src/components/dispatcher/LiveZoneAvailabilityBoard.tsx`** *(New)*
  - Filter controls:
    - Zone segmented toggle: **`Mirpur 1`** | **`Mirpur 2`**.
    - Trade filter `<select>`: `All 7 Trades` + each of the 7 `CANONICAL_SERVICE_CATEGORIES`.
    - Live refresh button + compact aggregate pill (`14 Available · 7 Busy`).
  - Body:
    - When `Trade === "ALL"`: clean responsive grid of 7 compact trade cards showing the 2 `Available` technicians (green dot/badge) and 1 `Busy · WO-...` technician (amber/rose dot/badge); clicking a card drills into that trade.
    - When a specific trade is selected: renders `<ZoneTradeMatchPanel readOnly />` for `(selectedZone, selectedTrade)`.
  - Exposes a `refreshKey` prop so parent pages (`DispatcherDashboard.tsx`) trigger an immediate live refresh after any assignment.

### Phase 5 — Dispatcher Portal Integration
- [ ] **`src/pages/dispatcher/WorkOrders.tsx`**
  - Show a compact zone tag (`Mirpur 1`, `Mirpur 2`, etc.) on unassigned/active work order cards when resolved.
  - Upgrade the Assignment Modal (`handleOpenAssign`):
    - Fetch `dispatcherService.getZoneTradeAvailability({ zone, category: wo.category, workOrderId: wo.id })` (falling back to `getMatchingTechnicians` if zone is unrecognized).
    - Render `<ZoneTradeMatchPanel />` with one-click `Assign` triggering `dispatcherService.assignTechnician(...)`, showing confirmation, and refreshing work orders.
    - Add `data-lenis-prevent` to the Assignment Modal and Order Details Drawer scroll containers.
- [ ] **`src/pages/dispatcher/DispatcherDashboard.tsx`**
  - Embed `<LiveZoneAvailabilityBoard refreshKey={availabilityRefreshKey} />` directly below the 4 metric KPI cards.
  - Add `Mirpur 1` and `Mirpur 2` options to the top Branch/Zone filter dropdown.
  - Replace the duplicate flat Assignment Modal list with `<ZoneTradeMatchPanel />` (sharing exact behavior with `WorkOrders.tsx`), incrementing `availabilityRefreshKey` on successful assignment so the board updates live.
  - Add `data-lenis-prevent` to modals.
- [ ] **`src/pages/dispatcher/ServiceRequests.tsx`**
  - Display the request's `zone` chip cleanly in the request table and detail slide-over drawer.
  - Inside the Triage Modal, load and display a compact `<ZoneTradeMatchPanel />` for `(triageRequest.zone, triageRequest.category)`:
    - Lets the dispatcher inspect who is `Available` vs `Busy · WO-...` right at triage time.
    - Supports one-click **"Convert & Assign"** directly from an available technician row (converts request → work order → assigns technician in one seamless flow), while preserving the existing **"Generate Work Order & Dispatch"** button.
  - Add `data-lenis-prevent` to the Triage Modal and Detail Drawer.
- [ ] **`src/pages/dispatcher/TechnicianRoster.tsx`**
  - Add `Mirpur 1` and `Mirpur 2` to `HUB_OPTIONS` and branch filter dropdown for cross-page consistency.

---

## Automated Test & Verification Checklist

### Unit & Integration Tests
- [ ] **Create `tests/zoneAvailability.test.mjs`**:
  1. `extractZoneFromAddress`: accurately detects `Mirpur 1`, `Mirpur 2`, `EPZ`, `Gazipur`, `Tejgaon`, `Uttara`, and does not misclassify `Mirpur 10` as `Mirpur 1`.
  2. Deterministic offline matrix: verifies all 14 `(Mirpur 1 | Mirpur 2) × 7 canonical trades` cells contain exactly **3 verified technicians** — **2 `AVAILABLE`** and **1 `BUSY`** with a valid `WO-...` code.
  3. Live API normalization: verifies both pre-grouped backend payloads (`{ available, busy }`) and flat technician arrays partition accurately into `available` vs `busy` while excluding `OFF_DUTY` / `ON_LEAVE`.
  4. Assignment state transition: assigning an `AVAILABLE` technician in `(Mirpur 1, CCTV and security)` transitions that cell from `2 Available · 1 Busy` → `1 Available · 2 Busy` with the newly assigned `WO-...` badge.
  5. Busy guard: attempting to assign a `BUSY` technician is rejected with an explicit error (and disabled in UI).
  6. HTTP error propagation: 401/403/500 responses from `GET /dispatcher/availability` throw `DispatcherApiError` (no silent fallback); unmounted 404 / network error falls back cleanly.
  7. Source contract checks: verifies `NewServiceRequest.tsx` includes `Mirpur 1` / `Mirpur 2` selection, `ZoneTradeMatchPanel.tsx` renders `Available Now`, `Currently Busy`, `Busy ·`, and `disabled` on busy buttons, and `DispatcherDashboard.tsx` mounts `LiveZoneAvailabilityBoard`.
- [ ] **Update `tests/dispatcherService.test.mjs`** (only if needed to keep mocks aligned with new optional `zone` fields — zero weakened assertions).

### Build & Suite Verification Gate
- [ ] Run `npm run build` (`tsc && vite build`) — must pass with **0 TypeScript or Vite errors**.
- [ ] Run `npm test` (`node --test tests/*.test.mjs`) — **100% pass rate** (all existing 117 tests + new `zoneAvailability.test.mjs`).

### Manual Defense-Demo Smoke Walkthrough (Light & Dark Themes)
- [ ] **Customer Flow (`/customer/requests/new`)**:
  1. Select **`Mirpur 1`** and **`CCTV and security`** (and test **`Mirpur 2`** + another trade), submit request.
  2. Confirm request displays `Mirpur 1` in Dispatcher `ServiceRequests.tsx`.
- [ ] **Dispatcher Triage & Assignment (`/dispatcher`, `/dispatcher/requests`, `/dispatcher/work-orders`)**:
  1. Open **Live Zone Availability Board** on `/dispatcher`: switch between `Mirpur 1` and `Mirpur 2` and filter across all 7 trades — verify every cell shows `2 Available · 1 Busy` with `WO-...` on the busy tech.
  2. Click **Assign** on the new `Mirpur 1 · CCTV & Security` work order:
     - Verify header: `Mirpur 1 · CCTV & Security — 2 Available · 1 Busy`.
     - Verify **Available Now** (2 rows, green `Available` badge, active `Assign` button).
     - Verify **Currently Busy** (1 row, amber/red `Busy · WO-...` badge, disabled button).
  3. Click one-click **`Assign`** on an available technician:
     - Verify work order moves to `Assigned`.
     - Verify Live Zone Availability Board updates live to `1 Available · 2 Busy` with the new `WO-...` badge.
  4. Toggle **Dark** and **Light** themes across desktop (`1440px`) and mobile (`375px`) viewports; confirm zero horizontal overflow, crisp badge contrast, and native scroll inside modals (`data-lenis-prevent`).
