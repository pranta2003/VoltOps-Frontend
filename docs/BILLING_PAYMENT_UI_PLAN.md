# VoltOps Unified Billing & Payment UI — Implementation Plan

**Target Branch:** `feat/unified-billing-payment-ui` (branched from `main`)  
**Design Spec:** [BILLING_PAYMENT_UI_DESIGN.md](./BILLING_PAYMENT_UI_DESIGN.md)  
**Commit Policy:** Heavy granular atomic commits per `AGENTS.md` (conventional prefixes, zero dummy commits, `npm run build` verified before PR, merge with `gh pr merge --merge --delete-branch`).

---

## Phase 0 — Branch & Shared Billing Utilities

- [ ] **Commit 1 (`docs:`):** Add `docs/BILLING_PAYMENT_UI_DESIGN.md` and `docs/BILLING_PAYMENT_UI_PLAN.md` on `feat/unified-billing-payment-ui`.
- [ ] **Commit 2 (`feat:`):** Create `src/utils/billing.ts` with pure deterministic helpers:
  - `PAYG_TECHNICIAN_FEE = 350`
  - `isPayAsYouGoPlan(plan)`
  - `getBillingPlanRuleLabel(plan)` (`"Pay-As-You-Go: ৳350 technician fee + parts"` vs `"Subscription Plan: Technician fee covered (৳0) + parts only"`)
  - `calculateWorkOrderInvoiceTotal(plan, extraPartsCost)`
  - `parseNonNegativeBdt(rawValue)`
- [ ] **Commit 3 (`feat:`):** Extend `WorkOrder` / `WorkOrderCompletionReport` types in `src/types/index.ts` (only if any field is missing) and update `normalizeWorkOrder()` in `src/services/dispatcherService.ts` to normalize `coveragePlan` from backend `serviceRequest` / `customer.subscription.plan.code`.

---

## Phase 1 — Technician Job Completion Form

- [ ] **Commit 4 (`feat:`):** Update `src/components/CompleteJobModal.tsx` to add the optional numeric `Extra Parts Cost (৳)` input (defaults to `0`, `min="0"`, `tabular-nums`) alongside `Work Summary` and `Parts Used`.
- [ ] **Commit 5 (`feat:`):** Update `technicianService.submitJobCompletion()` in `src/services/technicianService.ts` to accept and send `extraPartsCost` to `POST /work-orders/:id/completion-report` and save it on local `completionReport`.
- [ ] **Commit 6 (`feat:`):** Wire `extraPartsCost` state and reset logic in `src/pages/TechnicianDashboard.tsx` when opening/submitting `CompleteJobModal`.
- [ ] **Commit 7 (`feat:`):** Wire `extraPartsCost` state and reset logic in `src/pages/technician/MyJobs.tsx` when opening/submitting `CompleteJobModal`.

---

## Phase 2 — Dispatcher Final Sign-Off Modal

- [ ] **Commit 8 (`feat:`):** Add the compact **Final Bill Preview** block in `src/pages/dispatcher/DispatcherDashboard.tsx` approval modal:
  - 1-line plan rule (`Pay-As-You-Go: ৳350 technician fee + parts` or `Subscription Plan: Technician fee covered (৳0) + parts only`)
  - Editable `Extra Parts Cost (৳)` pre-filled from technician's `completionReport.extraPartsCost`
  - Live 1-line `Invoice Total: ৳<amount>`
- [ ] **Commit 9 (`fix:`):** Update `dispatcherService.approveCompletionReport()` in `src/services/dispatcherService.ts` so offline/local invoice generation uses the exact deterministic plan formula (`৳350` Pay-As-You-Go technician fee + `extraPartsCost`, or `৳0` technician fee + `extraPartsCost` on subscription plans; no unpaid invoice when total is `৳0`).
- [ ] **Commit 10 (`feat:`):** Surface a compact "Review & Approve" action in `src/pages/dispatcher/WorkOrders.tsx` for `WORK_COMPLETED_AWAITING_CONFIRMATION` work orders (or link directly to the review modal) so dispatchers are not blocked from either view.

---

## Phase 3 — Customer Dashboard Completed Card

- [ ] **Commit 11 (`feat:`):** Load customer invoices in `src/pages/CustomerDashboard.tsx` via `customerService.getInvoices(user?.id)` and index them by `workOrderId`.
- [ ] **Commit 12 (`feat:`):** Update the `Work Completed & Verified` card in `src/pages/CustomerDashboard.tsx`:
  - Show one compact row `Balance due: ৳<total>` + crisp **`Pay Invoice →`** button linking to `/customer/invoices?workOrderId=<id>` when unpaid.
  - Show `Paid · ৳<total>` + `Receipt →` when paid.
  - Remove the old duplicate `Extra parts cost` banner.

---

## Phase 4 — Customer Invoices Page & Service Normalization

- [ ] **Commit 13 (`fix:`):** Harden `customerService.getInvoices()` in `src/services/customerService.ts`:
  - Support `/invoices`, `/customers/invoices`, and `/customer/invoices` fallbacks and all payload wrapper shapes.
  - Normalize clean line-item descriptions (`Technician Fee` and `Extra Parts`).
  - Fix live-vs-local invoice derivation so completed live work orders with billable charges never silently show empty, and mock offline orders do not leak into live sessions.
- [ ] **Commit 14 (`feat:`):** Refine `src/pages/customer/CustomerInvoices.tsx` invoice list & detail view:
  - Support `?workOrderId=` query param auto-selection.
  - Show clean `Invoice Ref`, `Work Order`, `Date`, concise line items (`Technician Fee` / `Extra Parts`), `Total ৳`, `Unpaid` / `Paid` pill (zero decorative dots), and `Pay Now` / `Receipt` actions.
- [ ] **Commit 15 (`polish:`):** Polish the 4-method Payment Modal (`bKash`, `Nagad`, `Rocket`, `SSLCommerz`) and Printable Receipt Modal in `src/pages/customer/CustomerInvoices.tsx` for strict Anti-AI-Slop copy, dark/light contrast, and keyboard Escape dismissal.

---

## Phase 5 — Automated Tests, Build Verification & Progress Log

- [ ] **Commit 16 (`test:`):** Add unit & contract tests in `tests/billingPaymentUi.test.mjs` covering:
  - Deterministic billing math (`Pay-As-You-Go` `৳350 + ৳500 = ৳850`, `Subscription` `৳0 + ৳500 = ৳500`, `Subscription` `৳0 + ৳0 = ৳0`).
  - `CompleteJobModal.tsx` has `Work Summary`, `Parts Used`, and numeric `Extra Parts Cost (৳)`.
  - `DispatcherDashboard.tsx` renders Final Bill Preview with plan rule, editable `Extra Parts Cost (৳)`, and live `Invoice Total`.
  - `CustomerDashboard.tsx` renders `Balance due:` + `Pay Invoice` CTA on completed unpaid jobs.
  - `CustomerInvoices.tsx` renders 4 gateways (`bKash`, `Nagad`, `Rocket`, `SSLCommerz`), `Pay Now`, `Receipt`, and zero raw CUIDs or decorative status dots.
- [ ] **Commit 17 (`test:`):** Update any affected assertions in existing `tests/*.test.mjs` (e.g., `tests/finalUiAuditReportsBatch.test.mjs` or `tests/workflowIntegration.test.mjs`) and run full test suite (`node --test tests/*.test.mjs`).
- [ ] **Commit 18 (`docs:`):** Run `npm run build` (`tsc && vite build`), verify zero TypeScript/Vite errors, and log commits in `docs/IMPLEMENTATION_PROGRESS.md`.
