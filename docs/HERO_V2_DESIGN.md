# VoltOps Landing Hero V2 — Editorial Photography Redesign Specification

> **Status**: Design Specification (Pre-Implementation — Zero `.tsx` Components Modified)
> **Scope**: Complete visual overhaul of both **Light Mode Hero** (AgriChain Pay inspired) and **Dark Mode Hero** (Farmora inspired) in `src/pages/LandingPage.tsx`, removing the coded browser mockup (`LightHeroVisual.tsx`) and dark sci-fi video clutter in favor of real, vibrant, high-resolution commercial engineering photography.

---

## 1. Visual Asset Audit & Sourced Photography

### Existing Local Assets Audited
- `public/images/`: `hero-building.jpg`, `hero-nature.jpg`, `hero-technician.jpg`, `hero-video-poster.jpg`, `page-bg.jpg`, plus `payment-methods/*.svg`.
- `public/videos/`: `hero-background.mp4`, `hero-background-new.mp4`, `hero-background-previous.mp4`, `backup/`.
- `src/assets/`: Does not exist (all static media lives in `public/`).

### Newly Sourced Real Photographs (Verified JPEGs, Landscape ≥ 1800px)

| Asset Path | Source URL (Royalty-Free) | Dimensions | Size | Role |
|---|---|---|---|---|
| `public/images/hero-facility-light.jpg` | `https://images.pexels.com/photos/257736/pexels-photo-257736.jpeg?auto=compress&cs=tinysrgb&w=1800` (Pexels License) | `1800 × 1198` (3:2) | `234.3 KB` | Light Mode right-side rounded editorial frame — bright commercial circuit breaker panel with vivid yellow/green/blue wiring & technician diagnostics. |
| `public/images/hero-facility-dark.jpg` | `https://images.unsplash.com/photo-1758101755915-462eddc23f57?fm=jpg&fit=crop&w=1800&q=85` (Unsplash License) | `1800 × 1350` (4:3) | `306.3 KB` | Dark Mode full-bleed right half — high-contrast gloved commercial technician probing DIN-rail contactors with vibrant orange/black multimeter leads & color-coded phase wiring. |

---

## 2. Light Mode Hero Specification (AgriChain Pay Inspired)

### Design Principles
- **No coded UI mockups**: Remove `LightHeroVisual.tsx` completely from the hero (no fake browser chrome, no floating confirmation pills, no synthetic stat cards).
- **Zero orphan words**: Headlines are line-balanced (`text-balance` + intentional two-line structure) so no single word hangs alone on a trailing line.
- **Calm, crisp editorial palette**: Pure white to ultra-subtle neutral tint (`bg-white` / `#fafbfa`), zero grid noise, zero radial glow halos.

### Layout Structure (`max-w-7xl mx-auto`)
```text
+-----------------------------------------------------------------------------+
| [Navbar]                                                                    |
+-----------------------------------------------------------------------------+
|  LEFT COLUMN (lg:col-span-6, left-aligned)     RIGHT COLUMN (lg:col-span-6) |
|                                                                             |
|  Commercial maintenance,                       +-------------------------+  |
|  handled right.                                |                         |  |
|                                                |  hero-facility-light    |  |
|  Verified electrical, HVAC, and security       |  rounded-2xl            |  |
|  technicians across Mirpur & Dhaka.            |  aspect-[4/3]           |  |
|                                                |  object-cover           |  |
|  [ Choose a plan -> ]   How it works           +-------------------------+  |
|                                                                             |
+-----------------------------------------------------------------------------+
|  [ 7 Commercial Trades ]  [ 30–40 min Priority SLA ]  [ Flat-Rate Billing ] |
|  (3 minimal flat bottom proof cards, crisp 1px border, zero shadows/glows)  |
+-----------------------------------------------------------------------------+
```

### Exact Element Specs (Light Mode)
1. **Backdrop**: `bg-white` (or `bg-[#fafbfa]`), clean `border-b border-slate-200/80`, no background blur blobs or grid lines.
2. **Headline (`<h1>`)**:
   - Copy: `Commercial maintenance,` `<br className="hidden sm:block" />` `handled right.` (with `handled right.` in crisp `text-emerald-700`, zero orphan words at all widths).
   - Typography: `font-heading font-extrabold text-4xl sm:text-5xl lg:text-[52px] tracking-tight leading-[1.08] text-slate-950 text-balance`.
3. **Subtitle (`<p>`)**:
   - Copy: `Verified electrical, HVAC, and security technicians across Mirpur & Dhaka.` (10 words, single short paragraph).
   - Typography: `text-base sm:text-lg text-slate-600 max-w-lg leading-relaxed`.
4. **CTAs**:
   - Primary: Solid rectangular-rounded button (`rounded-lg`, `px-6 py-3`, `bg-emerald-700 hover:bg-emerald-800 text-white font-semibold text-sm`, **no neon box-shadow glow**) → `Choose a plan →`.
   - Secondary: Clean text link (`text-sm font-semibold text-slate-700 hover:text-emerald-700 underline underline-offset-4 decoration-slate-300 hover:decoration-emerald-600`) → `How it works`.
5. **Right-Side Photograph**:
   - `<img src="/images/hero-facility-light.jpg" alt="Certified commercial technician inspecting a building circuit breaker panel" className="w-full aspect-[4/3] object-cover rounded-2xl border border-slate-200/80 shadow-sm" loading="eager" fetchPriority="high" />`
   - Clean aspect ratio (`aspect-[4/3]` on desktop, `aspect-[16/10]` on mobile), zero overlay badges or fake tooltips covering the photo.
6. **Bottom Proof Strip (3 Minimal Flat Cards)**:
   - Grid: `grid-cols-1 sm:grid-cols-3 gap-4 mt-12 pt-8 border-t border-slate-200/80`.
   - Each card: flat `rounded-xl border border-slate-200/90 bg-slate-50/60 px-5 py-4`, short bold title + 1 short supporting line (5–7 words max):
     1. `7 Commercial Trades` — `Electrical, HVAC, CCTV, networking & more.`
     2. `30–40 Min Priority SLA` — `Guaranteed physical arrival on Plan C.`
     3. `Flat-Rate Fair Billing` — `Upfront quotes with ৳350 inspection fee.`

---

## 3. Dark Mode Hero Specification (Farmora Inspired 50/50 Editorial Split)

### Design Principles
- **Remove dark sci-fi video clutter**: Replace the centered-text-over-video layout with a calm, sharp, 50/50 full-bleed split hero.
- **Zero neon glow**: No emerald drop shadows, no pill glows, no floating glassmorphism cards.
- **Zero orphan words**: Same balanced two-line editorial headline structure.

### Layout Structure (Full-Bleed 50/50 Split on `lg+`)
```text
+--------------------------------------+--------------------------------------+
|  LEFT HALF (50% — Matte #111917)     |  RIGHT HALF (50% — Full-Bleed Photo) |
|                                      |                                      |
|  Commercial maintenance,             |                                      |
|  handled right.                      |      hero-facility-dark.jpg          |
|                                      |      full-bleed w-full h-full        |
|  Verified electrical, HVAC, and      |      object-cover object-center      |
|  security technicians across Dhaka.  |      vivid, colorful, un-dimmed      |
|                                      |                                      |
|  [ Choose a plan ]   How it works    |                                      |
|                      ------------    |                                      |
+--------------------------------------+--------------------------------------+
```

### Exact Element Specs (Dark Mode)
1. **Container**: `hidden dark:grid lg:grid-cols-2 min-h-[600px] lg:min-h-[680px] bg-[#111917] border-b border-white/10`.
2. **Left Half (Matte Deep-Forest/Charcoal `#111917`)**:
   - Generous editorial padding: `flex flex-col justify-center px-6 sm:px-10 lg:px-14 xl:px-20 pt-28 pb-14 lg:pt-32 lg:pb-16 text-left`.
   - Headline (`<h1>`):
     - Copy: `Commercial maintenance,` `<br className="hidden sm:block" />` `handled right.` (`handled right.` in calm `#34d399` emerald-400, crisp white primary text `#f8fafc`).
     - Typography: `font-heading font-extrabold text-4xl sm:text-5xl lg:text-[52px] tracking-tight leading-[1.08] text-white text-balance`.
   - Subtitle (`<p>`):
     - Copy: `Verified electrical, HVAC, and security technicians across Mirpur & Dhaka.`
     - Typography: `text-base sm:text-lg text-slate-300 max-w-md leading-relaxed mt-5`.
   - CTAs (`mt-8 flex flex-wrap items-center gap-6`):
     - Primary: Solid rectangular-rounded button (`rounded-lg`, `px-6 py-3`, `bg-emerald-500 hover:bg-emerald-400 text-[#0b1311] font-semibold text-sm transition-colors`, **zero neon shadow/glow**) → `Choose a plan`.
     - Secondary: Clean underlined link (`text-sm font-medium text-slate-200 hover:text-white underline underline-offset-4 decoration-white/35 hover:decoration-emerald-400 transition-colors`) → `How it works`.
3. **Right Half (Full-Bleed Vivid Photograph)**:
   - `<div className="relative min-h-[320px] sm:min-h-[400px] lg:min-h-full overflow-hidden">`
   - `<img src="/images/hero-facility-dark.jpg" alt="Commercial electrical technician diagnosing switchgear with multimeter probes" className="w-full h-full object-cover object-center" loading="eager" fetchPriority="high" />`
   - Subtle 1px left edge seam on desktop (`lg:border-l lg:border-white/10`) — **no dark scrim hiding the photo**, letting the real colorful photography shine at full clarity.

---

## 4. Responsive & Accessibility Contract

| Breakpoint | Light Mode Behavior | Dark Mode Behavior |
|---|---|---|
| **Mobile (`< 640px`)** | Single column: headline + subtitle + CTAs on top (`pt-24`), rounded `aspect-[16/10]` photo directly below, 3 flat proof cards stacked (`gap-3`). Zero horizontal overflow. | Single column: matte `#111917` text block on top (`pt-24 pb-10`), crisp full-width `h-[300px]` photograph directly below. |
| **Tablet (`640px–1023px`)** | Single column with comfortable max-width (`max-w-3xl`), 3 proof cards in a clean 3-column horizontal row (`sm:grid-cols-3`). | Stacked 2-row editorial split with `h-[380px]` full-width photograph below the matte text panel. |
| **Desktop (`≥ 1024px`)** | 12-column split (`lg:col-span-6` text / `lg:col-span-6` rounded photo) + 3 flat proof cards below. | True 50/50 full-bleed split (`lg:grid-cols-2`, `lg:min-h-[680px]`) with matte `#111917` left panel and edge-to-edge full-height photograph on right. |
| **Accessibility** | Semantic `<h1>`, descriptive `alt` text on both hero images, WCAG AA contrast on `#111917` and `#ffffff`, `prefers-reduced-motion` respected. | Same accessibility guarantees; no auto-playing video distraction. |
