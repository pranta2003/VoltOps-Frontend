# VoltOps Landing Hero V3 — International Editorial Specification

> **Status**: Implementation Specification
> **Branch**: `feat/hero-v3-editorial`
> **Scope**: Upgrade typography (`Instrument Sans` + `Plus Jakarta Sans` 400/500/600 editorial weights), restore the original Dark Mode looping video with a Rivian/Polestar-style bottom-left editorial anchor, and refine the Light Mode split hero with a clean wide-angle modern commercial office architecture photograph.

---

## 1. Typography System Upgrade
- Load **`Instrument Sans`** (`wght@400;500;600`) alongside `Plus Jakarta Sans` and `Inter` in `index.html`.
- Register `editorial: ["'Instrument Sans'", "'Plus Jakarta Sans'", "Inter", "sans-serif"]` in `tailwind.config.js`.
- Add a clean `.hero-display` editorial type utility in `src/index.css` using `font-weight: 600` (never `font-extrabold` or `font-black`), `letter-spacing: -0.035em`, and `line-height: 1.05`.

## 2. Dark Mode Hero — Full-Bleed Video + Bottom-Left Editorial Anchor
- **Video Restored**: Exact original `/videos/hero-background.mp4` (`poster="/images/hero-video-poster.jpg"`, `autoPlay`, `loop`, `muted`, `playsInline`, `object-cover w-full h-full`, `objectPosition: "50% 25%"`).
- **Viewport**: `min-h-[92vh] max-h-[940px]` full-bleed edge-to-edge.
- **Directional Vignette Only**: `bg-gradient-to-t from-[#050807]/85 via-[#050807]/25 to-[#050807]/30` + subtle bottom-left radial scrim so the upper and center-right ~75% of the video stays vivid and unobstructed.
- **Bottom-Left Editorial Anchor** (`flex items-end pb-14 lg:pb-20`, `max-w-xl`):
  - Headline: `Facility ops, handled.` (`font-editorial font-semibold text-white tracking-[-0.035em] leading-[1.05]`, zero neon green gimmicks, zero orphan words).
  - Subtitle: `Verified commercial technicians across Dhaka, on demand.` (`text-white/75 text-base md:text-lg font-normal`).
  - Actions: Solid white `rounded-full` primary CTA (`Choose a plan →`, zero neon glow) + minimal `How it works →` link (`text-white/85 hover:text-white`).
- **Bottom-Right Micro Detail**: Understated `Scroll to explore` + hairline downward cue at bottom-right.

## 3. Light Mode Hero — Refined International Editorial Split
- **Photograph**: `public/images/hero-facility-light.jpg` (`1800 × 1202`, 243.3 KB, Unsplash modern glass & architectural commercial office corridor — bright, crisp, uncluttered).
- **Left Column**:
  - Headline: `Commercial maintenance, simplified.` (`font-editorial font-semibold text-[#0B1210] tracking-[-0.035em] leading-[1.06]`, 2 balanced lines).
  - Subtitle: `Verified electrical, HVAC, and security technicians across Mirpur & Dhaka.` (`text-slate-600`).
  - Actions: Crisp deep charcoal `rounded-lg` primary CTA (`Choose a plan →`) + subtle bordered `rounded-lg` secondary button (`How it works`).
  - Sleek single-row proof strip: `Mirpur 1 & 2 · 7 Trades · Flat-Rate Billing`.
- **Right Column**: `rounded-2xl aspect-[16/11] object-cover shadow-sm ring-1 ring-black/5` with `loading="eager"` and `fetchPriority="high"`.
- **Navbar Harmony**: Subtle translucent dark glass over Dark Mode full-bleed video and crisp translucent white over Light Mode canvas.
