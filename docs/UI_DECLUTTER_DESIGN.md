# UI Declutter & Anti-AI-Slop Design Specification (V1)

> **Scope**: `VoltOps-Frontend` — Landing Page, Fair Billing, Checkout, Receipt Modal, Customer Dashboard, Dispatcher Dashboard + dedicated `/dispatcher/availability` page, and Service Requests Triage Modal.
> **Standard**: Strictly enforces the **ANTI-AI-SLOP & MINIMAL COPY RULE** in `AGENTS.md`.

---

## 1. Landing Page — 7 Service/Trade Feature Cards (`src/pages/LandingPage.tsx`)

### Current Problems
- Every single one of the 7 cards in `CORE_SERVICES` repeats the identical `30–40 Min SLA` badge pill.
- Every card stacks 3 redundant bottom capability tags (`Generators`, `Switchgear`, `Panels`, etc.) below a verbose 2–3 line description.

### Target Design
- **Remove** the `slaBadge` pill from all 7 cards.
- **Remove** the 3 bottom `capabilities` pills from all 7 cards.
- **Card Structure**: Icon box + Title + **1 crisp line (5–7 words)**, centered, clean padding (`p-5 sm:p-6`), keeping the existing `SpotlightCard` hover lift and subtle emerald border highlight.
- **Exact 1-Line Copy (5–7 words each)**:
  1. **Electrical & Power** — `Switchgear, panels, and backup power repairs.` (6 words)
  2. **AC, HVAC & Cooling** — `Chillers, split units, and airflow servicing.` (6 words)
  3. **CCTV & Security** — `Cameras, biometric access, and alarm systems.` (6 words)
  4. **Networking & Hardware** — `Racks, managed switches, and fiber cabling.` (6 words)
  5. **IT & Software Support** — `Workstations, POS terminals, and system recovery.` (6 words)
  6. **Plumbing & Water Systems** — `Booster pumps, water mains, and drainage.` (6 words)
  7. **Facility Maintenance** — `Auto doors, roll-up shutters, and upkeep.` (6 words)

---

## 2. Landing Page — Plain-English Billing Section (`src/components/FairBillingPolicy.tsx`)

### Current Problems
- Corporate/jargon header (`Fair Billing Policy` / `Transparent pricing before any tool touches your facility`) and verbose policy titles (`Flat-Rate Price Book`, `Inspection + Capped Quote`).

### Target Design
- **Eyebrow**: `HOW BILLING WORKS`
- **Heading**: `Simple, fair pricing`
- **3 Native `SpotlightCard` Policy Cards** (Title `<= 4` words + 1 plain-English sentence `<= 14` words):
  1. **Fixed job prices** — `Same set price whether a standard repair takes 15 minutes or 2 hours.`
  2. **Upfront quote first** — `৳350 inspection for complex issues. Approve the quote before work starts.`
  3. **7-day free fix** — `If the same issue returns within 7 days, we fix it free.`
- Keep the sleek `Standard rate card` toggle + collapsible 3-column `Standard Rate Card` directly below unchanged.

---

## 3. Checkout Page (`src/pages/customer/Checkout.tsx`)

### Current Problems
- Repeats Pay-As-You-Go terms in **4 places** on the same screen:
  1. The `Plan A` selector card.
  2. The `Billing Model / Coverage Schedule` summary rows below the plan cards.
  3. The green `Zero Monthly Retainer — Pay Per Job` callout box.
  4. The 4-bullet `Instant Pay-As-You-Go Activation` box above the CTA (containing banned jargon `"Unbounded"`).
- Cluttered page header badge (`Plan Selection Verified`) and verbose subtitle.

### Target Design
- **Header**: Clean title `Confirm Coverage Plan` + 1 short line (`Choose your plan and confirm facility details.`). Remove the unnecessary `Plan Selection Verified` pill.
- **Left Column (`lg:col-span-7`)**:
  1. **Compact 3-Plan Selector** (`Pay-As-You-Go`, `Office Care`, `24/7 Priority`) — remove the redundant `Billing Model / Coverage Schedule / Preventive Checkups` summary rows below the cards.
  2. **Billing Schedule Toggle** — shown **only** for paid plans (`Monthly` vs `Annual · 10% off`). For Pay-As-You-Go, **remove** the green `Zero Monthly Retainer — Pay Per Job` callout block completely.
  3. **Facility Details Form** — clean 2-column inputs (Facility Name, Manager Name, Email, Phone, Address) with concise labels (`Phone` instead of `Direct Dispatch Hotline Phone`, `Address` instead of `Facility Physical Address`).
- **Right Column (`lg:col-span-5`)**:
  - **Minimal Order Summary**:
    - `Plan` row (`Pay-As-You-Go` / `Office Care` / `24/7 Priority` + base amount)
    - `Subtotal` row (only for paid plans where `baseAmount > 0`)
    - `VAT (5%)` row (only if `vatAmount > 0`)
    - `Total Due Today` row (`৳0` for Pay-As-You-Go, exact BDT total for paid plans)
    - **1 short helper line** for Pay-As-You-Go: `৳350 visit fee applies per job.`
  - **Payment & CTA**:
    - **Pay-As-You-Go**: Remove the entire 4-bullet `Instant Pay-As-You-Go Activation` box. Render the clean primary CTA directly (`Activate Pay-As-You-Go`).
    - **Paid Plans**: Clean gateway radio list (`SSLCommerz`, `bKash`, `Nagad`, `Rocket`) + primary CTA (`Continue to Payment`).
  - Keep existing SSLCommerz redirect, direct activation, offline fallback, and success state flows intact.

---

## 4. Receipt Modal (`src/components/DemonstrationReceiptModal.tsx`)

### Current Problems
- Renders banned robotic/internal labels: `COMMERCIAL FACILITY COORDINATION`, `ACTIVE_FREE` / `DEMO_PAID`, `5% Prototype Rate`, and a giant amber warning banner (`Demonstration Receipt: Simulated subscription checkout in Local Preview Mode...`).
- Shows redundant `৳0` Subtotal and `৳0` VAT rows when `totalAmount === 0`.

### Target Design
- **Header**:
  - Left: `VoltOps` logo mark + `VoltOps` title (remove `COMMERCIAL FACILITY COORDINATION`).
  - Right: Human-readable status pill (`Active` when `ACTIVE_FREE` or `PAID`, `Paid` when `DEMO_PAID` — never raw enum strings like `ACTIVE_FREE`) + short receipt reference (`formatShortRef(purchase.receiptId)` or clean `purchase.receiptId`).
- **Preview Notice**: Replace the bulky amber banner with a single subtle, understated footer/top line: `Preview mode — no payment charged.` (only rendered for preview/demo purchases).
- **Facility & Date Row**: Clean 2-column metadata (`Facility` on left, `Date` & `Method` on right).
- **Itemized Breakdown**:
  - Clean table (`Plan`, `Coverage`, `Amount`).
  - When `purchase.totalAmount === 0`: hide redundant `Subtotal (৳0)` and `VAT (৳0)` rows — show only `Total Due Today: ৳0`.
  - When `purchase.totalAmount > 0`: show `Subtotal`, `VAT (5%)` (never `5% Prototype Rate`), and `Total Paid`.
- Keep Print / Save as PDF, Open Customer Portal, and Close actions clean.

---

## 5. Customer Dashboard Plan Card (`src/pages/CustomerDashboard.tsx`)

### Current Problems
- Pay-As-You-Go card currently shows a redundant green badge (`Pay-As-You-Go`), clunky title (`Pay-Per-Job (No Visit Cap)`), verbose SLA line (`৳0/mo · ৳350 inspection + Flat-Rate pricing`), and `Fair Billing →` link.

### Target Design
- **Pay-As-You-Go State**:
  - Left visual block: Crisp `৳0 /mo` badge.
  - Right content:
    - Top row: Clean title `Pay-As-You-Go` + subtle `Rates →` link (opens the Fair Billing / Standard Rate Card modal).
    - Subtitle: 1 short line — `৳350 visit fee · Pay per job`.
- **Paid Plan State** (`Office Care` / `24/7 Priority`):
  - Keep the clean SVG ring gauge, plan title, remaining visits count, concise SLA line, and `Rates →` link.

---

## 6. Dispatcher Dashboard + New Dedicated Page (`/dispatcher/availability`)

### Current Problems
- `DispatcherDashboard.tsx` embeds the massive 7-card `LiveZoneAvailabilityBoard` directly between the KPI strip and the `Work Orders by Status` / `Trade Capacity` charts, pushing operational charts far below the fold.
- The 7-card grid in `LiveZoneAvailabilityBoard` uses 3 columns (`xl:grid-cols-3`), leaving 1 awkward orphan card on the 3rd row.

### Target Design
1. **Dispatcher Dashboard (`src/pages/dispatcher/DispatcherDashboard.tsx`)**:
   - **Remove** `<LiveZoneAvailabilityBoard />` from the dashboard overview so KPI cards + `Work Orders by Status` + `Trade Capacity` sit cleanly above the fold.
   - **Add** a compact **1-row Zone Status Strip** right below the 4 KPI cards:
     - Left: Live counts for both zones — e.g. `Mirpur 1: 14 free · 7 busy` | `Mirpur 2: 14 free · 7 busy` (hydrated via `dispatcherService.getTechnicianAvailability` for `Mirpur 1` and `Mirpur 2`).
     - Right: Clean link `Open Zone Board →` pointing to `/dispatcher/availability`.
2. **New Dedicated Page (`src/pages/dispatcher/ZoneAvailability.tsx`)**:
   - Mounted at `/dispatcher/availability` in `src/App.tsx` (protected for `DISPATCHER` role, lazy-loaded).
   - Linked in `src/components/Layout.tsx` Dispatcher sidebar as **`Zone Availability`** (placed right below `Technicians` or `Work Orders` with `MapPinIcon`).
   - Clean, full-width operational view:
     - Header bar: Zone segmented toggle (`Mirpur 1` | `Mirpur 2`) + Trade filter (`All Trades` + 7 short trade names) + live `Available` / `Busy` summary pills.
     - Body: Clean, structured **compact table** (Trade | Available Technicians | Currently Busy | Capacity) when viewing `All Trades` — **zero orphan cards**, instant scanning, clickable rows to drill into a single trade's `ZoneTradeMatchPanel`.

---

## 7. Service Requests Triage Modal (`src/pages/dispatcher/ServiceRequests.tsx` & `src/components/dispatcher/ZoneTradeMatchPanel.tsx`)

### Current Problems
- Modal header displays banned jargon (`Dispatcher intake & work order generation`) and raw database CUID (`Triage breakdown: cmy87hi4a0009xorh2zff5r0p`).
- Request snapshot card dumps 5+ verbose lines (full plan description, address, asset + full canonical trade, problem title, italic quoted essay).
- `ZoneTradeMatchPanel` shows multi-line job descriptions under busy technicians and noisy extra text.

### Target Design
1. **Shared Short Reference Helper (`src/services/dispatcherService.ts`)**:
   - Export `formatShortRequestRef(id: string): string` (e.g. `cmy87hi4a0009xorh2zff5r0p` → `#5R0P`, `req-101` → `#101`, `REQ-204` → `#204`) so raw CUIDs/UUIDs never appear in any modal heading or badge.
2. **Triage Modal (`src/pages/dispatcher/ServiceRequests.tsx`)**:
   - **Header**: Clean title `Assign Technician` + subtle monospace pill `#5R0P` (using `formatShortRequestRef(triageRequest.id)`). Remove `Dispatcher intake & work order generation` and `Triage breakdown: ...`.
   - **Request Summary Box**: Strictly 2–3 clean lines:
     - Line 1: **Facility** (`triageRequest.customerName`) + concise plan pill (`Pay-As-You-Go` / `Office Care` / `24/7 Priority`).
     - Line 2: **Zone · Trade** (e.g., `Mirpur 1 · CCTV`).
     - Line 3: **Issue** (1-line truncated `triageRequest.problemTitle || triageRequest.assetName`).
   - Primary footer button: `Create Work Order` (instead of `Generate Work Order & Dispatch`).
3. **Compact Match Panel (`src/components/dispatcher/ZoneTradeMatchPanel.tsx`)**:
   - **Available rows**: Initials avatar, **Name**, green `Available` badge, one-click `Assign` button.
   - **Busy rows**: Initials avatar, **Name**, amber `Busy · WO-...` badge (or `Busy`), disabled `Busy` button — **remove** the multi-line `woTitle · tech.zone` job essay underneath busy technicians.
   - Keep `compact` layout razor-clean in both light and dark modes.
