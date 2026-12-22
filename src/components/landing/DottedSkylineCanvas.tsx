import { useEffect, useRef } from "react";

type BuildingZone = "far-left" | "hero-back" | "hero-front" | "cutout" | "warm-back" | "warm-front" | "far-right";

interface BuildingSpec {
  /** Normalized horizontal start [0..1] */
  xStart: number;
  /** Normalized horizontal width [0..1] */
  width: number;
  /** Normalized body height relative to canvas height [0..1] */
  height: number;
  zone: BuildingZone;
  /** Stepped architectural setback crown */
  steppedTop?: boolean;
  /** Double-tier setback crown for hero skyscrapers */
  doubleStep?: boolean;
  /** Narrow top spire height added above body height */
  spireHeight?: number;
  /** Quiet VoltOps emerald-teal vertical accent shaft (right-center mid-ground only) */
  tealAccent?: boolean;
}

const SKYLINE_BUILDINGS: BuildingSpec[] = [
  // ── Far-left low/mid skyline (x: 0.00–0.24, heights 0.16–0.38) ─────────
  { xStart: 0.0, width: 0.056, height: 0.22, zone: "far-left" },
  { xStart: 0.052, width: 0.064, height: 0.34, zone: "far-left", steppedTop: true },
  { xStart: 0.112, width: 0.056, height: 0.26, zone: "far-left" },
  { xStart: 0.164, width: 0.076, height: 0.38, zone: "far-left", steppedTop: true },

  // ── Open center-stage hero cluster — back layer (x: 0.24–0.58) ─────────
  { xStart: 0.24, width: 0.064, height: 0.54, zone: "hero-back", steppedTop: true },
  { xStart: 0.298, width: 0.076, height: 0.72, zone: "hero-back", doubleStep: true },
  { xStart: 0.368, width: 0.088, height: 0.85, zone: "hero-back", doubleStep: true, spireHeight: 0.07 },
  { xStart: 0.45, width: 0.074, height: 0.74, zone: "hero-back", steppedTop: true },
  { xStart: 0.518, width: 0.064, height: 0.52, zone: "hero-back" },

  // ── Open center-stage hero cluster — front layer (x: 0.24–0.58) ────────
  { xStart: 0.252, width: 0.052, height: 0.46, zone: "hero-front" },
  { xStart: 0.322, width: 0.064, height: 0.64, zone: "hero-front", steppedTop: true },
  { xStart: 0.388, width: 0.064, height: 0.82, zone: "hero-front", doubleStep: true, spireHeight: 0.06 },
  { xStart: 0.472, width: 0.058, height: 0.6, zone: "hero-front", steppedTop: true },
  { xStart: 0.532, width: 0.048, height: 0.45, zone: "hero-front" },

  // ── 2 Dark foreground cutout buildings for 3D depth in center lower front
  { xStart: 0.292, width: 0.072, height: 0.33, zone: "cutout", steppedTop: true },
  { xStart: 0.446, width: 0.078, height: 0.39, zone: "cutout", steppedTop: true },

  // ── Right-center warm-glow towers — back layer (x: 0.58–0.88) ──────────
  { xStart: 0.58, width: 0.066, height: 0.64, zone: "warm-back", steppedTop: true, tealAccent: true },
  { xStart: 0.642, width: 0.074, height: 0.8, zone: "warm-back", doubleStep: true },
  { xStart: 0.71, width: 0.068, height: 0.72, zone: "warm-back", steppedTop: true },
  { xStart: 0.774, width: 0.064, height: 0.84, zone: "warm-back", steppedTop: true },
  { xStart: 0.834, width: 0.05, height: 0.58, zone: "warm-back" },

  // ── Right-center warm-glow towers — front layer (x: 0.58–0.88) ─────────
  { xStart: 0.594, width: 0.052, height: 0.5, zone: "warm-front" },
  { xStart: 0.658, width: 0.056, height: 0.62, zone: "warm-front", steppedTop: true },
  { xStart: 0.724, width: 0.054, height: 0.56, zone: "warm-front", tealAccent: true },
  { xStart: 0.788, width: 0.054, height: 0.68, zone: "warm-front", steppedTop: true },
  { xStart: 0.84, width: 0.042, height: 0.48, zone: "warm-front" },

  // ── Far-right tapering stepped silhouettes (x: 0.88–1.00, 0.22–0.52) ───
  { xStart: 0.88, width: 0.048, height: 0.52, zone: "far-right", steppedTop: true },
  { xStart: 0.924, width: 0.042, height: 0.36, zone: "far-right", steppedTop: true },
  { xStart: 0.962, width: 0.04, height: 0.23, zone: "far-right" },
];

const LAYER_PRIORITY: Record<BuildingZone, number> = {
  "far-left": 1,
  "far-right": 1,
  "hero-back": 2,
  "warm-back": 2,
  "hero-front": 3,
  "warm-front": 3,
  cutout: 4,
};

/** Deterministic integer hash in [0, 1) for stable facade patterns across resizes. */
function dotHash(col: number, row: number, seed: number): number {
  let n = (col * 374761393 + row * 668265263 + seed * 1442695041) | 0;
  n = (n ^ (n >> 13)) * 1274126177;
  n = n ^ (n >> 16);
  return (n >>> 0) / 4294967296;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function rgba(r: number, g: number, b: number, a: number): string {
  return `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${a.toFixed(3)})`;
}

function fillRoundedSquare(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  radius: number
) {
  ctx.beginPath();
  if (typeof ctx.roundRect === "function") {
    ctx.roundRect(x, y, size, size, radius);
  } else {
    ctx.rect(x, y, size, size);
  }
  ctx.fill();
}

interface HitResult {
  building: BuildingSpec;
  buildingIdx: number;
  effectiveHeight: number;
  relX: number;
  isRoof: boolean;
  isSetbackBand: boolean;
  isSpire: boolean;
  isInterior: boolean;
}

function resolveBuildingAt(
  normX: number,
  normHeightFromBottom: number,
  stepHeight: number
): HitResult | null {
  let best: HitResult | null = null;
  let bestPriority = -1;

  for (let i = 0; i < SKYLINE_BUILDINGS.length; i++) {
    const b = SKYLINE_BUILDINGS[i];
    const xEnd = b.xStart + b.width;
    if (normX < b.xStart || normX > xEnd) continue;

    const priority = LAYER_PRIORITY[b.zone];
    if (priority < bestPriority) continue;

    const relX = (normX - b.xStart) / b.width;
    let effectiveHeight = b.height;
    let setbackShoulder = -1;

    if (b.doubleStep) {
      if (relX < 0.16 || relX > 0.84) {
        effectiveHeight = b.height * 0.78;
      } else if (relX < 0.31 || relX > 0.69) {
        effectiveHeight = b.height * 0.9;
        setbackShoulder = b.height * 0.78;
      } else {
        setbackShoulder = b.height * 0.9;
      }
    } else if (b.steppedTop) {
      if (relX < 0.2 || relX > 0.8) {
        effectiveHeight = b.height * 0.84;
      } else {
        setbackShoulder = b.height * 0.84;
      }
    }

    // Check narrow spire/crown above main body
    if (b.spireHeight && relX >= 0.44 && relX <= 0.56) {
      const spireTop = b.height + b.spireHeight;
      if (normHeightFromBottom > effectiveHeight && normHeightFromBottom <= spireTop) {
        bestPriority = priority;
        best = {
          building: b,
          buildingIdx: i,
          effectiveHeight: spireTop,
          relX,
          isRoof: true,
          isSetbackBand: false,
          isSpire: true,
          isInterior: false,
        };
        continue;
      }
    }

    if (normHeightFromBottom <= effectiveHeight) {
      const isRoof = normHeightFromBottom >= effectiveHeight - stepHeight * 1.15;
      const isSetbackBand =
        setbackShoulder > 0 &&
        Math.abs(normHeightFromBottom - setbackShoulder) <= stepHeight * 0.75;
      const isInterior =
        !isRoof &&
        relX > 0.08 &&
        relX < 0.92 &&
        normHeightFromBottom > stepHeight * 1.4;

      bestPriority = priority;
      best = {
        building: b,
        buildingIdx: i,
        effectiveHeight,
        relX,
        isRoof,
        isSetbackBand,
        isSpire: false,
        isInterior,
      };
    }
  }

  return best;
}

/**
 * Procedural DPR-scaled HTML5 canvas rendering a Puku-grade architectural
 * dot-matrix city skyline anchored to the bottom of the dark landing footer.
 */
export function DottedSkylineCanvas({ className = "" }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const draw = () => {
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(1, Math.floor(rect.width));
      const height = Math.max(1, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const isDesktop = width >= 768;
      const pitch = isDesktop ? 6 : 5;
      const dotSize = isDesktop ? 3.2 : 2.6;
      const dotRadius = 0.5;
      const offset = (pitch - dotSize) * 0.5;

      const cols = Math.ceil(width / pitch);
      const rows = Math.ceil(height / pitch);
      const stepHeight = pitch / height;

      for (let row = 0; row < rows; row++) {
        const y = height - (row + 1) * pitch + offset;
        if (y + dotSize < 0) continue;

        const normHeightFromBottom = ((row + 0.5) * pitch) / height;

        for (let col = 0; col < cols; col++) {
          const x = col * pitch + offset;
          const normX = ((col + 0.5) * pitch) / width;

          const hit = resolveBuildingAt(normX, normHeightFromBottom, stepHeight);

          if (!hit) {
            // Subtle atmospheric sky dot-stars/haze at the bottom corners only
            const inCorner = (normX < 0.23 || normX > 0.85) && normHeightFromBottom < 0.44;
            if (inCorner) {
              const starNoise = dotHash(col, row, 907);
              if (starNoise > 0.968) {
                const cornerFade = Math.max(0.15, 1 - normHeightFromBottom / 0.44);
                const alpha = (0.12 + (starNoise - 0.968) * 4.5) * cornerFade;
                ctx.fillStyle = rgba(135, 152, 224, Math.min(0.28, alpha));
                fillRoundedSquare(ctx, x, y, dotSize * 0.82, dotRadius);
              }
            }
            continue;
          }

          const { building, buildingIdx, effectiveHeight, relX, isRoof, isSetbackBand, isSpire, isInterior } = hit;
          // Vertical brightness envelope: brightest in upper-mid facade, softly dimming near bottom base
          const relY = Math.min(1, Math.max(0, normHeightFromBottom / Math.max(0.05, effectiveHeight)));
          const envelope =
            relY < 0.28
              ? 0.52 + 0.48 * (relY / 0.28)
              : relY < 0.86
                ? 0.94 + 0.06 * Math.sin(((relY - 0.28) / 0.58) * Math.PI)
                : 0.96;

          const cellHash = dotHash(col, row, buildingIdx * 31 + 17);
          const colRibHash = dotHash(col, 0, buildingIdx * 19 + 5);

          if (building.zone === "cutout") {
            // Dark foreground cutout silhouette (#181A22, alpha 0.95) for real 3D overlap depth
            ctx.fillStyle = isRoof
              ? "rgba(38, 43, 58, 0.95)"
              : "rgba(24, 26, 34, 0.95)";
            fillRoundedSquare(ctx, x, y, dotSize, dotRadius);
            continue;
          }

          if (building.zone === "far-left") {
            // Muted indigo-slate (#343E5C, alpha 0.32–0.50) keeping left brand/tagline legible
            const baseAlpha = isRoof ? 0.48 : col % 2 === 0 ? 0.4 : 0.32;
            const alpha = Math.min(0.5, Math.max(0.22, baseAlpha * envelope));
            ctx.fillStyle = rgba(52, 62, 92, alpha);
            fillRoundedSquare(ctx, x, y, dotSize, dotRadius);
            continue;
          }

          if (building.zone === "far-right") {
            // Deep slate (#293047) tapering edge silhouettes
            const baseAlpha = isRoof ? 0.62 : col % 2 === 0 ? 0.5 : 0.42;
            const alpha = Math.min(0.65, baseAlpha * envelope);
            ctx.fillStyle = rgba(41, 48, 71, alpha);
            fillRoundedSquare(ctx, x, y, dotSize, dotRadius);
            continue;
          }

          if (building.zone === "hero-back" || building.zone === "hero-front") {
            const isFront = building.zone === "hero-front";
            const isVerticalRib = col % 2 === 0;
            const isHorizontalBand = row % 8 === 0;

            // Rich luminous periwinkle/indigo-blue (#5E6EB5 -> #8798E0, alpha 0.62–0.88)
            let tone = isFront ? 0.65 : 0.35;
            let alpha = isFront ? 0.74 : 0.64;

            if (isSpire || isRoof || isSetbackBand) {
              tone = 0.98;
              alpha = isFront ? 0.88 : 0.8;
            } else if (isHorizontalBand && isInterior) {
              tone = 0.85;
              alpha = isFront ? 0.84 : 0.76;
            } else if (isInterior && isVerticalRib) {
              tone = 0.72 + cellHash * 0.22;
              alpha = (isFront ? 0.8 : 0.72) * (0.88 + cellHash * 0.12);
            } else if (isInterior && cellHash > 0.74) {
              tone = 0.82;
              alpha = 0.78;
            } else {
              tone = isFront ? 0.38 : 0.18;
              alpha = isFront ? 0.68 : 0.62;
            }

            const finalAlpha = Math.min(0.88, Math.max(0.36, alpha * envelope));
            const r = lerp(94, 135, tone);
            const g = lerp(110, 152, tone);
            const b = lerp(181, 224, tone);
            ctx.fillStyle = rgba(r, g, b, finalAlpha);
            fillRoundedSquare(ctx, x, y, dotSize, dotRadius);
            continue;
          }

          // Right-center warm-glow towers (warm-back / warm-front)
          const isFrontWarm = building.zone === "warm-front";
          const isTealShaft =
            building.tealAccent &&
            isInterior &&
            relX >= 0.44 &&
            relX <= 0.56 &&
            relY > 0.22 &&
            relY < 0.86;

          if (isTealShaft) {
            // Subtle restrained teal/emerald vertical accent shaft (#38A889, alpha 0.42)
            ctx.fillStyle = rgba(56, 168, 137, 0.42 * envelope);
            fillRoundedSquare(ctx, x, y, dotSize, dotRadius);
            continue;
          }

          // Warm amber-gold vertical window strips (#D8A657 -> #F0C674, alpha 0.52–0.78)
          const isWarmStripLane = isInterior && col % 2 === 1 && colRibHash > 0.34;
          const isWarmWindowLit = isWarmStripLane && (cellHash > 0.26 || row % 5 === 0);

          if (isWarmWindowLit) {
            const warmTone = Math.min(1, 0.25 + cellHash * 0.75);
            const r = lerp(216, 240, warmTone);
            const g = lerp(166, 198, warmTone);
            const b = lerp(87, 116, warmTone);
            const warmAlpha = lerp(0.52, 0.78, warmTone) * envelope;
            ctx.fillStyle = rgba(r, g, b, warmAlpha);
            fillRoundedSquare(ctx, x, y, dotSize, dotRadius);
            continue;
          }

          // Cool slate facade (#3F4B73)
          let slateAlpha = isFrontWarm ? 0.58 : 0.48;
          if (isRoof || isSetbackBand) {
            slateAlpha = 0.68;
          } else if (col % 2 === 0) {
            slateAlpha = isFrontWarm ? 0.54 : 0.44;
          }
          ctx.fillStyle = rgba(63, 75, 115, slateAlpha * envelope);
          fillRoundedSquare(ctx, x, y, dotSize, dotRadius);
        }
      }
    };

    draw();

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(() => draw());
      observer.observe(canvas);
    }
    window.addEventListener("resize", draw, { passive: true });

    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", draw);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 h-full w-full ${className}`.trim()}
    />
  );
}

export default DottedSkylineCanvas;
