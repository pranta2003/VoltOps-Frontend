# VoltOps Hybrid Pricing & Fair Billing — Execution Plan

> **Status**: Ready for Implementation (Zero application code modified yet)
> **Design Reference**: [HYBRID_PRICING_DESIGN.md](file:///e:/BUBT-CSE-4th%20yr/SDP-4/VoltOps/voltops-frontend/voltops-frontend/docs/HYBRID_PRICING_DESIGN.md)
> **Rule Reminder**: Do not modify application code until this plan is approved. Follow `AGENTS.md` branching, incremental conventional commits, and build/test verification gates.

---

## Execution Checklist (File-by-File)

### Phase 1 — Centralized Pricing Config, Types & Utilities
- [ ] **`src/config/coveragePricing.ts`**
  - Extend `CoveragePlanPricing` with `backendCode`, `subtitle`, `topBadge`, `billingStyle`, `billingStyleLabel`, `requiresPaymentGateway`, `vatApplicable`, `vatNote`, `inspectionFeeBdt`, `preventiveCheckupsPerMonth`, `preventiveCheckupsLabel`, `flatRateDiscountPct`, `flatRateDiscountLabel`, `ctaLabel`, and `cardBullets`.
  - Update `COVERAGE_PLANS`:
    - `8hr` (`PLAN_A`): `"Pay-As-You-Go"`, badge `"NO MONTHLY FEE"`, `monthlyBdtPrice: 0`, `formattedPrice: "৳0"`, `inspectionFeeBdt: 350`, `includedVisits: null`, `arrivalSlaMinutes: null`, `coverageWindow: "08:00 – 17:00 Scheduling"`, `ctaLabel: "Start Pay-As-You-Go"`.
    - `247-standard` (`PLAN_B`): `"Office Care"`, subtitle `"Monthly AMC"`, `monthlyBdtPrice: 3500`, `formattedPrice: "৳3,500"`, `preventiveCheckupsPerMonth: 1`, `includedVisits: 4`, `flatRateDiscountPct: 10`, `arrivalSlaMinutes: null`, `coverageWindow: "08:00 – 17:00 Window"`, `ctaLabel: "Select Office Care"`.
    - `247-priority` (`PLAN_C`): `"24/7 Priority SLA"`, top badge `"FASTEST RESPONSE"`, `isPopular: true`, `monthlyBdtPrice: 8000`, `formattedPrice: "৳8,000"`, `preventiveCheckupsPerMonth: 2`, `includedVisits: 8`, `arrivalSlaMinutes: 40`, `arrivalSlaLabel: "30–40 min arrival SLA"`, `coverageWindow: "24/7 Emergency Priority"`, `ctaLabel: "Select Priority SLA"`.
    - `custom` (`PLAN_D`): `"Enterprise Custom"`, `monthlyBdtPrice: null`, `formattedPrice: "Custom Quote"`, `includedVisits: null`, `arrivalSlaMinutes: null`, `arrivalSlaLabel: "Custom SLA"`, `ctaLabel: "Discuss Custom Plan"`.
  - Export `FAIR_BILLING_POLICIES` (3 items: Flat-Rate Price Book, Inspection + Upfront Quote, 7-Day Free Rework) and `SAMPLE_FLAT_RATE_GUIDE` (7 common commercial tasks in BDT across all 7 canonical trades, with Standard & Office Care 10% discounted rates).
- [ ] **`src/types/coverage.ts`**
  - Update `APPROVED_COVERAGE_PLANS` names, windows (`08:00 – 17:00`), `includedVisits` (`null`, `4`, `8`, `null`), `physicalArrivalSlaMinutes` (`null`, `null`, `40`, `null`), `slaLabel`, and `isGuaranteedSla` (`false`, `false`, `true`, `false`).
- [ ] **`src/types/index.ts`**
  - Update `CustomerPurchase.includedVisits` to `number | null` (supports Pay-As-You-Go & Custom) and extend `paymentMethod` union to include `"DIRECT_ACTIVATION"` and `paymentStatus` to include `"ACTIVE_FREE"` / `"ACTIVATED"` alongside existing values.
  - Update comments referencing legacy 8-Hour coverage.
- [ ] **`src/utils/pendingPlan.ts`**
  - Extend `normalizePendingPlanValue()` to recognize new hybrid slugs (`pay-as-you-go`, `payg`, `office-care`, `amc`, `priority-sla`, `enterprise`, `enterprise-custom`) while preserving all existing keys (`8hr`, `247-standard`, `247-priority`, `custom`, `plan_a`..`plan_d`).

### Phase 2 — Fair Billing Policy Component & Landing Page Upgrade
- [ ] **`src/components/FairBillingPolicy.tsx`** *(New Reusable Component)*
  - Build a theme-aware component supporting `variant?: "landing" | "portal"` and `defaultGuideOpen?: boolean`.
  - Render the 3 balanced cards in `grid-cols-1 md:grid-cols-3 gap-5 items-stretch`:
    1. `Flat-Rate Price Book`
    2. `Inspection + Upfront Quote`
    3. `7-Day Free Rework`
  - Render the collapsible **Sample Flat-Rate Guide** table (7 commercial tasks in BDT with Standard Rate & Office Care `-10%` rate columns) with a clear toggle button and concise spare-parts/inspection footnote.
- [ ] **`src/pages/LandingPage.tsx`**
  - Update `CORE_SERVICES` `slaBadge` from `"20–40 Min SLA"` to `"30–40 Min SLA"` (or `"Priority SLA"`).
  - Update `REGIONAL_HUBS` `sla` from `"20–40 Min SLA"` to `"30–40 Min SLA"`.
  - Update Dark-mode Hero SLA strip (`Plan C: 30–40m Arrival`, `Plan B: Office Care AMC`, `Plan A: Pay-As-You-Go ৳0/mo`, `7 Licensed Trades`).
  - Upgrade `#packages` section:
    - Update SLA clarification banner to reference 30–40 min physical arrival SLA on Plan C and transparent hybrid billing.
    - Replace the 4 plan cards using `grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6 items-stretch` and equal-height `flex flex-col justify-between` layout sourced from `COVERAGE_PLANS`:
      - `PLAN_A`: `"Pay-As-You-Go"`, subtle `"NO MONTHLY FEE"` badge, `৳0 / mo`, `"Pay per job"`, `৳350 inspection/visit fee`, CTA `"Start Pay-As-You-Go →"`.
      - `PLAN_B`: `"Office Care"`, subtitle `"Monthly AMC"`, `৳3,500 / mo`, `"+ 5% VAT"`, `1 Preventive Checkup / mo`, `4 standard visits / cycle`, `10% off flat-rate tasks`, CTA `"Select Office Care →"`.
      - `PLAN_C`: `"24/7 Priority SLA"`, highlighted border/glow + top `"FASTEST RESPONSE"` badge, `৳8,000 / mo`, `"+ 5% VAT"`, `30–40 min arrival SLA`, `2 Preventive Checkups / mo`, `8 visits / cycle`, CTA `"Select Priority SLA →"`.
      - `PLAN_D`: `"Enterprise Custom"`, `Custom Quote`, `Custom SLA`, CTA `"Discuss Custom Plan →"`.
    - Update the `"Compare All Plans"` collapsible table with all required rows: `Monthly Fee`, `Billing Style`, `Inspection / Visit Fee`, `Preventive Checkups`, `Visits / Cycle`, `Arrival SLA`, `Flat-Rate Discount`, `Operational Window`, `Supported Trades`, `Fair Billing & Rework`.
    - Mount `<FairBillingPolicy variant="landing" />` directly below the 4 plan cards / Compare Plans matrix.
- [ ] **`src/components/landing/LightHeroVisual.tsx`**
  - Update top tile badge from `Plan B & C` to `Plan C · Priority` and headline from `20–40 min` to `30–40 min`.

### Phase 3 — Checkout, Payment Gateway & Auth Plan Summaries
- [ ] **`src/pages/customer/Checkout.tsx`**
  - Update plan switcher cards (`8hr`, `247-standard`, `247-priority`) to display new Hybrid titles, badges/subtitles (`NO MONTHLY FEE`, `Monthly AMC`, `FASTEST RESPONSE`), prices (`৳0`, `৳3,500`, `৳8,000`), and concise highlights (`৳350 inspection`, `4 visits · 10% off`, `8 visits · 30–40m SLA`).
  - Implement conditional `isPayAsYouGo = selectedPlanId === "8hr"` UX:
    - Hide Monthly/Annual toggle and payment gateway radio selector when `PLAN_A` is selected.
    - Show `৳0` base, `৳0` VAT, `৳0` Due Today, plus `৳350 inspection/visit fee` and Fair Billing summary.
    - Render direct activation CTA `"Activate Pay-As-You-Go — ৳0"` that calls `POST /customers/subscription/activate` (with `plan: "8hr"`, `billingCycle: "Monthly"`, `transactionId: "PAYG-DIRECT-ACTIVATION"`), clears `pendingPlan`, stores the activation receipt, and transitions to the instant confirmation card.
  - Keep `PLAN_B` (`৳3,500/mo`) and `PLAN_C` (`৳8,000/mo`) on the full Monthly/Annual (10% OFF) + **5% VAT** breakdown (`Subtotal`, `VAT / Regulatory Fee (5%)`, `Total Amount`, `Total Payable (incl. 5% VAT)`) and proceed to SSLCommerz Sandbox or MFS verification modal.
  - Fix fallback monthly price (use `planPricing.monthlyBdtPrice ?? 0` instead of `|| 4000` so `0` is never overwritten by `4000`!).
- [ ] **`src/pages/customer/SslcommerzGateway.tsx`**
  - Update fallback `amount` query default from `"2,625.00"` to `"3,675.00"` (Plan B `৳3,500` + 5% VAT).
- [ ] **`src/components/DemonstrationReceiptModal.tsx`**
  - Render `"Pay Per Job"` when `purchase.includedVisits === null` and `"Direct Activation (No Charge)"` when `purchase.totalAmount === 0`.
- [ ] **`src/pages/Register.tsx` & `src/pages/Login.tsx`**
  - Update pending plan notice copy to cleanly render `৳0 / mo (Pay per job)` for `PLAN_A` and `(+ 5% VAT)` for `PLAN_B`/`PLAN_C` (and `"Continue to instant activation"` vs `"Continue to subscription checkout"`).

### Phase 4 — Subscription Service, Customer Portal & Operational Portals
- [ ] **`src/services/subscriptionService.ts`**
  - Update `PLAN_INCLUDED_VISITS` to `{ "8hr": null, "247-standard": 4, "247-priority": 8, custom: null }`.
  - Add `isPayAsYouGo: boolean` to `SubscriptionEntitlement`.
  - Ensure `PLAN_A` (`"8hr"`) sets `isPayAsYouGo: true`, `needsConfiguration: false`, `isExhausted: false`, `statusMessage: "Pay-As-You-Go · ৳350 inspection + Flat-Rate"`, and `checkCreditEligibility` returns `canSubmit: true`.
  - Update default `planName` mapping (`Pay-As-You-Go`, `Office Care`, `24/7 Priority SLA`, `Enterprise Custom`).
- [ ] **`src/services/customerService.ts`**
  - Update `fetchLiveSubscription()` fallback allowances (`PLAN_A -> null`, `PLAN_B -> 4`, `PLAN_C -> 8`, `PLAN_D -> null`) and pass `isPayAsYouGo: planCode === "PLAN_A"` so Pay-As-You-Go accounts are never flagged `isExhausted: true`.
  - Update `normalizeCoveragePlanId()` to support the new hybrid aliases.
- [ ] **`src/services/operationalStore.ts`**
  - Update `INITIAL_PURCHASES[0]` to Hybrid Plan C (`planName: "24/7 Priority SLA (Plan C)"`, `includedVisits: 8`, `arrivalSla: "30–40 min arrival SLA"`, `amount: 8000`, `vatAmount: 400`, `totalAmount: 8400`).
- [ ] **`src/pages/CustomerDashboard.tsx`**
  - Update Visit Allowance card (Card 1):
    - When `subscription.isPayAsYouGo` (`PLAN_A`): display clean `"Pay-As-You-Go · ৳0/mo"` emblem instead of `0/0 left` gauge, plus `"৳350 inspection/visit · Standard Flat-Rate"`.
    - When `PLAN_B`: display `X / 4 visits` + `"Office Care AMC · 1 Checkup/mo · 10% off"`.
    - When `PLAN_C`: display `X / 8 visits` + `"30–40 min Arrival SLA · 2 Checkups/mo"`.
  - Update hardcoded request/target SLA strings (`20m SLA` / `40m SLA` → `30–40m SLA` for `247-priority`, `Business hours (08:00–17:00)` for `8hr` and `247-standard`).
  - Add `"Fair Billing & Flat-Rate Guide"` drawer/modal trigger in the Customer Portal (accessible from the subscription strip & footer bar) rendering `<FairBillingPolicy variant="portal" defaultGuideOpen />`.
- [ ] **`src/pages/customer/CustomerInvoices.tsx`**
  - Mount `<FairBillingPolicy variant="portal" />` (collapsible section below invoices / billing summary) so customers reviewing bills can verify Flat-Rate Price Book, Inspection + Upfront Quote, and 7-Day Free Rework policies directly in context.
- [ ] **`src/pages/customer/NewServiceRequest.tsx`**
  - Update `slaSummary` to Hybrid labels (`Plan A · Pay-As-You-Go (08:00–17:00)`, `Plan B · Office Care AMC (08:00–17:00)`, `Plan C · 24/7 Priority (30–40m Arrival SLA)`, `Plan D · Enterprise Custom`).
  - Ensure Pay-As-You-Go customers (`subscription.isPayAsYouGo`) are not blocked by visit-exhaustion checks and see a clean `"Pay-Per-Job · ৳350 inspection + Flat-Rate"` note.
- [ ] **`src/services/dispatcherService.ts` & `src/services/mockDispatcherData.ts`**
  - Update `convertRequestToWorkOrder()` SLA calculation: `247-priority` sets `40m` deadline ceiling (`30–40 min arrival SLA`); `8hr`, `247-standard`, and `custom` set `slaDeadline: null`.
  - Update comments and mock request `slaRemainingMinutes` (`40` for `247-priority`, `null` for `8hr`, `247-standard`, `custom`).
- [ ] **`src/pages/dispatcher/ServiceRequests.tsx`, `DispatcherDashboard.tsx`, `WorkOrders.tsx`, `src/pages/TechnicianDashboard.tsx`**
  - Update plan labels (`Plan A (Pay-As-You-Go)`, `Plan B (Office Care)`, `Plan C (24/7 Priority SLA)`, `Plan D (Enterprise Custom)`).
  - Update triage SLA badges (`30–40m Arrival SLA` for `247-priority`; `Window: 08:00–17:00` for `8hr` & `247-standard`).
  - Update `TechnicianDashboard.tsx` line 308 target text from `Target: 20m` to `Target: 30–40m`.

### Phase 5 — Automated Tests & Documentation Alignment
- [ ] **`tests/workflowIntegration.test.mjs`**
  - Update harness `PLAN_ALLOWANCES` (`"8hr": null`, `"247-standard": 4`, `"247-priority": 8`, `custom: null`) and SLA deadline rules (`40m` ceiling for `247-priority`, `null` for `8hr`/`247-standard`/`custom`).
  - Update Tests 1–3, 16–20, 28–31 to assert `৳0` / `৳3,500` / `৳8,000` / `Custom Quote`, `4` & `8` visits, `Pay-As-You-Go` non-exhaustion, `30–40 min` SLA, and `৳8,400` Plan C total with 5% VAT.
- [ ] **`tests/dispatcherService.test.mjs`**
  - Update Tests 18–21 to assert Hybrid SLA behavior (`Plan A` null, `Plan B` null daytime AMC, `Plan C` 40m ceiling for 30–40m SLA, `Plan D` null negotiated).
- [ ] **`tests/landingPage.test.mjs`**
  - Add assertions verifying:
    - All 4 Hybrid plan names (`Pay-As-You-Go`, `Office Care`, `24/7 Priority SLA`, `Enterprise Custom`), badges (`NO MONTHLY FEE`, `Monthly AMC`, `FASTEST RESPONSE`), prices (`৳0`, `৳3,500`, `৳8,000`), and CTAs.
    - Zero stale legacy strings (`8-Hour Daily`, `24/7 Standard`, `15 visits / cycle`, `25 visits / cycle`, `30 visits / cycle`, `৳1,200`, `৳2,500`, `৳4,000`).
    - Presence of `FairBillingPolicy` (`Flat-Rate Price Book`, `Inspection + Upfront Quote`, `7-Day Free Rework`, `Sample Flat-Rate Guide`).
- [ ] **`tests/preDefenseBatch.test.mjs` & `tests/finalUiAuditReportsBatch.test.mjs` & `tests/chatService.test.mjs`**
  - Add assertion in `preDefenseBatch.test.mjs` verifying `PLAN_A` direct activation path in `Checkout.tsx` while keeping 5% VAT & SSLCommerz checks passing.
  - Keep `finalUiAuditReportsBatch.test.mjs` green.
  - Refresh sample mock text in `chatService.test.mjs` to reflect Hybrid Plan C (`30–40 min`, `৳8,000`).
- [ ] **Docs Update (Post-Implementation)**
  - Update `README.md` Coverage Plans table, `AGENTS.md` Section 4 Coverage Plans & SLA Commitments, and log implementation commits in `docs/IMPLEMENTATION_PROGRESS.md`.

---

## Backend Coordination Notes (Separate Repository)
Verify the following in `VoltOps-Backend` alongside frontend rollout so live API responses stay synchronized:
1. `GET /api/customers/subscription`: Return updated plan metadata (`PLAN_A`: Pay-As-You-Go / `includedVisits: null`, `PLAN_B`: Office Care / `4` visits / `1` preventive checkup / `10%` discount, `PLAN_C`: 24/7 Priority SLA / `8` visits / `2` preventive checkups / `30–40 min` SLA).
2. `POST /api/customers/subscription/activate`: Accept `plan: "8hr"` (`PLAN_A`) direct activation without requiring a paid gateway transaction (`amount: 0`, `transactionId: "PAYG-DIRECT-ACTIVATION"` or optional).
3. `POST /api/customers/subscription/sslcommerz/init`: Compute exact totals for `PLAN_B` (`3500 + 5% VAT = 3675` monthly; `39690` annual) and `PLAN_C` (`8000 + 5% VAT = 8400` monthly; `90720` annual).

---

## Verification Gate (Before PR / Merge)
1. **Static Audit**: Grep `src/` and `tests/` to confirm zero stray references to `8-Hour Daily`, `24/7 Standard`, `1,200`, `2,500`, `4,000`, `15 visits`, `25 visits`, `30 visits`, `20-min`.
2. **Typecheck & Production Build**: Run `npm run build` (`tsc && vite build`) with zero errors.
3. **Test Suite**: Run all tests (`node --test tests/*.test.mjs`) with 100% pass rate.
4. **Visual & Responsive Verification** (Light + Dark mode at `375px`, `768px`, `1280px`, `1440px`):
   - All 4 Landing Page plan cards have identical heights and baseline-aligned CTAs.
   - Highlight glow appears strictly on `PLAN_C`; subtle badge on `PLAN_A`.
   - Compare All Plans table scrolls cleanly on mobile with zero layout overflow.
   - Fair Billing Policy 3-column grid & collapsible Sample Flat-Rate Guide render cleanly on both Landing Page and Customer Portal.
   - `/checkout?plan=8hr` shows direct `৳0` activation (no forced SSLCommerz); `/checkout?plan=247-standard` & `/checkout?plan=247-priority` show 5% VAT breakdown and initiate SSLCommerz cleanly.
