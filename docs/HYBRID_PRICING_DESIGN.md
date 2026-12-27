# VoltOps Hybrid Pricing & Fair Billing — Design Specification

> **Status**: Planning & Design Specification (Pre-Implementation)
> **Repository**: `VoltOps-Frontend`
> **Scope**: Landing Page, Compare All Plans matrix, Fair Billing Policy, Sample Flat-Rate Guide, Customer Portal, Checkout & Payment Flow, Coverage/Subscription Logic, and Automated Tests.

---

## 1. Codebase Audit Summary (Legacy Pricing & Plan References)

A full audit of `src/`, `tests/`, and root documentation identified every reference to the legacy 4-tier pricing model (`8-Hour Daily` ৳1,200 / 15 visits, `24/7 Standard` ৳2,500 / 25 visits / 40m SLA, `24/7 Priority` ৳4,000 / 30 visits / 20m SLA, `Custom Coverage`).

### 1.1 Configuration, Types & Core Utilities
| File | Legacy References Found | Impact |
|---|---|---|
| `src/config/coveragePricing.ts` | `8-Hour Daily Coverage` (`৳1,200`, `15 included visits`), `24/7 Standard Coverage` (`৳2,500`, `25 included visits`, `40-min`), `24/7 Priority Coverage` (`৳4,000`, `30 included visits`, `20-min`), `Custom Enterprise Coverage` | Primary single source of truth; needs schema extension + Fair Billing / Sample Flat-Rate Guide exports |
| `src/types/coverage.ts` | `APPROVED_COVERAGE_PLANS` with old names, `15/25/30` visits, `40m`/`20m` SLAs, `08:00 – 16:00` window | Update canonical plan definitions & SLA helper (`PLAN_B` daytime AMC, `PLAN_C` 30–40 min SLA) |
| `src/types/index.ts` | `CustomerPurchase.includedVisits: number` (must allow `number \| null` for `PLAN_A` Pay-As-You-Go & `PLAN_D`), `paymentMethod` / `paymentStatus` for direct `৳0` activation, comment on `slaDeadline` | Update types cleanly without breaking existing interfaces |
| `src/utils/pendingPlan.ts` | `normalizePendingPlanValue` maps `8hr`, `247-standard`, `247-priority`, `custom`, `plan_a`..`plan_d` | Add hybrid slug aliases (`pay-as-you-go`, `payg`, `office-care`, `amc`, `priority-sla`, `enterprise`) while keeping legacy keys valid |

### 1.2 Landing Page & Hero Components
| File | Legacy References Found | Impact |
|---|---|---|
| `src/pages/LandingPage.tsx` | Hero SLA strip (`Plan C: 20m Arrival`, `Plan B: 40m Arrival`, `Plan A: 8h Daily`); 7 `CORE_SERVICES` cards (`slaBadge: "20–40 Min SLA"`); 3 `REGIONAL_HUBS` (`sla: "20–40 Min SLA"`); 4 Plan Cards (`8-Hour Daily`, `24/7 Standard`, `24/7 Priority`, `Custom Coverage`, `15/25/30 visits`, `Select Plan A/B/C`); Expandable `"Compare All Plans"` matrix (`08:00 – 16:00`, `20-min`, `40-min`, `"Pricing upon request"`) | Full upgrade to 4-tier Hybrid cards + new **Fair Billing Policy** section + **Sample Flat-Rate Guide** + updated Compare Plans table + aligned hero/trade/hub SLA copy |
| `src/components/landing/LightHeroVisual.tsx` | Top tile shows `Plan B & C` badge and `20–40 min` | Update badge to `Plan C · Priority` and headline to `30–40 min` |

### 1.3 Checkout, Auth, Customer Portal & Shared Components
| File | Legacy References Found | Impact |
|---|---|---|
| `src/pages/customer/Checkout.tsx` | Plan switcher shows 3 plans with `includedVisitsLabel` & old monthly price fallback (`\|\| 4000`); forces payment gateways + 5% VAT even for `PLAN_A`; defaults to `247-priority`; receipt fallback `includedVisits \|\| 30` | Add `PLAN_A` (`৳0/mo`) direct-activation path (no SSLCommerz/MFS forced); show `৳3,500` (`+5% VAT = ৳3,675`) for `PLAN_B` and `৳8,000` (`+5% VAT = ৳8,400`) for `PLAN_C`; show preventive checkups & 10% flat-rate discount details |
| `src/pages/customer/SslcommerzGateway.tsx` | Fallback query amount `"2,625.00"` (legacy Plan B + 5% VAT) | Update fallback amount to `"3,675.00"` (Office Care ৳3,500 + 5% VAT) |
| `src/components/DemonstrationReceiptModal.tsx` | Assumes numeric `includedVisits` and always labels `"Demo Payment"` / `"Total Paid (Demo)"` | Support `Pay-Per-Job` visits label and `৳0` direct activation receipt cleanly |
| `src/pages/Register.tsx` | Displays `planPricing.name`, `formattedPrice`, `billingUnit`, `arrivalSlaLabel`, `includedVisitsLabel` | Auto-updates from `coveragePricing.ts`; refine Pay-As-You-Go `৳0 / mo (Pay per job)` & inspection fee line |
| `src/pages/Login.tsx` | Pending plan notice displays `planPricing.code` & `formattedPrice` | Auto-updates; ensure `"Start Pay-As-You-Go"` / `"Activate"` wording fits `PLAN_A` |
| `src/pages/CustomerDashboard.tsx` | Visit allowance ring gauge (`remainingVisits / includedVisits`), hardcoded `slaLabel` (`20m`, `40m`, `8-Hour Operational Window`), hardcoded request SLA strings (`20m SLA`, `40m SLA`), fallback `20m Target`/`40m Target`, `showQuotationModal` (`5-Visit Supplemental Pack ৳25,000`) | Support `PLAN_A` (Pay-As-You-Go badge & `"Pay-Per-Job · ৳350 Inspection"` instead of `0/0 left` ring), update `PLAN_B`/`PLAN_C` SLA labels, add accessible **Fair Billing Policy & Flat-Rate Guide** entry point |
| `src/pages/customer/CustomerInvoices.tsx` | Active plan summary card + invoice list | Add compact **Fair Billing Policy & Flat-Rate Guide** expandable section / modal trigger so customers can verify flat-rate transparency right beside their invoices |
| `src/pages/customer/NewServiceRequest.tsx` | `slaSummary` hardcodes `"Plan A · 8-Hour Operational Window"`, `"Plan B · 40m Arrival SLA"`, `"Plan C · 20m Arrival SLA"`; blocks submission when `subscription.isExhausted` | Update `slaSummary` to Hybrid labels; allow `PLAN_A` Pay-As-You-Go customers to submit requests without triggering visit-exhaustion lock |

### 1.4 Services, Stores & Cross-Role Portals
| File | Legacy References Found | Impact |
|---|---|---|
| `src/services/subscriptionService.ts` | `PLAN_INCLUDED_VISITS = { "8hr": 15, "247-standard": 25, "247-priority": 30, custom: null }`; hardcoded legacy `planName` strings; treats `includedVisits === null` only for `custom` | Update allowances (`"8hr": null` pay-per-job, `"247-standard": 4`, `"247-priority": 8`, `custom: null`); add `isPayAsYouGo` flag so `PLAN_A` is never marked `isExhausted` or `needsConfiguration` |
| `src/services/customerService.ts` | `fetchLiveSubscription()` defaults missing `includedVisits` to `15`; `normalizeCoveragePlanId` & `toCanonicalPlanKey` | Align fallback allowances (`PLAN_A -> null` pay-per-job, `PLAN_B -> 4`, `PLAN_C -> 8`, `PLAN_D -> null`); preserve canonical API keys (`8hr`, `standard`, `priority`, `custom`) |
| `src/services/operationalStore.ts` | `INITIAL_PURCHASES` has legacy Plan C (`30 visits`, `20 minutes`, `৳4,000`, `৳200` VAT, `৳4,200` total) | Update baseline demo purchase to Plan C Hybrid (`8 visits`, `30–40 min arrival SLA`, `৳8,000`, `৳400` VAT, `৳8,400` total) |
| `src/services/dispatcherService.ts` | `convertRequestToWorkOrder` sets `20m` for `247-priority` and `40m` for `247-standard` | Update SLA deadline computation: `247-priority` → `40m` ceiling (30–40 min arrival SLA window); `8hr`, `247-standard`, `custom` → `null` unless negotiated |
| `src/services/mockDispatcherData.ts` | Comments reference `Plan A: 8-Hour Daily Coverage` | Update comments & baseline mock SLA fields to match Hybrid model |
| `src/pages/dispatcher/ServiceRequests.tsx` | `getPlanLabel()` (`Plan A (8-Hr Window)`, `Plan B (24/7 Standard)`, `Plan C (24/7 Priority)`); triage modal (`20m Arrival SLA`, `40m Arrival SLA`) | Update labels to `Plan A (Pay-As-You-Go)`, `Plan B (Office Care AMC)`, `Plan C (24/7 Priority SLA)`, `Plan D (Enterprise Custom)` and `30–40m Arrival SLA` for Plan C |
| `src/pages/dispatcher/DispatcherDashboard.tsx` | Badge shows `Plan A (Window)` | Update to `Plan A (Pay-As-You-Go)` / `Plan B (Office Care)` |
| `src/pages/dispatcher/WorkOrders.tsx` | `renderArrivalSla` shows `No SLA (08:00–17:00)` only for `8hr` | Show `Scheduled (08:00–17:00)` for both `8hr` and `247-standard` |
| `src/pages/TechnicianDashboard.tsx` | Line 308: `Target: 20m · ${enRouteJob.assetName}` | Update to `Target: 30–40m · ${enRouteJob.assetName}` (or dynamic from work order SLA) |

### 1.5 Tests & Documentation
| File | Legacy References Found | Impact |
|---|---|---|
| `tests/workflowIntegration.test.mjs` | Harness `PLAN_ALLOWANCES` (`15/25/30`), Tests 1–3 (`40m`/`20m` SLAs), Tests 28–31 (`1200/2500/4000`, `15/25/30 visits`, `Plan C — 24/7 Priority Emergency`) | Update harness & assertions to Hybrid tiers, `৳0/৳3,500/৳8,000`, `Pay-Per-Job/4/8/Negotiated`, `30–40 min` SLA |
| `tests/dispatcherService.test.mjs` | Tests 18–21 assert old Plan A/B/C/D SLA deadlines (`40m` for B, `20m` for C) | Update SLA test expectations to Hybrid rules |
| `tests/landingPage.test.mjs` | Landing page assertions | Add assertions for 4 Hybrid tiers, Fair Billing Policy 3 cards, Sample Flat-Rate Guide, and updated Compare Plans table |
| `tests/preDefenseBatch.test.mjs` | Checks Checkout VAT labels & SSLCommerz flow | Add assertion for `PLAN_A` (`৳0/mo`) direct activation path + preserve 5% VAT assertions for `PLAN_B`/`PLAN_C` |
| `tests/finalUiAuditReportsBatch.test.mjs` | Verifies no forbidden disclaimers & Checkout preserves `Subtotal`, `VAT / Regulatory Fee (5%)`, `Total Amount` | Keep passing (ensure `Checkout.tsx` preserves those exact strings for paid tiers) |
| `tests/chatService.test.mjs` | Mock chat history mentions `20-minute physical arrival SLA` and `৳১২,০০০` | Update sample mock fixture text to Hybrid Plan C (`30–40 min`, `৳8,000`) for consistency |
| `README.md` & `AGENTS.md` | Section 4 Coverage Plans table | Update documentation once code implementation lands |

---

## 2. Canonical Hybrid Pricing Data Model

### 2.1 Plan Mapping & Backward Compatibility
To prevent breaking backend endpoints (`/api/customers/subscription`, `/api/customers/subscription/activate`, `/api/customers/subscription/sslcommerz/init`) or persisted `localStorage`/`sessionStorage` keys, internal `CoveragePlanId` values remain stable while exposing full Hybrid metadata:

| Plan Code | Internal `CoveragePlanId` | Canonical API Key | Display Name | Subtitle / Top Badge | Monthly Fee (BDT) | Billing Style | Preventive Checkups | Visits / Cycle | Arrival SLA | Flat-Rate Discount | Operational Window | CTA Label |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `PLAN_A` (`Plan A`) | `"8hr"` | `"8hr"` | **Pay-As-You-Go** | Badge: `NO MONTHLY FEE` | **৳0** `/ mo` *(Pay per job)* | Pay per job + ৳350 inspection/visit fee | None (On-demand) | Pay per job (No monthly cap) | Standard scheduled (No SLA) | Standard Flat-Rate | `08:00–17:00` scheduling | `Start Pay-As-You-Go →` |
| `PLAN_B` (`Plan B`) | `"247-standard"` | `"standard"` | **Office Care** | Subtitle: `Monthly AMC` | **৳3,500** `/ mo (+ 5% VAT)` | Monthly AMC (+5% VAT) | `1 Preventive Checkup / mo` | `4 standard visits / cycle` | Standard scheduled (No emergency SLA) | **10% off** flat-rate tasks | `08:00–17:00` window | `Select Office Care →` |
| `PLAN_C` (`Plan C`) | `"247-priority"` | `"priority"` | **24/7 Priority SLA** | Top Badge: `FASTEST RESPONSE` | **৳8,000** `/ mo (+ 5% VAT)` | Monthly Priority SLA (+5% VAT) | `2 Preventive Checkups / mo` | `8 visits / cycle` | **30–40 min arrival SLA** (`40m` ceiling) | Priority Flat-Rate Book | `24/7` Emergency Priority | `Select Priority SLA →` |
| `PLAN_D` (`Plan D`) | `"custom"` | `"custom"` | **Enterprise Custom** | Subtitle: `Multi-Facility` | **Custom Quote** | Custom Contract | Tailored preventive schedule | Tailored visit pool | **Custom SLA** (Negotiated) | Volume Enterprise Rates | Multi-facility / Custom shifts | `Discuss Custom Plan →` |

> **Arithmetic Totals (with 5% VAT)**:
> - **Plan A (`Pay-As-You-Go`)**: `৳0` base + `৳0` VAT = **`৳0` due today** *(৳350 inspection/visit fee applies per job; standard flat-rate task pricing)*.
> - **Plan B (`Office Care`)**:
>   - Monthly: `৳3,500` base + `৳175` (5% VAT) = **`৳3,675`**
>   - Annual (10% off): `৳37,800` base + `৳1,890` (5% VAT) = **`৳39,690`**
> - **Plan C (`24/7 Priority SLA`)**:
>   - Monthly: `৳8,000` base + `৳400` (5% VAT) = **`৳8,400`**
>   - Annual (10% off): `৳86,400` base + `৳4,320` (5% VAT) = **`৳90,720`**

### 2.2 Proposed `CoveragePlanPricing` Schema Extensions (`src/config/coveragePricing.ts`)
```ts
export type CoveragePlanId = "8hr" | "247-standard" | "247-priority" | "custom";
export type BillingStyle = "PAY_AS_YOU_GO" | "MONTHLY_AMC" | "PRIORITY_SLA" | "CUSTOM_ENTERPRISE";

export interface CoveragePlanPricing {
  id: CoveragePlanId;
  code: "Plan A" | "Plan B" | "Plan C" | "Plan D";
  backendCode: "PLAN_A" | "PLAN_B" | "PLAN_C" | "PLAN_D";
  name: string;                        // "Pay-As-You-Go" | "Office Care" | "24/7 Priority SLA" | "Enterprise Custom"
  shortName: string;
  subtitle?: string;                   // e.g. "Monthly AMC" on PLAN_B
  topBadge?: string;                   // e.g. "NO MONTHLY FEE" on PLAN_A, "FASTEST RESPONSE" on PLAN_C
  billingStyle: BillingStyle;
  billingStyleLabel: string;           // "Pay per job" | "Monthly AMC" | "24/7 Priority SLA" | "Custom Contract"
  requiresPaymentGateway: boolean;     // false for PLAN_A & PLAN_D; true for PLAN_B & PLAN_C
  vatApplicable: boolean;              // false for PLAN_A & PLAN_D; true (+ 5% VAT) for PLAN_B & PLAN_C
  vatNote?: string;                    // "(+ 5% VAT)" or "Pay per job"
  inspectionFeeBdt: number | null;     // 350 for PLAN_A; 0 (included) for PLAN_B/PLAN_C; null for PLAN_D
  preventiveCheckupsPerMonth: number | null; // 0 | 1 | 2 | null
  preventiveCheckupsLabel: string;
  flatRateDiscountPct: number;         // 0 | 10 | 0 | 0 (or negotiated)
  flatRateDiscountLabel: string;
  coverageWindow: string;
  includedVisits: number | null;       // null for PLAN_A (unlimited pay-per-job) & PLAN_D (negotiated); 4 for PLAN_B; 8 for PLAN_C
  includedVisitsLabel: string;
  arrivalSlaMinutes: number | null;    // null for PLAN_A, PLAN_B, PLAN_D; 40 (ceiling of 30–40 min) for PLAN_C
  arrivalSlaLabel: string;             // "30–40 min arrival SLA" for PLAN_C
  monthlyBdtPrice: number | null;      // 0 | 3500 | 8000 | null
  formattedPrice: string;              // "৳0" | "৳3,500" | "৳8,000" | "Custom Quote"
  billingUnit: string;                 // "/ mo" | ""
  ctaLabel: string;                    // "Start Pay-As-You-Go" | "Select Office Care" | "Select Priority SLA" | "Discuss Custom Plan"
  cardBullets: string[];               // Strictly 4–5 concise bullets matching equal card density
  features: string[];
  isPopular?: boolean;                 // true ONLY on PLAN_C
}
```

---

## 3. Responsive Grid, Equal-Height Alignment & Visual Hierarchy

### 3.1 Plan Cards Grid Architecture
- **Container**: `grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6 items-stretch`
  - Mobile (`<768px`): 1 column stack, full-width cards with `pt-4` spacing on `PLAN_C` so the floating top badge never clips into the previous card.
  - Tablet (`768px–1279px`): 2×2 symmetrical grid.
  - Desktop (`>=1280px`): 4 equal-width columns in a single horizontal row.
- **Equal-Height Card Skeleton & Baseline CTA Alignment**:
  - Every `SpotlightCard` wrapper uses `flex flex-col h-full rounded-2xl`.
  - Inner card container uses `h-full p-6 rounded-2xl flex flex-col justify-between` with two structural regions:
    1. **Top Content Region (`flex-1 flex flex-col`)**:
       - Fixed-structure Header Row (`min-h-[44px]`): Plan Title + right-aligned Tier Pill (`Plan A`..`Plan D`) and optional compact subtitle (`Monthly AMC` under `Office Care`) without causing wrap overflow.
       - Unified Price Block (`py-3.5 border-y border-[var(--border)] min-h-[78px] flex flex-col justify-center`):
         - Primary price (`text-2xl font-extrabold font-mono tabular-nums`) + unit (`/ mo`).
         - Secondary sub-caption (`text-[11px] font-medium text-[var(--text-muted)]`): `"Pay per job"` (Plan A), `"+ 5% VAT"` (Plan B & C), `"Tailored enterprise quote"` (Plan D).
       - Highlighted Key Commitment Pill (`min-h-[34px] inline-flex items-center w-fit px-3 py-1 rounded-xl mt-3.5`):
         - `PLAN_A`: `৳350 inspection / visit fee`
         - `PLAN_B`: `1 Preventive Checkup / mo`
         - `PLAN_C`: `30–40 min arrival SLA`
         - `PLAN_D`: `Custom SLA & Terms`
       - Bullet List (`mt-4 space-y-2 text-xs flex-1`): Strictly **4 concise, single-line bullets** per card so text height stays balanced across all 4 columns with zero overflow or awkward wrapping:
         - **PLAN_A**: `Standard Flat-Rate task pricing` · `08:00–17:00 scheduling` · `All 7 supported trades` · `Zero monthly retainer`
         - **PLAN_B**: `4 standard visits / cycle` · `10% off flat-rate tasks` · `08:00–17:00 window` · `All 7 supported trades`
         - **PLAN_C**: `2 Preventive Checkups / mo` · `8 visits / cycle` · `Top 24/7 emergency priority` · `All 7 supported trades`
         - **PLAN_D**: `Tailored preventive & visit plan` · `Multi-facility scaling` · `Custom SLA & shifts` · `Dedicated account desk`
    2. **Bottom CTA Region (`mt-6 pt-1 shrink-0`)**:
       - Full-width pill CTA (`w-full py-2.5 px-4 rounded-full text-xs flex items-center justify-center gap-1.5 whitespace-nowrap`).
       - Because every card fills `h-full` with `flex flex-col justify-between`, all 4 CTA buttons sit on the exact same horizontal baseline across `md` and `xl` breakpoints.

### 3.2 Visual Hierarchy (VoltOps Light & Dark Tokens)
Grounded strictly in `src/index.css` (`--bg-surface`, `--bg-surface-2`, `--border`, `--text-primary`, `--text-secondary`, `--text-muted`, `--accent` `#059669`/`#10b981`, `--brand` `#1a4b58`/`#3d7186`):

| Tier | Border & Surface Treatment | Badge Treatment | CTA Styling |
|---|---|---|---|
| **PLAN_A** (`Pay-As-You-Go`) | Standard surface (`bg-white dark:bg-zinc-900`), hairline border (`border-slate-300 dark:border-white/10`), hover `hover:border-teal-500/50` | Subtle top-left or inline pill **`NO MONTHLY FEE`**: `bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-500/30` (subtle accent — zero glow, does not compete with Plan C) | Clean outlined button (`border border-slate-300 dark:border-white/15 hover:border-emerald-500 hover:bg-emerald-500/10`) — `"Start Pay-As-You-Go →"` |
| **PLAN_B** (`Office Care`) | Standard surface (`bg-white dark:bg-zinc-900`), hairline border (`border-slate-300 dark:border-white/10`), hover `hover:border-emerald-500/40` | Subtitle `"Monthly AMC"` in muted emerald/slate (`text-[11px] font-semibold text-emerald-700 dark:text-emerald-400`) + `Plan B` chip | Clean outlined button (`border border-slate-300 dark:border-white/15 hover:border-emerald-500 hover:bg-emerald-500/10`) — `"Select Office Care →"` |
| **PLAN_C** (`24/7 Priority SLA`) | **Exclusive Highlighted Card**: `border-2 border-emerald-500 bg-white dark:bg-zinc-900`, subtle glow ONLY here (`shadow-md shadow-emerald-500/10 dark:shadow-[0_0_40px_-10px_rgba(16,185,129,0.35)]`) | Floating top-center pill **`FASTEST RESPONSE`** (`-top-3.5 left-1/2 -translate-x-1/2 bg-emerald-500 text-zinc-950 text-[10px] font-bold uppercase tracking-wider shadow-md`) | Primary filled emerald button (`bg-emerald-500 text-zinc-950 font-bold shadow-[0_0_20px_rgba(16,185,129,0.35)] hover:bg-emerald-400`) — `"Select Priority SLA →"` |
| **PLAN_D** (`Enterprise Custom`) | Standard surface (`bg-white dark:bg-zinc-900`), hairline border (`border-slate-300 dark:border-white/10`), hover `hover:border-emerald-500/40` | Neutral `Plan D` chip (`border-slate-300 dark:border-white/10`) | Brand/emerald double-border secondary button (`border-2 border-emerald-500/80 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-500 hover:text-zinc-950`) — `"Discuss Custom Plan →"` |

> **Zero Visual Clutter Rule**: Only `PLAN_C` gets a highlighted `border-2` and emerald glow. `PLAN_A` gets only a quiet subtle pill badge (`NO MONTHLY FEE`) so the user's eye naturally distinguishes the entry-level zero-commitment tier from the flagship `24/7 Priority SLA` tier.

---

## 4. Updated "Compare All Plans" Matrix

Located directly under the 4 plan cards (collapsible toggle `"Compare All Plans ▼"` / `"Hide Plan Comparison ▲"`):

| Coverage Dimension | Plan A · Pay-As-You-Go | Plan B · Office Care (AMC) | **Plan C · 24/7 Priority SLA** | Plan D · Enterprise Custom |
|---|---|---|---|---|
| **Monthly Fee** | **৳0 / mo** *(No monthly fee)* | **৳3,500 / mo** *(+ 5% VAT)* | **৳8,000 / mo** *(+ 5% VAT)* | Custom Quote |
| **Billing Style** | Pay per job (৳350 visit + Flat-Rate) | Monthly AMC + discounted tasks | Monthly Priority SLA + priority dispatch | Negotiated enterprise contract |
| **Inspection / Visit Fee** | ৳350 per visit | Included (up to 4 visits) | Included (up to 8 visits) | Tailored per facility |
| **Preventive Checkups** | On-demand only | **1 / month** | **2 / month** | Tailored preventive plan |
| **Visits / Cycle** | Pay per job (No monthly cap) | **4 standard visits / cycle** | **8 visits / cycle** | Tailored multi-site pool |
| **Arrival SLA** | Scheduled (No arrival SLA) | Scheduled (08:00–17:00 window) | **30–40 min physical arrival SLA** | Custom SLA |
| **Flat-Rate Discount** | Standard Flat-Rate Book | **10% off flat-rate tasks** | Priority Flat-Rate Book | Negotiated volume rates |
| **Operational Window** | 08:00 – 17:00 Scheduling | 08:00 – 17:00 Business Hours | **24/7 Round-the-Clock** | Custom / Multi-shift |
| **Supported Trades** | All 7 canonical trades | All 7 canonical trades | All 7 canonical trades | All 7 canonical trades |
| **Fair Billing & Rework** | Flat-Rate + 7-Day Free Rework | Flat-Rate + 7-Day Free Rework | Flat-Rate + 7-Day Free Rework | Custom Warranty Terms |

- **Responsive Table Behavior**: Wrapped in `overflow-x-auto` with sticky first column (`min-w-[160px]`) and tabular numerals (`tabular-nums`), matching `.table-container` / `.card-surface` tokens in light and dark modes.

---

## 5. New "Fair Billing Policy" Section & Sample Flat-Rate Guide

Implemented as a reusable, self-contained component (`src/components/FairBillingPolicy.tsx`) shared across:
1. **Landing Page** (`src/pages/LandingPage.tsx`): Placed directly below the 4 plan cards and Compare All Plans matrix inside `#packages` (with anchor `#fair-billing`).
2. **Customer Portal**:
   - Accessible from `CustomerInvoices.tsx` (clean collapsible `"Fair Billing Policy & Flat-Rate Guide"` card below the summary strip / invoices panel) AND a quick link/drawer trigger from `CustomerDashboard.tsx` footer/plan card (`"Fair Billing Policy →"`).
   - Follows VoltOps's internal dashboard standard (`AGENTS.md` Section 7): uses clean `.card-surface` styling (`bg-white dark:bg-zinc-900 border border-slate-300 dark:border-white/10`), **no** marketing blurs or floating animations when rendered inside internal portals (`variant="landing" | "portal"`).

### 5.1 Three-Card Fair Billing Policy Grid
- Layout: `grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch`
- Equal-height cards (`flex flex-col justify-between h-full p-6 rounded-2xl`):
  1. **Flat-Rate Price Book** *(Icon: `FileTextIcon`)*
     - **Headline**: `Flat-Rate Price Book`
     - **Body**: `Same fixed rate whether a standard repair takes 10 minutes or 2 hours—zero hourly padding.`
     - **Micro-badge**: `Fixed Task Tariff`
  2. **Inspection + Upfront Quote** *(Icon: `ShieldCheckIcon`)*
     - **Headline**: `Inspection + Upfront Quote`
     - **Body**: `৳350 inspection for complex or unknown faults, followed by an approved capped quote before work begins.`
     - **Micro-badge**: `Zero Surprise Bills`
  3. **7-Day Free Rework** *(Icon: `CheckCircleIcon`)*
     - **Headline**: `7-Day Free Rework`
     - **Body**: `If the same issue returns within 7 days of completion, our technician fixes it at zero extra labor cost.`
     - **Micro-badge**: `7-Day Labor Guarantee`

### 5.2 Compact "Sample Flat-Rate Guide" (Collapsible Table)
- Placed cleanly inside/immediately below the 3 Fair Billing cards with a lightweight toggle button (`"View Sample Flat-Rate Guide (BDT) ▼"` / `"Hide Sample Flat-Rate Guide ▲"`, default collapsed on Landing Page to preserve scannable vertical rhythm; default collapsible/toggleable in Customer Portal).
- Displays **7 representative commercial tasks** (1 per canonical VoltOps trade) in BDT with **Standard Flat-Rate** and **Office Care (-10%)** columns:

| Canonical Trade | Sample Commercial Task | Standard Rate (BDT) | Office Care (-10%) |
|---|---|---|---|
| Electrical and power systems | MCB / Distribution Breaker Replacement & Load Check | ৳900 | ৳810 |
| AC, HVAC, and cooling | Commercial Split/Cassette AC Cleaning & Gas Check | ৳1,500 | ৳1,350 |
| CCTV and security | IP Camera / NVR Channel Fault Diagnosis & Re-termination | ৳800 | ৳720 |
| Internet, networking, and hardware | Managed Switch Port / Patch Cable Termination & Test | ৳1,000 | ৳900 |
| IT and software support | Workstation / POS System Diagnostic & Recovery | ৳1,200 | ৳1,080 |
| Plumbing and water systems | Commercial Booster Pump Valve / Seal Replacement | ৳1,100 | ৳990 |
| Facility maintenance | Auto-Door Sensor Calibration / Shutter Track Repair | ৳1,000 | ৳900 |

- **Footnote**: *"Illustrative standard labor rates in BDT. Replacement spare parts (if required) are billed separately only after upfront customer approval. Complex/unknown faults begin with a ৳350 inspection + capped quote."*

---

## 6. Checkout UX Flow: `PLAN_A` (৳0/mo) vs Paid Tiers (`PLAN_B` / `PLAN_C`)

### 6.1 Plan Selection & Pricing Branching (`src/pages/customer/Checkout.tsx`)
When a customer arrives at `/checkout?plan=<id>` (from Landing Page, Register, Login, or Customer Portal):

```mermaid
flowchart TD
    A["/checkout?plan=..."] --> B{"Selected Plan?"}
    B -->|"PLAN_A (8hr / Pay-As-You-Go)"| C["Hide Billing Period & Payment Gateways"]
    C --> D["Show ৳0/mo Summary + ৳350 Inspection Fee + Fair Billing Note"]
    D --> E["CTA: Activate Pay-As-You-Go (৳0/mo)"]
    E --> F["POST /customers/subscription/activate (plan: '8hr', billingCycle: 'Monthly', transactionId: 'PAYG-DIRECT-ACTIVATION')"]
    F --> G["Clear pendingPlan + Store Active Purchase (৳0) + Show Instant Activation Confirmation"]

    B -->|"PLAN_B (Office Care) or PLAN_C (24/7 Priority SLA)"| H["Show Monthly / Annual (10% OFF) Selector"]
    H --> I["Order Summary: Base + 5% VAT = Total Payable (BDT)"]
    I --> J["Payment Method Selector: SSLCommerz (Primary/Recommended) or bKash / Nagad / Rocket"]
    J -->|"SSLCommerz"| K["POST /customers/subscription/sslcommerz/init -> Redirect to SSLCommerz Sandbox"]
    J -->|"MFS Demo Modal"| L["Verify Transaction ID -> POST /customers/subscription/activate"]
    K --> M["Callback ?payment=success -> Clear pendingPlan + Show Confirmed Receipt"]
    L --> M
```

### 6.2 Detailed `PLAN_A` (`Pay-As-You-Go`) Checkout UX
- **Step 1 (Plan Switcher)**: Displays 3 selectable cards (`Pay-As-You-Go` ৳0/mo, `Office Care` ৳3,500/mo, `24/7 Priority SLA` ৳8,000/mo) so the user can freely switch between `PLAN_A`, `PLAN_B`, and `PLAN_C`.
- **Step 2 (Billing Schedule)**:
  - Hidden (or replaced with a compact info bar: *"Pay-As-You-Go has no monthly retainer or annual lock-in. You are only billed per job under VoltOps Flat-Rate Pricing."*) when `selectedPlanId === "8hr"`.
  - Shown with `Monthly Billing` / `Annual Commitment (10% OFF)` for `PLAN_B` and `PLAN_C`.
- **Order Summary (Right Column — `PLAN_A`)**:
  - `Pay-As-You-Go (Plan A)`: `৳0`
  - `Monthly Subscription Fee`: `৳0 / mo`
  - `Inspection / Visit Fee (on callout)`: `৳350 / visit`
  - `Total Due Today`: **`৳0`**
- **Action Panel (Right Column — `PLAN_A`)**:
  - Does **NOT** force SSLCommerz, bKash, Nagad, or Rocket payment selection.
  - Displays a clean **Direct Activation Confirmation** box summarizing:
    - No monthly fee — instant access to all 7 trades (`08:00–17:00`).
    - Upfront flat-rate pricing or ৳350 inspection + approved capped quote per job.
    - 7-Day Free Rework guarantee.
  - Single primary CTA button: **`Activate Pay-As-You-Go — ৳0`**.
  - On click:
    1. Calls `POST /customers/subscription/activate` with `{ plan: "8hr", billingCycle: "Monthly", transactionId: "PAYG-DIRECT-ACTIVATION", facilityName, address }` (compatible with existing backend endpoint while avoiding any payment gateway detour; graceful local fallback if backend offline/preview).
    2. Calls `clearPendingPlan()`, records the `৳0` activation in `operationalStore`, and renders the **Plan Activated** confirmation card with direct `"Open Customer Portal →"` CTA.

### 6.3 Detailed `PLAN_B` & `PLAN_C` Checkout UX
- Preserves the verified **5% VAT breakdown** (`Subtotal`, `VAT / Regulatory Fee (5%)`, `Total Amount`, `Total Payable (incl. 5% VAT)` — preserving existing test contracts in `preDefenseBatch.test.mjs` and `finalUiAuditReportsBatch.test.mjs`).
- Defaults gateway selection cleanly (supports **SSLCommerz Sandbox** redirect via `/customers/subscription/sslcommerz/init` as well as bKash/Nagad/Rocket verification modal).
- Displays plan-specific value lines in the Order Summary:
  - `PLAN_B`: `1 Preventive Checkup / mo` · `4 standard visits / cycle` · `10% off flat-rate tasks`
  - `PLAN_C`: `2 Preventive Checkups / mo` · `8 visits / cycle` · `30–40 min arrival SLA`

---

## 7. Subscription Entitlement & SLA Semantics

### 7.1 Entitlement Behavior in `subscriptionService.ts` & `CustomerDashboard.tsx`
| Plan | `includedVisits` | `isPayAsYouGo` | Visit Gauge Display (`CustomerDashboard.tsx`) | Request Submission Gate (`NewServiceRequest.tsx`) |
|---|---|---|---|---|
| `PLAN_A` (`8hr`) | `null` | `true` | Shows `"Pay-As-You-Go"` emerald/teal badge + `"৳0/mo · Pay Per Job"` + `"৳350 inspection + Flat-Rate pricing"` (replaces `0/0 left` ring with clean Pay-Per-Job icon badge) | Always eligible (`canSubmit: true`, never marked exhausted or unconfigured) |
| `PLAN_B` (`247-standard`) | `4` | `false` | Ring gauge showing `X / 4 visits left` + `"1 Preventive Checkup / mo · 10% off tasks"` | Eligible while `remainingVisits > 0`; quotation pack option when `0` left |
| `PLAN_C` (`247-priority`) | `8` | `false` | Ring gauge showing `X / 8 visits left` + `"30–40 min Arrival SLA · 2 Checkups / mo"` | Eligible while `remainingVisits > 0`; quotation pack option when `0` left |
| `PLAN_D` (`custom`) | `null` (or configured) | `false` | Shows configured `X / N` or `"Allowance to be confirmed"` | Existing negotiated-allowance check preserved |

### 7.2 Deterministic Arrival SLA Rules
- `PLAN_A` (`8hr`): `arrivalSlaMinutes = null` → Scheduled `08:00–17:00` (no guaranteed arrival SLA).
- `PLAN_B` (`247-standard`): `arrivalSlaMinutes = null` → Scheduled `08:00–17:00` AMC window (no guaranteed 24/7 emergency arrival SLA).
- `PLAN_C` (`247-priority`): `arrivalSlaMinutes = 40` (representing the deterministic ceiling of the **`30–40 min arrival SLA`** window for countdown/breach computation).
- `PLAN_D` (`custom`): `arrivalSlaMinutes = null` unless explicitly negotiated.
