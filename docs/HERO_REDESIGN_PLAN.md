# VoltOps Landing Hero Redesign Plan (Light & Dark Modes)

## Objective
Redesign both the **Light Mode Hero** and **Dark Mode Hero** in `src/pages/LandingPage.tsx` and `src/components/landing/LightHeroVisual.tsx` for a cleaner, calmer, human-crafted editorial aesthetic with significantly less text clutter.

## Light Mode Hero (CourtSide-Inspired Split Layout)
- **Backdrop**: Crisp off-white to very soft mint tint (`#fafdf9` → `#f2faf6`), removing the heavy engineering grid overlay.
- **Left Column**:
  - Subtle eyebrow pill: tiny emerald dot + `LIVE COMMERCIAL DISPATCH`.
  - Punchy 4-word display headline: `Facility repairs,` + `dispatched fast.` (emerald accent).
  - Single concise subtitle line: `Find verified technicians across Mirpur & Dhaka in seconds.`
  - 2 clean CTAs: primary solid emerald pill (`Choose a plan →`) + minimal text/ghost link (`How it works →`).
- **Right Column (`LightHeroVisual.tsx`)**:
  - Replace the 3 floating stat cards with one subtly elevated **VoltOps Dispatch App Mockup Window**:
    - Minimal browser top bar (3 window dots + `voltops.app/dispatch` URL pill).
    - Compact mini sidebar (`Live Dispatch`, `Technicians`, `Invoices`).
    - Main preview body: `Find a technician` header, zone/trade chips (`Mirpur 1`, `CCTV & Security`), 1 highlighted technician row (`Available now` green pill) + 1 compact `Busy · WO-204` row, selectable window/priority chips (`Now`, `Today`, `24/7 SLA`), and bottom bar (`৳350 visit fee` + solid `Dispatch →` pill).
    - Overlapping bottom-left confirmation badge: `Technician assigned · Mirpur 1` with green check icon.

## Dark Mode Hero (Unobstructed Cinematic Video)
- Preserve the existing looping background video (`hero-background.mp4`).
- Remove the 4-item bottom info pill bar completely (plan details already live in the Plans section directly below).
- Use the same crisp 4-word headline (`Facility repairs, dispatched fast.`), one ultra-short subtitle line (≤10 words), and 2 clean buttons (`Choose a plan →` and `How it works`).
- Use a lighter, balanced dark scrim behind the text so the video footage shines clearly, plus a minimal scroll cue at the bottom edge.

## Verification
- `npm run build` (`tsc && vite build`) passes with 0 errors.
- `npm test` passes 100% including updated assertions in `tests/landingPage.test.mjs`.
