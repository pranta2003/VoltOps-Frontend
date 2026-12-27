import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import Lenis from "lenis";
import "lenis/dist/lenis.css";

const HASH_ALIAS_MAP: Record<string, string> = {
  plans: "packages",
  "how-it-works": "how",
};

function resolveHashElement(hash: string): HTMLElement | null {
  const raw = hash.replace(/^#/, "").trim();
  if (!raw) return null;
  return (
    document.getElementById(raw) ??
    (HASH_ALIAS_MAP[raw] ? document.getElementById(HASH_ALIAS_MAP[raw]) : null)
  );
}

/**
 * Prevent Lenis from hijacking wheel/touch scroll inside modals, drawers,
 * chat panels, explicitly marked `[data-lenis-prevent]` regions, or inner
 * scrollable containers that actually overflow vertically.
 */
function shouldPreventLenis(node: HTMLElement | null): boolean {
  let el: HTMLElement | null = node;
  while (el && el !== document.body && el !== document.documentElement) {
    if (
      el.hasAttribute("data-lenis-prevent") ||
      el.hasAttribute("data-lenis-prevent-wheel") ||
      el.hasAttribute("data-lenis-prevent-touch") ||
      el.getAttribute("aria-modal") === "true" ||
      el.getAttribute("role") === "dialog"
    ) {
      return true;
    }

    const style = window.getComputedStyle(el);
    const overflowY = style.overflowY;
    if (
      (overflowY === "auto" || overflowY === "scroll" || overflowY === "overlay") &&
      el.scrollHeight > el.clientHeight + 1
    ) {
      return true;
    }

    el = el.parentElement;
  }
  return false;
}

export function SmoothScroll() {
  const location = useLocation();
  const lenisRef = useRef<Lenis | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let rafId = 0;

    const teardown = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (lenisRef.current) {
        lenisRef.current.destroy();
        lenisRef.current = null;
      }
    };

    const init = () => {
      teardown();
      if (mediaQuery.matches) return;

      const lenis = new Lenis({
        lerp: 0.09,
        smoothWheel: true,
        wheelMultiplier: 1,
        touchMultiplier: 1.5,
        prevent: (node) => shouldPreventLenis(node),
      });

      lenisRef.current = lenis;

      const raf = (time: number) => {
        lenis.raf(time);
        rafId = window.requestAnimationFrame(raf);
      };
      rafId = window.requestAnimationFrame(raf);
    };

    const handleHashClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

      const anchor = (event.target as HTMLElement | null)?.closest("a[href]") as
        | HTMLAnchorElement
        | null;
      if (!anchor) return;

      const href = anchor.getAttribute("href");
      if (!href || !href.startsWith("#")) return;

      if (href === "#") {
        event.preventDefault();
        if (lenisRef.current) {
          lenisRef.current.scrollTo(0);
        } else {
          window.scrollTo({ top: 0, behavior: mediaQuery.matches ? "auto" : "smooth" });
        }
        return;
      }

      const target = resolveHashElement(href);
      if (!target) return;

      event.preventDefault();
      if (lenisRef.current) {
        lenisRef.current.scrollTo(target, { offset: -80 });
      } else {
        target.scrollIntoView({ behavior: mediaQuery.matches ? "auto" : "smooth" });
      }
      if (window.location.hash !== href) {
        window.history.pushState(null, "", href);
      }
    };

    const handleMotionChange = () => {
      init();
    };

    init();
    document.addEventListener("click", handleHashClick);
    if (typeof mediaQuery.addEventListener === "function") {
      mediaQuery.addEventListener("change", handleMotionChange);
    }

    return () => {
      document.removeEventListener("click", handleHashClick);
      if (typeof mediaQuery.removeEventListener === "function") {
        mediaQuery.removeEventListener("change", handleMotionChange);
      }
      teardown();
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const lenis = lenisRef.current;
    if (location.hash) {
      const scrollToTarget = () => {
        const target = resolveHashElement(location.hash);
        if (!target) return;
        if (lenis) {
          lenis.scrollTo(target, { offset: -80 });
        } else {
          target.scrollIntoView();
        }
      };
      const frame = window.requestAnimationFrame(scrollToTarget);
      return () => window.cancelAnimationFrame(frame);
    }

    if (lenis) {
      lenis.scrollTo(0, { immediate: true });
    } else {
      window.scrollTo(0, 0);
    }
  }, [location.pathname, location.hash]);

  return null;
}

export default SmoothScroll;
