# VoltOps Landing Hero V2 — Implementation Plan

> **Status**: Ready for Implementation (Zero `.tsx` Components Modified Yet)
> **Design Reference**: [HERO_V2_DESIGN.md](file:///e:/BUBT-CSE-4th%20yr/SDP-4/VoltOps/voltops-frontend/voltops-frontend/docs/HERO_V2_DESIGN.md)
> **Branch Target**: `feat/hero-v2-editorial` (branched from `main`, merged via `gh pr merge --merge --delete-branch`)
> **Commit Policy**: Strictly follow the permanent **Heavy Granular Commit Rule** in `AGENTS.md` (target **25–35 real, clean, atomic commits** across assets, docs, Light Mode hero, Dark Mode hero, cleanup, responsive polish, and tests).

---

## Ordered File-by-File Implementation Checklist

### Phase 1 — Branch Setup, Verified Photography & Planning Docs (Commits 1–4)
- [ ] Create feature branch `feat/hero-v2-editorial` from synced `main`.
- [ ] Commit `public/images/hero-facility-light.jpg` (1800×1198, verified Pexels JPEG).
- [ ] Commit `public/images/hero-facility-dark.jpg` (1800×1350, verified Unsplash JPEG).
- [ ] Commit `docs/HERO_V2_DESIGN.md` and `docs/HERO_V2_PLAN.md` (as separate atomic doc commits).

### Phase 2 — Remove Coded Browser Mockup & Video Clutter (Commits 5–7)
- [ ] **`src/pages/LandingPage.tsx`**: Remove `LightHeroVisual` import and unused video-only hero scaffolding.
- [ ] **`src/components/landing/LightHeroVisual.tsx`**: Remove obsolete coded browser mockup component (after confirming zero remaining references across `src/`).
- [ ] Clean up any unused icon imports in `LandingPage.tsx` left over from removed hero strips.

### Phase 3 — Light Mode Hero: AgriChain Pay Editorial Split (Commits 8–16)
- [ ] **`src/pages/LandingPage.tsx`**:
  - Switch Light Mode `<header>` backdrop to crisp white (`bg-white`) without grid/glow clutter.
  - Implement balanced two-line `<h1>` (`Commercial maintenance, handled right.`) with `text-balance` and zero orphan words.
  - Add concise 1-line subtitle (`Verified electrical, HVAC, and security technicians across Mirpur & Dhaka.`).
  - Add solid rectangular-rounded primary CTA (`rounded-lg`, `bg-emerald-700`, `Choose a plan →`, zero neon glow) and underlined `How it works` link.
  - Mount `public/images/hero-facility-light.jpg` in the right column (`lg:col-span-6`, `rounded-2xl`, `aspect-[4/3]`, `object-cover`, `border border-slate-200/80`).
  - Add the 3 minimal flat bottom proof cards (`7 Commercial Trades`, `30–40 Min Priority SLA`, `Flat-Rate Fair Billing`) in a 3-column grid below the split.
  - Polish Light Mode mobile/tablet spacing, image aspect ratio (`aspect-[16/10] sm:aspect-[4/3]`), and typography scale.

### Phase 4 — Dark Mode Hero: Farmora 50/50 Editorial Split (Commits 17–24)
- [ ] **`src/pages/LandingPage.tsx`**:
  - Replace centered Dark Mode hero + background video with `hidden dark:grid lg:grid-cols-2 min-h-[600px] lg:min-h-[680px] bg-[#111917]`.
  - Build left half matte deep-forest/charcoal panel (`#111917`) with generous editorial padding and left-aligned typography.
  - Add balanced white/emerald `<h1>` (`Commercial maintenance, handled right.`) with zero orphan words and zero drop-shadow glow.
  - Add crisp single-paragraph subtitle (`Verified electrical, HVAC, and security technicians across Mirpur & Dhaka.`).
  - Add solid rectangular-rounded emerald CTA (`rounded-lg`, `bg-emerald-500 text-[#0b1311]`, zero neon glow) + underlined secondary `How it works` link.
  - Mount full-bleed `public/images/hero-facility-dark.jpg` on the right half (`w-full h-full object-cover object-center`, un-dimmed, `lg:border-l lg:border-white/10`).
  - Tune Dark Mode mobile/tablet stacking (`min-h-[300px]` photo height, balanced top navbar clearance, zero overflow).
  - Verify context-aware navbar tone detection (`data-section-tone`) works cleanly for both Light and Dark hero headers.

### Phase 5 — Automated Tests, Build Gate & PR Merge (Commits 25–28)
- [ ] **`tests/landingPage.test.mjs`**:
  - Update Light Mode hero tests to verify `hero-facility-light.jpg`, `Commercial maintenance,`, `handled right.`, `rounded-lg` CTA, 3 flat bottom proof cards, and removal of `LightHeroVisual`.
  - Update Dark Mode hero tests to verify `hero-facility-dark.jpg`, `#111917` matte split, `lg:grid-cols-2`, removal of `/videos/hero-background.mp4` from `<header>`, and zero neon glow classes on hero CTAs.
- [ ] Run `npm run build` (`tsc && vite build`) — 0 TypeScript or Vite errors.
- [ ] Run `npm test` — 100% pass rate across all test suites.
- [ ] Push `feat/hero-v2-editorial`, open PR via `gh pr create`, wait for CI & Vercel (`gh pr checks --watch`), merge with `gh pr merge --merge --delete-branch`, and sync local `main`.
