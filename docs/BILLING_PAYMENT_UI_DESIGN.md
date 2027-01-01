# VoltOps Unified Billing & Payment UI Design

> **Strict `AGENTS.md` Anti-AI-Slop & Minimal UI Rules (Mandatory for Every Screen Below)**
> 1. **Minimal text only** — no explanatory paragraphs, no multi-sentence policy disclaimers, no corporate essays.
> 2. **Zero repetitive banners** — never state the same fee, plan rule, or total twice on one screen.
> 3. **Zero decorative status dots** (`w-2 h-2 rounded-full` / `●`) inside pills, badges, or headings.
> 4. **Zero raw CUIDs/UUIDs** — always format short human-readable codes (`INV-XXXX`, `WO-XXXX`, `SR-XXXX`).
> 5. **Plain everyday English** — no internal jargon (`PAYMENT_DUE`, `ACTIVE_FREE`, `Visit / Labor Fee`, `Commercial Facility Coordination`).
> 6. **Theme parity** — crisp light and dark mode contrast using VoltOps tokens (`#1F4B5B` / emerald primary, rose due, slate neutral).

---

## 1. End-to-End Billing Rules (Deterministic, Zero AI)

| Customer Plan | Technician Fee | Extra Parts Cost | Invoice Total Formula |
|---|---:|---:|---|
| **Pay-As-You-Go** (`8hr` / `PLAN_A`) | `৳350` | `extraPartsCost` (`>= 0`) | `৳350 + extraPartsCost` |
| **Office Care** (`247-standard` / `PLAN_B`) | `৳0` (covered) | `extraPartsCost` (`>= 0`) | `extraPartsCost` |
| **24/7 Priority** (`247-priority` / `PLAN_C`) | `৳0` (covered) | `extraPartsCost` (`>= 0`) | `extraPartsCost` |
| **Enterprise Custom** (`custom` / `PLAN_D`) | `৳0` (covered) | `extraPartsCost` (`>= 0`) | `extraPartsCost` |

- If `Invoice Total === 0` (subscription plan with `৳0` extra parts), no payable balance is due.
- All currency values use `৳` with `tabular-nums` (`৳350`, `৳500`, `৳850`).

---

## 2. Touchpoint 1 — Technician Job Completion Form

**Component:** `src/components/CompleteJobModal.tsx` (used by `src/pages/TechnicianDashboard.tsx` and `src/pages/technician/MyJobs.tsx`)

### Layout & Fields (3 Compact Inputs Only)
Header: `Complete Job · WO-XXXX` + Close (`X`) button.

1. **`Work Summary`** *(required)*
   - `<textarea rows={3}>`, placeholder: `What did you fix?`
2. **`Parts Used`** *(optional)*
   - `<input type="text">`, placeholder: `e.g. Seal kit, capacitor`
3. **`Extra Parts Cost (৳)`** *(optional, numeric)*
   - `<input type="number" min="0" step="1" inputMode="numeric">`, defaults to `0` (`""` treated as `0` on submit), placeholder: `0`.
   - Right-aligned `font-mono tabular-nums` input with `৳` prefix inside the input border.

Footer: `Cancel` (secondary) + `Submit` (primary emerald).

### Payload Contract (`technicianService.submitJobCompletion`)
Send `{ diagnosticFindings, workPerformed, materialsUsed, extraPartsCost }` (where `extraPartsCost` is a non-negative integer `>= 0`) to `POST /work-orders/:id/completion-report` and persist `extraPartsCost` on local `completionReport`.

---

## 3. Touchpoint 2 — Dispatcher Final Sign-Off Modal

**Component:** `src/pages/dispatcher/DispatcherDashboard.tsx` (Review & Approve modal; optional quick-open from `src/pages/dispatcher/WorkOrders.tsx` for `WORK_COMPLETED_AWAITING_CONFIRMATION` orders)

### Layout & Compact Final Bill Preview
Header: `Review Completion · WO-XXXX` + Close (`X`) button.

1. **Work Summary Block** (read-only)
   - Label: `Work Summary` + technician's cleaned summary text.
2. **Parts Used** (read-only or editable short text)
   - Label: `Parts Used` + technician's parts string (or `None`).
3. **Final Bill Preview Card** *(single compact box before clicking Approve)*
   - **Line 1 — Plan Rule (1 short line):**
     - Pay-As-You-Go: `Pay-As-You-Go: ৳350 technician fee + parts`
     - Subscription Plan: `Subscription Plan: Technician fee covered (৳0) + parts only`
   - **Line 2 — Editable Cost Row:**
     - Label: `Extra Parts Cost (৳)`
     - Numeric input pre-filled from `reviewingOrder.completionReport?.extraPartsCost ?? 0` (editable by dispatcher to confirm final bill before invoice creation).
   - **Line 3 — Live Total (1 line, `border-t`):**
     - Left: `Invoice Total`
     - Right (`font-mono font-bold tabular-nums`): `৳850` (Pay-As-You-Go `৳350 + ৳500`), `৳500` (Subscription `৳0 + ৳500`), or `৳0` (Subscription with no parts).
4. **Note for Customer (optional)**
   - Single-line text input, placeholder: `Optional note for customer`.

Footer: `Request Correction` (left) · `Close` + `Approve & Complete` (right).

### Payload Contract (`dispatcherService.approveCompletionReport`)
- Send `{ extraPartsDescription, extraPartsCost, noteForCustomer, dispatcherNote }` to `POST /work-orders/:id/sign-off`.
- In offline/preview mode, generate the local invoice strictly using the plan rule (`৳350` Pay-As-You-Go technician fee + `extraPartsCost`, or `৳0` technician fee + `extraPartsCost` for subscriptions; skip creating an unpaid invoice if total is `৳0`).

---

## 4. Touchpoint 3 — Customer Dashboard Completed Card

**Component:** `src/pages/CustomerDashboard.tsx` (Work Completed & Verified card)

### Billing Row Rules
- Fetch customer invoices via `customerService.getInvoices(user?.id)` alongside requests so each completed request can match its invoice by `workOrderId`.
- **If the completed job has an unpaid invoice (`totalAmount > 0` and status `UNPAID` / `PAYMENT_DUE`)**:
  - Render one clean compact row inside the completed card:
    - Left: `Balance due: ৳850` (bold `tabular-nums`, computed from the matched invoice total or fallback plan fee + `extraPartsCost`).
    - Right: crisp emerald CTA button **`Pay Invoice →`** linking directly to `/customer/invoices?workOrderId=<workOrderId>` (or `/customer/invoices`).
- **If the matched invoice is `PAID`**:
  - Show a single muted pill/line: `Paid · ৳850` + subtle `Receipt →` link to `/customer/invoices?workOrderId=<workOrderId>`.
- **If `totalAmount === 0`** (subscription job with no extra parts):
  - Show no payment prompt (keep card minimal).
- Remove the old `Extra parts cost: ৳... / View Invoice →` box so billing info is never duplicated.

---

## 5. Touchpoint 4 — Customer Invoices Page (`/customer/invoices`)

**Components:** `src/pages/customer/CustomerInvoices.tsx`, `src/services/customerService.ts`

### 5.1 Header Strip (2 Compact Cards)
1. **Outstanding Balance:** `৳<totalUnpaid>` + concise status pill (`1 Due` or `Settled`, no decorative dots).
2. **Active Plan:** Plan name (e.g. `Pay-As-You-Go`, `Office Care`, `24/7 Priority SLA`) + `Active` / `Inactive` pill.

### 5.2 Concise Itemized Invoice List
Each invoice row/card displays at a glance:
- **Invoice Ref** (`INV-XXXX`, formatted—never raw CUID)
- **Work Order** (`WO-XXXX`)
- **Date** (e.g. `Jan 1, 2027`)
- **Clean Line Items** (concise inline or table rows):
  - `Technician Fee` (`৳350`) — shown only for Pay-As-You-Go invoices
  - `Extra Parts` (`৳500`, with short parts label if present, e.g. `Extra Parts · Seal kit`) — shown only when `> 0`
- **Total `৳`** (`font-mono font-bold tabular-nums`)
- **Status Pill:** `Unpaid` (rose) or `Paid` (emerald) — zero decorative dots
- **Primary Action:**
  - Unpaid → **`Pay Now`** button (opens Payment Modal)
  - Paid → **`Receipt`** button (opens printable Receipt Modal)

Deep-link support: if `/customer/invoices?workOrderId=<id>` is opened from Customer Dashboard, auto-select that invoice.

### 5.3 Clean 4-Method Payment Modal
Header: `Pay Invoice` + `INV-XXXX · WO-XXXX` + Close (`X`).

1. **Compact Itemized Summary Box:**
   - Each line item (`Technician Fee`, `Extra Parts`) + `Total Due: ৳<amount>`.
2. **4 Payment Method Tabs:**
   - **bKash** | **Nagad** | **Rocket** | **SSLCommerz**
3. **Single Minimal Input:**
   - For **bKash / Nagad / Rocket**: `Mobile Number` (`type="tel"`, placeholder `01XXXXXXXXX`).
   - For **SSLCommerz**: `Card / Gateway Reference (Optional)` (placeholder `Visa / Mastercard / Bangla QR`).
4. **Actions:**
   - `Cancel` + **`Pay ৳<amount>`** primary button.

### 5.4 Instant Clean Printable Receipt Modal (on Success)
- Header: `Payment Receipt` · `INV-XXXX · WO-XXXX` · `Paid` pill.
- 3 concise metadata rows: `Transaction ID`, `Payment Method`, `Date`.
- Itemized lines + `Total Paid: ৳<amount>`.
- Footer (`print:hidden`): `Print / Save PDF` (`window.print()`) + `Done`.

---

## 6. Frontend Data Normalization Fixes (`customerService.ts` & `dispatcherService.ts`)

1. **Invoice Fetching (`customerService.getInvoices`):**
   - Query `GET /invoices` with fallback to `GET /customers/invoices` and `GET /customer/invoices`.
   - Unwrap all common response shapes (`res.data`, `res.data.data`, `res.data.invoices`, `res.data.data.invoices`).
   - Normalize line item labels to `Technician Fee` (when `visitFee > 0`) and `Extra Parts` (when `extraPartsCost > 0`).
   - Fix `mergeDerivedWorkOrderInvoices` so it never leaks unrelated offline mock orders during a live session, while still deriving a fallback unpaid invoice if a live completed work order has `extraPartsCost > 0` or is Pay-As-You-Go and the backend has not yet returned an invoice row for it.
2. **Work Order Normalization (`dispatcherService.normalizeWorkOrder`):**
   - Preserve `coveragePlan` from `raw.coveragePlan`, `raw.serviceRequest?.coveragePlan`, or `raw.customer?.subscription?.plan?.code` so the Dispatcher Sign-Off Modal accurately displays the plan rule and live total.
