# UI Declutter & Anti-AI-Slop Implementation Plan (V1)

> **Target Branch**: `feat/ui-declutter-v1` (branched from synced `main`)
> **Commit Policy**: Strict Heavy Granular Commit Rule (`AGENTS.md`) — **30–40 real, clean, atomic commits** (zero empty dummy commits), merged via `gh pr merge --merge --delete-branch` (never `--squash`).
> **Design Spec**: [UI_DECLUTTER_DESIGN.md](file:///e:/BUBT-CSE-4th%20yr/SDP-4/VoltOps/voltops-frontend/voltops-frontend/docs/UI_DECLUTTER_DESIGN.md)

---

## Phase 0 — Governance & Planning Docs (Commits 1–3)
1. `docs(agents): add permanent Anti-AI-Slop and minimal copy rule to AGENTS.md`
2. `docs(ui): add UI_DECLUTTER_DESIGN.md covering all 7 declutter targets`
3. `docs(ui): add UI_DECLUTTER_PLAN.md with ordered atomic commit checklist`

---

## Phase 1 — Landing Page: 7 Service Cards & Plain-English Billing (Commits 4–9)
4. `refactor(landing): remove repeated 30-40 Min SLA badge from 7 service cards` (`src/pages/LandingPage.tsx`)
5. `refactor(landing): remove redundant bottom capability pills from 7 service cards` (`src/pages/LandingPage.tsx`)
6. `feat(landing): tighten 7 service card descriptions to 1 crisp 5-7 word line` (`src/pages/LandingPage.tsx`)
7. `style(landing): refine service card padding and spacing for minimal layout` (`src/pages/LandingPage.tsx`)
8. `feat(fair-billing): replace header copy with HOW BILLING WORKS and Simple, fair pricing` (`src/components/FairBillingPolicy.tsx`)
9. `feat(fair-billing): rewrite 3 billing policy cards in plain everyday English` (`src/components/FairBillingPolicy.tsx`)

---

## Phase 2 — Checkout Page Declutter (Commits 10–15)
10. `refactor(checkout): simplify page header and remove Plan Selection Verified badge` (`src/pages/customer/Checkout.tsx`)
11. `refactor(checkout): remove redundant Billing Model and Coverage Schedule rows below plan cards` (`src/pages/customer/Checkout.tsx`)
12. `refactor(checkout): remove duplicate Zero Monthly Retainer callout box for Pay-As-You-Go` (`src/pages/customer/Checkout.tsx`)
13. `refactor(checkout): simplify Facility Details form labels for cleaner scanning` (`src/pages/customer/Checkout.tsx`)
14. `refactor(checkout): streamline Order Summary and hide zero VAT/subtotal rows on Pay-As-You-Go` (`src/pages/customer/Checkout.tsx`)
15. `refactor(checkout): remove 4-bullet Pay-As-You-Go box and simplify primary activation CTA` (`src/pages/customer/Checkout.tsx`)

---

## Phase 3 — Receipt Modal Cleanup (Commits 16–19)
16. `refactor(receipt): remove robotic header subtitle and map payment status to human-readable pill` (`src/components/DemonstrationReceiptModal.tsx`)
17. `refactor(receipt): replace amber warning banner with subtle preview mode note` (`src/components/DemonstrationReceiptModal.tsx`)
18. `refactor(receipt): hide redundant zero subtotal and VAT rows when total is zero` (`src/components/DemonstrationReceiptModal.tsx`)
19. `refactor(receipt): replace 5% Prototype Rate label with clean VAT (5%)` (`src/components/DemonstrationReceiptModal.tsx`)

---

## Phase 4 — Customer Dashboard Plan Card (Commits 20–22)
20. `refactor(customer): simplify Pay-As-You-Go card title and ৳350 visit fee subtitle` (`src/pages/CustomerDashboard.tsx`)
21. `style(customer): replace Fair Billing link with concise Rates link on plan card` (`src/pages/CustomerDashboard.tsx`)
22. `style(customer): align ৳0 /mo badge and card typography spacing` (`src/pages/CustomerDashboard.tsx`)

---

## Phase 5 — Dispatcher Dashboard + Dedicated `/dispatcher/availability` Page (Commits 23–29)
23. `refactor(dispatcher): remove bulky LiveZoneAvailabilityBoard grid from DispatcherDashboard overview` (`src/pages/dispatcher/DispatcherDashboard.tsx`)
24. `feat(dispatcher): add compact 1-row Mirpur 1 & Mirpur 2 zone status strip with board link` (`src/pages/dispatcher/DispatcherDashboard.tsx`)
25. `refactor(dispatcher): rebuild LiveZoneAvailabilityBoard All-Trades view as compact table without orphan cards` (`src/components/dispatcher/LiveZoneAvailabilityBoard.tsx`)
26. `feat(dispatcher): create dedicated ZoneAvailability page component` (`src/pages/dispatcher/ZoneAvailability.tsx`)
27. `feat(router): register /dispatcher/availability route for DISPATCHER role in App.tsx` (`src/App.tsx`)
28. `feat(nav): add Zone Availability link to Dispatcher sidebar in Layout.tsx` (`src/components/Layout.tsx`)
29. `style(dispatcher): polish ZoneAvailability page header, filters, and dark/light contrast` (`src/pages/dispatcher/ZoneAvailability.tsx`)

---

## Phase 6 — Service Requests Triage Modal & Compact Match Panel (Commits 30–34)
30. `feat(dispatcher): add formatShortRequestRef helper to prevent raw CUIDs in UI` (`src/services/dispatcherService.ts`)
31. `refactor(requests): replace Triage breakdown CUID header with Assign Technician and short ref pill` (`src/pages/dispatcher/ServiceRequests.tsx`)
32. `refactor(requests): trim triage request snapshot card to 3 concise lines` (`src/pages/dispatcher/ServiceRequests.tsx`)
33. `refactor(requests): simplify primary triage footer button copy to Create Work Order` (`src/pages/dispatcher/ServiceRequests.tsx`)
34. `refactor(dispatcher): keep ZoneTradeMatchPanel busy rows ultra-compact without multi-line job essays` (`src/components/dispatcher/ZoneTradeMatchPanel.tsx`)

---

## Phase 7 — Tests, Build Verification & Ship (Commits 35–38)
35. `test(landing): update LandingPage and FairBillingPolicy assertions for minimal cards and plain English` (`tests/landingPage.test.mjs`)
36. `test(zone): update zoneAvailability tests for /dispatcher/availability route, sidebar link, and dashboard strip` (`tests/zoneAvailability.test.mjs`)
37. `test(ui): add anti-AI-slop assertions for Checkout, Receipt modal, CustomerDashboard, and formatShortRequestRef` (`tests/landingPage.test.mjs` / `tests/zoneAvailability.test.mjs`)
38. Run `npm run build` (`tsc && vite build`) and `npm test` (100% green), push `feat/ui-declutter-v1`, open PR via `gh pr create`, wait for CI & Vercel checks, merge with `gh pr merge --merge --delete-branch`, and sync local `main`.
