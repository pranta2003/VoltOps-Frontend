import { useEffect, useRef } from "react";

interface BuildingSpec {
  /** Normalized horizontal start [0..1] */
  xStart: number;
  /** Normalized horizontal width [0..1] */
  width: number;
  /** Normalized height relative to canvas height [0..1] */
  height: number;
  /** Optional stepped crown (narrower top tier) */
  steppedTop?: boolean;
  /** Optional thin antenna spire at center */
  spire?: boolean;
}

const BACK_SKYLINE: BuildingSpec[] = [
  { xStart: 0.0, width: 0.075, height: 0.58 },
  { xStart: 0.068, width: 0.085, height: 0.72, steppedTop: true },
  { xStart: 0.145, width: 0.09, height: 0.48 },
  { xStart: 0.23, width: 0.07, height: 0.4 },
  { xStart: 0.305, width: 0.095, height: 0.33 },
  { xStart: 0.405, width: 0.08, height: 0.28 },
  { xStart: 0.49, width: 0.09, height: 0.34 },
  { xStart: 0.585, width: 0.085, height: 0.42 },
  { xStart: 0.675, width: 0.08, height: 0.56, steppedTop: true },
  { xStart: 0.76, width: 0.095, height: 0.68 },
  { xStart: 0.85, width: 0.08, height: 0.76, steppedTop: true },
  { xStart: 0.925, width: 0.08, height: 0.54 },
];

const FRONT_SKYLINE: BuildingSpec[] = [
  { xStart: 0.0, width: 0.055, height: 0.46 },
  { xStart: 0.058, width: 0.065, height: 0.64, spire: true },
  { xStart: 0.128, width: 0.072, height: 0.42 },
  { xStart: 0.205, width: 0.06, height: 0.35 },
  { xStart: 0.272, width: 0.078, height: 0.26 },
  { xStart: 0.36, width: 0.068, height: 0.22 },
  { xStart: 0.44, width: 0.082, height: 0.24 },
  { xStart: 0.532, width: 0.07, height: 0.29 },
  { xStart: 0.612, width: 0.074, height: 0.36 },
  { xStart: 0.695, width: 0.068, height: 0.48, steppedTop: true },
  { xStart: 0.772, width: 0.065, height: 0.62, spire: true },
  { xStart: 0.844, width: 0.076, height: 0.52 },
  { xStart: 0.926, width: 0.076, height: 0.42 },
];

/** Deterministic hash in [0, 1) for stable window-dot placement across resizes. */
function dotHash(col: number, row: number, seed: number): number {
  let n = (col * 374761393 + row * 668265263 + seed * 1442695041) | 0;
  n = (n ^ (n >> 13)) * 1274126177;
  n = n ^ (n >> 16);
  return (n >>> 0) / 4294967296;
}

function getBuildingDotInfo(
  buildings: BuildingSpec[],
  normX: number,
  normHeightFromBottom: number,
  stepHeight: number
): { hit: boolean; isRoof: boolean; isInterior: boolean; buildingIdx: number } {
  for (let i = 0; i < buildings.length; i++) {
    const b = buildings[i];
    const xEnd = b.xStart + b.width;
    if (normX < b.xStart || normX > xEnd) continue;

    let effectiveHeight = b.height;
    const relX = (normX - b.xStart) / b.width;

    if (b.steppedTop && (relX < 0.22 || relX > 0.78)) {
      effectiveHeight = b.height * 0.84;
    }

    if (b.spire && relX >= 0.44 && relX <= 0.56 && normHeightFromBottom <= b.height + 0.1) {
      if (normHeightFromBottom > b.height) {
        return { hit: true, isRoof: true, isInterior: false, buildingIdx: i };
      }
    }

    if (normHeightFromBottom <= effectiveHeight) {
      const isRoof = normHeightFromBottom >= effectiveHeight - stepHeight * 1.15;
      const isInterior = !isRoof && relX > 0.12 && relX < 0.88 && normHeightFromBottom > stepHeight * 1.5;
      return { hit: true, isRoof, isInterior, buildingIdx: i };
    }
  }
  return { hit: false, isRoof: false, isInterior: false, buildingIdx: -1 };
}

/**
 * Procedural DPR-scaled HTML5 canvas rendering a minimalist dot-matrix city skyline
 * anchored to the bottom of the dark landing footer.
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

      const isCompact = width < 640;
      const pitch = isCompact ? 7 : 8;
      const radius = isCompact ? 1.2 : 1.35;
      const cols = Math.ceil(width / pitch);
      const rows = Math.ceil(height / pitch);
      const stepHeight = pitch / height;

      for (let row = 0; row < rows; row++) {
        const y = height - row * pitch - pitch * 0.5;
        if (y < 0) continue;

        const normHeightFromBottom = (row * pitch) / height;
        // Gentle horizon fade near top edge of footer
        const verticalAttenuation = Math.min(1, Math.max(0.25, 1.05 - normHeightFromBottom * 0.65));

        for (let col = 0; col < cols; col++) {
          const x = col * pitch + pitch * 0.5;
          const normX = x / width;

          const front = getBuildingDotInfo(FRONT_SKYLINE, normX, normHeightFromBottom, stepHeight);
          if (front.hit) {
            let fill = `rgba(100, 116, 139, ${(0.28 * verticalAttenuation).toFixed(3)})`;
            let dotRadius = radius;

            if (front.isRoof) {
              fill = `rgba(148, 163, 184, ${(0.38 * verticalAttenuation).toFixed(3)})`;
            } else if (front.isInterior) {
              const h = dotHash(col, row, front.buildingIdx + 17);
              if (h > 0.968) {
                // Emerald / teal lit window accent
                fill =
                  h > 0.985
                    ? "rgba(45, 212, 191, 0.58)"
                    : "rgba(16, 185, 129, 0.64)";
                dotRadius = radius * 1.1;
              } else if (h < 0.022) {
                // Warm amber / gold lit window accent
                fill =
                  h < 0.01
                    ? "rgba(251, 191, 36, 0.52)"
                    : "rgba(245, 158, 11, 0.58)";
                dotRadius = radius * 1.08;
              } else {
                fill = `rgba(99, 115, 148, ${(0.24 * verticalAttenuation).toFixed(3)})`;
              }
            }

            ctx.fillStyle = fill;
            ctx.beginPath();
            ctx.arc(x, y, dotRadius, 0, Math.PI * 2);
            ctx.fill();
            continue;
          }

          const back = getBuildingDotInfo(BACK_SKYLINE, normX, normHeightFromBottom, stepHeight);
          if (back.hit) {
            const h = dotHash(col, row, back.buildingIdx + 101);
            let fill = `rgba(71, 85, 105, ${(0.2 * verticalAttenuation).toFixed(3)})`;
            if (back.isInterior && h > 0.986) {
              fill = "rgba(16, 185, 129, 0.36)";
            } else if (back.isInterior && h < 0.01) {
              fill = "rgba(245, 158, 11, 0.32)";
            } else if (back.isRoof) {
              fill = `rgba(99, 102, 241, ${(0.22 * verticalAttenuation).toFixed(3)})`;
            }

            ctx.fillStyle = fill;
            ctx.beginPath();
            ctx.arc(x, y, radius * 0.92, 0, Math.PI * 2);
            ctx.fill();
          }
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
      className={`pointer-events-none block w-full h-full ${className}`}
    />
  );
}

export default DottedSkylineCanvas;
