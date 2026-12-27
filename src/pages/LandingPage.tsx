import { useState, useEffect, useRef, FormEvent, FC } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion, useScroll, useSpring, useReducedMotion, useInView } from "framer-motion";
import { useTheme } from "../context/ThemeContext";
import { useAuth } from "../context/AuthContext";
import { ThemeToggle } from "../components/ThemeToggle";
import { SpotlightCard } from "../components/landing/SpotlightCard";
import { AnimatedCounter } from "../components/landing/AnimatedCounter";
import { LightHeroVisual } from "../components/landing/LightHeroVisual";
import { DottedSkylineCanvas } from "../components/landing/DottedSkylineCanvas";
import { FairBillingPolicy } from "../components/FairBillingPolicy";
import { COVERAGE_PLANS } from "../config/coveragePricing";
import { OPERATIONAL_REACH_METRICS } from "../config/operationalReach";
import {
  IconProps,
  ZapIcon,
  SnowflakeIcon,
  ShieldCheckIcon,
  ServerIcon,
  WrenchIcon,
  ClockIcon,
  CalendarIcon,
  CheckCircleIcon,
  MapPinIcon,
  ArrowRightIcon,
  BuildingIcon,
  CompassIcon,
  FileTextIcon,
  AlertTriangleIcon,
  RadioIcon,
  MailIcon,
  PhoneIcon,
  SettingsIcon,
  LaptopIcon,
} from "../components/Icons";

// ── Coverage Plan IDs ────────────────────────────────────────────────────
export type PlanId = "8hr" | "247-standard" | "247-priority" | "custom";

// ── 7 Canonical Commercial Service Trades ─────────────────────────────────
interface ServiceTrade {
  id: string;
  title: string;
  canonicalName: string;
  icon: FC<IconProps>;
  accentColor: string;
  glowClass: string;
  badge: string;
  slaBadge: string;
  shortDesc: string;
  capabilities: string[];
}

const CORE_SERVICES: ServiceTrade[] = [
  {
    id: "electrical",
    title: "Electrical & Power",
    canonicalName: "Electrical and power systems",
    icon: ZapIcon,
    accentColor: "#10b981",
    glowClass: "glow-card-emerald",
    badge: "Electrical",
    slaBadge: "30–40 Min SLA",
    shortDesc: "Commercial electrical systems, switchgear, backup power, and distribution panels.",
    capabilities: ["Generators", "Switchgear", "Panels"],
  },
  {
    id: "hvac",
    title: "AC, HVAC & Cooling",
    canonicalName: "AC, HVAC, and cooling",
    icon: SnowflakeIcon,
    accentColor: "#38bdf8",
    glowClass: "glow-card-cyan",
    badge: "AC / HVAC",
    slaBadge: "30–40 Min SLA",
    shortDesc: "Central chillers, cooling towers, refrigerant systems, and air handling units.",
    capabilities: ["Chillers", "Cooling Plants", "Ventilation"],
  },
  {
    id: "security",
    title: "CCTV & Security",
    canonicalName: "CCTV and security",
    icon: ShieldCheckIcon,
    accentColor: "#a855f7",
    glowClass: "glow-card-purple",
    badge: "Security",
    slaBadge: "30–40 Min SLA",
    shortDesc: "Surveillance networks, biometric access control, perimeter sensors, and alarms.",
    capabilities: ["CCTV Networks", "Biometrics", "Access Gates"],
  },
  {
    id: "networking",
    title: "Networking & Hardware",
    canonicalName: "Internet, networking, and hardware",
    icon: ServerIcon,
    accentColor: "#10b981",
    glowClass: "glow-card-emerald",
    badge: "Networking",
    slaBadge: "30–40 Min SLA",
    shortDesc: "Enterprise server racks, managed switches, structured cabling, and fiber feeds.",
    capabilities: ["Server Racks", "Switches", "Fiber Lines"],
  },
  {
    id: "software",
    title: "IT & Software Support",
    canonicalName: "IT and software support",
    icon: LaptopIcon,
    accentColor: "#6366f1",
    glowClass: "glow-card-indigo",
    badge: "IT Support",
    slaBadge: "30–40 Min SLA",
    shortDesc: "On-site system recovery, POS hardware, network security, and terminal diagnostics.",
    capabilities: ["System Recovery", "POS Terminals", "Firewalls"],
  },
  {
    id: "plumbing",
    title: "Plumbing & Water Systems",
    canonicalName: "Plumbing and water systems",
    icon: WrenchIcon,
    accentColor: "#06b6d4",
    glowClass: "glow-card-cyan",
    badge: "Plumbing",
    slaBadge: "30–40 Min SLA",
    shortDesc: "Commercial water mains, pressure booster pumps, drainage lines, and valves.",
    capabilities: ["Booster Pumps", "Water Mains", "Valves & Drains"],
  },
  {
    id: "facility",
    title: "Facility Maintenance",
    canonicalName: "Facility maintenance",
    icon: BuildingIcon,
    accentColor: "#f43f5e",
    glowClass: "glow-card-purple",
    badge: "Facility",
    slaBadge: "30–40 Min SLA",
    shortDesc: "Automatic sliding doors, industrial roll-up shutters, and structural upkeep.",
    capabilities: ["Auto Doors", "Roll-Up Shutters", "Structural Upkeep"],
  },
];

// ── 5 Operational Workflow Steps (Concise, 10-14 words each) ──────────────
const WORKFLOW_STEPS = [
  { step: 1, icon: FileTextIcon, title: "Select Coverage", desc: "Select your coverage window and arrival SLA." },
  { step: 2, icon: AlertTriangleIcon, title: "Submit Request", desc: "Report breakdowns instantly via mobile or web." },
  { step: 3, icon: CompassIcon, title: "Verified Matching", desc: "Automated verification of license, skills, and proximity." },
  { step: 4, icon: ZapIcon, title: "Technician Arrives", desc: "Certified tech arrives within your guaranteed window." },
  { step: 5, icon: CheckCircleIcon, title: "Digital Sign-Off", desc: "On-site inspection, approval, and digital billing." },
];

// ── 4 Role Workspaces (Concise, 1-2 lines each) ───────────────────────────
const ROLE_WORKSPACES = [
  { icon: BuildingIcon, title: "Commercial Customer", desc: "Submit breakdown requests, track technician arrival countdowns, and approve digital receipts.", glow: "glow-card-emerald" },
  { icon: RadioIcon, title: "Dispatcher Console", desc: "Review incoming requests, evaluate candidate match scores, and confirm certified assignments.", glow: "glow-card-cyan" },
  { icon: WrenchIcon, title: "Field Technician", desc: "Manage active shift rosters, update job progression, and log on-site completion notes.", glow: "glow-card-cyan" },
  { icon: SettingsIcon, title: "Administrator", desc: "Govern staff accounts, verify technician skill passports, and audit operational event logs.", glow: "glow-card-indigo" },
];

// ── 3 Regional Coverage Hubs ─────────────────────────────────────────────
const REGIONAL_HUBS = [
  {
    name: "Dhaka Central Hub",
    coverage: "Motijheel · Tejgaon · Gulshan · Banani · Dhanmondi",
    desc: "Rapid response across commercial office towers, corporate headquarters, and retail complexes.",
    sla: "30–40 Min SLA",
  },
  {
    name: "EPZ Industrial Core",
    coverage: "Savar · Ashulia · Gazipur Industrial Clusters",
    desc: "Heavy-duty power, HVAC, and mechanical upkeep for manufacturing plants and export zones.",
    sla: "30–40 Min SLA",
  },
  {
    name: "Chittagong Port Hub",
    coverage: "Agrabad Commercial Area · Port Zone · Halishahar",
    desc: "Continuous service coordination for maritime logistics, cold storage, and port warehouses.",
    sla: "30–40 Min SLA",
  },
];

// ── Ambient Background Particles (Subtle, Performant Floating Specks) ─────
const AMBIENT_PARTICLES = [
  { id: 1, top: "12%", left: "15%", size: 4, duration: 16, delay: 0 },
  { id: 2, top: "28%", left: "82%", size: 5, duration: 20, delay: 2 },
  { id: 3, top: "45%", left: "22%", size: 3, duration: 18, delay: 4 },
  { id: 4, top: "62%", left: "75%", size: 4, duration: 22, delay: 1 },
  { id: 5, top: "78%", left: "35%", size: 5, duration: 19, delay: 3 },
  { id: 6, top: "88%", left: "68%", size: 3, duration: 17, delay: 5 },
];

// ── Logo Mark with Framer Motion Micro-Interaction ───────────────────────
function LogoMark({ size = 34 }: { size?: number }) {
  return (
    <motion.div
      animate={{ y: [0, -4, 0], scale: [1, 1.03, 1] }}
      whileHover={{ scale: 1.08, rotate: 2 }}
      whileTap={{ scale: 0.95 }}
      transition={{
        y: { duration: 2.2, repeat: Infinity, ease: "easeInOut" },
        scale: { duration: 2.2, repeat: Infinity, ease: "easeInOut" },
      }}
      className="relative flex items-center justify-center rounded-2xl bg-gradient-to-br from-[#10b981] via-[#059669] to-[#047857] shadow-[0_0_20px_rgba(16,185,129,0.45)] cursor-pointer overflow-hidden group shrink-0"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <span className="absolute -inset-full bg-gradient-to-r from-transparent via-white/30 to-transparent rotate-45 transform -translate-x-full group-hover:translate-x-full transition-transform duration-700 ease-in-out" />
      <span className="absolute inset-0 rounded-2xl border border-white/30 opacity-70 animate-pulse" />
      <ZapIcon size={Math.round(size * 0.52)} className="relative text-white drop-shadow transition-transform duration-200 group-hover:scale-110" />
    </motion.div>
  );
}

// ── Check Icon ───────────────────────────────────────────────────────────
function CheckIcon({ className = "" }: { className?: string }) {
  return (
    <svg className={`w-3.5 h-3.5 shrink-0 ${className}`} viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
      <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
    </svg>
  );
}

// ── Smooth Count-Up Metric Component for Reach Statistics ────────────────
function CountUpMetric({
  value,
  decimals = 0,
  suffix = "",
}: {
  value: number;
  decimals?: number;
  suffix?: string;
}) {
  const shouldReduce = useReducedMotion();
  const [displayValue, setDisplayValue] = useState(shouldReduce ? value : 0);
  const nodeRef = useRef<HTMLSpanElement>(null);
  const inView = useInView(nodeRef, { once: true, margin: "-20px" });

  useEffect(() => {
    if (shouldReduce || !inView) return;
    const durationMs = 1200;
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / durationMs, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = value * eased;
      setDisplayValue(decimals > 0 ? parseFloat(current.toFixed(decimals)) : Math.round(current));
      if (progress < 1) {
        requestAnimationFrame(step);
      }
    };

    requestAnimationFrame(step);
  }, [inView, value, decimals, shouldReduce]);

  return (
    <span ref={nodeRef} className="tabular-nums">
      {decimals > 0 ? displayValue.toFixed(decimals) : displayValue}
      {suffix && <span className="font-sans font-bold ml-0.5 text-2xl sm:text-3xl text-emerald-500">{suffix}</span>}
    </span>
  );
}

// ── Wordmark Letters for Staggered Entrance ──────────────────────────────
const WORDMARK_LETTERS = ["V", "o", "l", "t", "O", "p", "s"];

const wordmarkContainerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.04,
      delayChildren: 0.12,
    },
  },
};

const wordmarkLetterVariants = {
  hidden: { opacity: 0, y: 5, filter: "blur(2px)" },
  visible: {
    opacity: 1,
    y: 0,
    filter: "blur(0px)",
    transition: { duration: 0.3, ease: [0.16, 1, 0.3, 1] as const },
  },
};

const statusDotVariants = {
  hidden: { scale: 0, opacity: 0 },
  visible: {
    scale: 1,
    opacity: 1,
    transition: { delay: 0.45, duration: 0.35, ease: "easeOut" as const },
  },
};

// ── Main Landing Page Component ──────────────────────────────────────────
export function LandingPage() {
  const navigate = useNavigate();
  const { resolved, setTheme } = useTheme();
  const { user } = useAuth();
  const isDark = resolved === "dark";
  const shouldReduceMotion = useReducedMotion();

  // Scroll progress with smooth spring
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 100,
    damping: 30,
    restDelta: 0.001,
  });

  // Page title
  useEffect(() => {
    document.title = "VoltOps | Commercial Field Service & Emergency Technician Coordination";
  }, []);

  // Sticky nav shadow
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const handler = () => setScrolled(window.scrollY > 24);
    window.addEventListener("scroll", handler, { passive: true });
    return () => window.removeEventListener("scroll", handler);
  }, []);

  // Context-aware navbar: adapts appearance to whether the section directly behind the floating navbar is dark or light
  const [activeSectionTone, setActiveSectionTone] = useState<"dark" | "light">(() => (isDark ? "dark" : "light"));

  useEffect(() => {
    if (isDark) {
      setActiveSectionTone("dark");
      return;
    }

    const sections = Array.from(document.querySelectorAll<HTMLElement>("[data-section-tone]"));
    if (!sections.length) return;

    const determineTone = () => {
      if (isDark) {
        setActiveSectionTone("dark");
        return;
      }
      const sampleY = 40; // vertical center of floating navbar
      const sampleX = window.innerWidth / 2;
      const el = document.elementFromPoint(sampleX, sampleY);
      const matched = el?.closest<HTMLElement>("[data-section-tone]");
      if (matched) {
        const toneAttr = matched.getAttribute("data-section-tone");
        setActiveSectionTone(toneAttr === "dark" ? "dark" : "light");
        return;
      }
      for (const sec of sections) {
        const rect = sec.getBoundingClientRect();
        if (rect.top <= sampleY && rect.bottom >= sampleY) {
          const toneAttr = sec.getAttribute("data-section-tone");
          setActiveSectionTone(toneAttr === "dark" ? "dark" : "light");
          return;
        }
      }
    };

    const observer = new IntersectionObserver(
      () => {
        determineTone();
      },
      {
        rootMargin: "0px 0px -85% 0px",
        threshold: [0, 0.1, 0.25, 0.5, 0.75, 1.0],
      }
    );

    sections.forEach((s) => observer.observe(s));
    window.addEventListener("scroll", determineTone, { passive: true });
    window.addEventListener("resize", determineTone, { passive: true });
    window.addEventListener("hashchange", determineTone, { passive: true });

    determineTone();

    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", determineTone);
      window.removeEventListener("resize", determineTone);
      window.removeEventListener("hashchange", determineTone);
    };
  }, [isDark]);

  const isNavbarDark = isDark || activeSectionTone === "dark";

  // Breathing green status dot animation (vibrant, natural ~1.8s loop)
  const dotPulseAnimation = shouldReduceMotion
    ? undefined
    : {
        scale: [1, 1.25, 1],
        opacity: [0.9, 1, 0.9],
        boxShadow: [
          "0 0 4px rgba(16, 185, 129, 0.5)",
          "0 0 14px rgba(16, 185, 129, 1)",
          "0 0 4px rgba(16, 185, 129, 0.5)",
        ],
        transition: {
          duration: 1.8,
          repeat: Infinity,
          ease: "easeInOut" as const,
        },
      };

  // Mobile menu
  const [menuOpen, setMenuOpen] = useState(false);

  // Close mobile menu on Escape key press
  useEffect(() => {
    if (!menuOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenuOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [menuOpen]);

  // Close mobile menu if window is resized to desktop width
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 1024) {
        setMenuOpen(false);
      }
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  // Workflow step hover state
  const [hoveredStep, setHoveredStep] = useState<number | null>(null);

  // Navbar link hover state
  const [hoveredNav, setHoveredNav] = useState<string | null>(null);

  // Plan comparison expand state
  const [showMatrix, setShowMatrix] = useState(false);

  // Contact form state
  const [contactDone, setContactDone] = useState(false);
  const [contactSending, setContactSending] = useState(false);
  const [contactError, setContactError] = useState<string | null>(null);
  const [cName, setCName] = useState("");
  const [cEmail, setCEmail] = useState("");
  const [cCompany, setCCompany] = useState("");
  const [cMsg, setCMsg] = useState("");

  const handleContact = async (e: FormEvent) => {
    e.preventDefault();
    if (contactSending) return;
    setContactSending(true);
    setContactError(null);
    try {
      const res = await fetch(
        "https://formsubmit.co/ajax/prantakumerpandit@gmail.com",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({
            name: cName.trim(),
            email: cEmail.trim(),
            company: cCompany.trim() || "Not specified",
            message: cMsg.trim(),
            _subject: "New VoltOps Inquiry",
            _template: "table",
          }),
        }
      );
      const data = await res.json().catch(() => null);
      if (!res.ok || (data && data.success === "false")) {
        throw new Error("Failed to send inquiry.");
      }
      setContactDone(true);
      setCName("");
      setCEmail("");
      setCCompany("");
      setCMsg("");
    } catch {
      setContactError("We couldn't send your inquiry automatically right now.");
    } finally {
      setContactSending(false);
    }
  };

  const handlePlan = (plan: PlanId) => {
    if (plan === "custom") {
      const el = document.getElementById("contact");
      if (el) el.scrollIntoView({ behavior: "smooth" });
    } else {
      sessionStorage.setItem("voltops_pending_plan", plan);
      if (user && user.role === "CUSTOMER") {
        navigate(`/checkout?plan=${plan}`);
      } else {
        navigate(`/register?package=${plan}`);
      }
    }
  };

  // Framer Motion Variants
  const heroContainerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: shouldReduceMotion ? 0 : 0.12,
        delayChildren: shouldReduceMotion ? 0 : 0.1,
      },
    },
  };

  const heroItemVariants = {
    hidden: { opacity: 0, y: shouldReduceMotion ? 0 : 24 },
    visible: {
      opacity: 1,
      y: 0,
      transition: { duration: 0.65, ease: [0.16, 1, 0.3, 1] as const },
    },
  };

  const sectionContainerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: shouldReduceMotion ? 0 : 0.1,
      },
    },
  };

  const cardItemVariants = {
    hidden: { opacity: 0, y: shouldReduceMotion ? 0 : 24, scale: shouldReduceMotion ? 1 : 0.98 },
    visible: {
      opacity: 1,
      y: 0,
      scale: 1,
      transition: { duration: 0.5, ease: [0.16, 1, 0.3, 1] as const },
    },
  };

  const borderColor = "border-[var(--border)]";

  return (
    <div
      className="relative min-h-screen font-sans selection:bg-[#10b981] selection:text-[#06090e] overflow-x-hidden"
      style={{ background: "var(--bg-base)", color: "var(--text-primary)" }}
    >
      {/* ── Top-Edge Scroll Progress Indicator (2px Emerald-to-Cyan Spring) ───── */}
      <motion.div
        className="fixed top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-emerald-500 via-cyan-400 to-emerald-500 origin-left z-[100] shadow-[0_0_8px_rgba(16,185,129,0.5)]"
        style={{ scaleX }}
        aria-hidden="true"
      />

      {/* ── Persistent Fixed Background (New Industrial Field-Service Photograph) ── */}
      <div
        className="fixed inset-0 pointer-events-none -z-20 bg-cover bg-center transition-opacity duration-700"
        style={{
          backgroundImage: "url('/images/hero-technician.jpg')",
          backgroundAttachment: "fixed",
          backgroundPosition: "center 25%",
        }}
        aria-hidden="true"
      >
        <div className="absolute inset-0 bg-[#f7f6f0]/82 dark:bg-[#06090e]/88 backdrop-blur-[2px] dark:backdrop-blur-[5px]" />
      </div>

      {/* ── Continuous Ambient Animated Glow Mesh & Floating Light Particles ── */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden -z-10" aria-hidden="true">
        {/* Animated Emerald Ambient Glow Source 1 */}
        <motion.div
          animate={
            shouldReduceMotion
              ? {}
              : {
                  x: [0, 30, -20, 0],
                  y: [0, -25, 15, 0],
                  opacity: isDark ? [0.22, 0.35, 0.22] : [0.12, 0.22, 0.12],
                }
          }
          transition={{ duration: 18, repeat: Infinity, ease: "easeInOut" }}
          className="absolute -top-24 left-1/4 w-[46rem] h-[34rem] rounded-full blur-[140px]"
          style={{ background: "radial-gradient(circle, rgba(16,185,129,0.35) 0%, transparent 70%)" }}
        />

        {/* Animated Teal Ambient Glow Source 2 */}
        <motion.div
          animate={
            shouldReduceMotion
              ? {}
              : {
                  x: [0, -35, 25, 0],
                  y: [0, 20, -30, 0],
                  opacity: isDark ? [0.18, 0.30, 0.18] : [0.10, 0.18, 0.10],
                }
          }
          transition={{ duration: 22, repeat: Infinity, ease: "easeInOut" }}
          className="absolute top-1/3 right-10 w-[38rem] h-[30rem] rounded-full blur-[130px]"
          style={{ background: "radial-gradient(circle, rgba(56,189,248,0.28) 0%, transparent 70%)" }}
        />

        {/* Animated Cyan Cool Glow Source 3 */}
        <motion.div
          animate={
            shouldReduceMotion
              ? {}
              : {
                  x: [0, 20, -15, 0],
                  y: [0, -15, 20, 0],
                  opacity: isDark ? [0.12, 0.22, 0.12] : [0.08, 0.15, 0.08],
                }
          }
          transition={{ duration: 20, repeat: Infinity, ease: "easeInOut" }}
          className="absolute top-2/3 left-10 w-[32rem] h-[26rem] rounded-full blur-[120px]"
          style={{ background: "radial-gradient(circle, rgba(245,158,11,0.22) 0%, transparent 70%)" }}
        />

        {/* Floating Ambient Light Specks / Particles */}
        {!shouldReduceMotion &&
          AMBIENT_PARTICLES.map((p) => (
            <motion.div
              key={p.id}
              animate={{
                y: [0, -40, 0],
                opacity: [0.15, 0.45, 0.15],
              }}
              transition={{
                duration: p.duration,
                repeat: Infinity,
                delay: p.delay,
                ease: "easeInOut",
              }}
              className="absolute rounded-full bg-emerald-400 dark:bg-emerald-300 blur-[0.5px]"
              style={{
                top: p.top,
                left: p.left,
                width: p.size,
                height: p.size,
              }}
            />
          ))}
      </div>

      {/* ── Floating Navigation (Accessible, Responsive, Persistent Across All Sections, Tone-Adaptive) ─────────── */}
      <motion.div
        initial={shouldReduceMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: -16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        className="fixed top-0 left-0 right-0 z-50 pointer-events-none px-3.5 sm:px-6 pt-3 sm:pt-4 transition-all duration-300"
      >
        <div className={`mx-auto transition-all duration-500 ease-out ${scrolled ? "max-w-xl md:max-w-2xl lg:max-w-5xl" : "max-w-xl md:max-w-3xl lg:max-w-6xl"}`}>
          <nav
            className={`pointer-events-auto rounded-full transition-all duration-300 ease-in-out ${
              scrolled ? "px-3.5 sm:px-4 py-1.5 sm:py-2" : "px-4 sm:px-5 py-2.5 sm:py-3"
            } ${
              isNavbarDark
                ? scrolled
                  ? "backdrop-blur-xl shadow-2xl bg-zinc-950/85 border border-white/15"
                  : "backdrop-blur-xl shadow-xl bg-zinc-950/60 border border-white/15"
                : scrolled
                ? "backdrop-blur-xl shadow-md bg-white/90 border border-slate-200/80 text-slate-900"
                : "backdrop-blur-xl shadow-sm bg-white/85 border border-slate-200/80 text-slate-900"
            }`}
            aria-label="Main Navigation"
          >
            <div className="flex items-center justify-between">
              {/* Logo Mark & Staggered Wordmark */}
              <a href="#" className="flex items-center gap-2.5 group shrink-0 focus-visible:outline-none">
                <motion.div
                  whileHover={{ scale: 1.1, rotate: 6 }}
                  whileTap={{ scale: 0.94 }}
                  transition={{ type: "spring", stiffness: 400, damping: 17 }}
                >
                  <LogoMark size={32} />
                </motion.div>
                <div className="flex items-center gap-1.5">
                  {shouldReduceMotion ? (
                    <span
                      className={`font-heading font-extrabold text-[17px] tracking-tight transition-colors ${
                        isNavbarDark
                          ? "text-white group-hover:text-emerald-400"
                          : "text-slate-900 group-hover:text-emerald-600"
                      }`}
                    >
                      VoltOps
                    </span>
                  ) : (
                    <motion.div
                      variants={wordmarkContainerVariants}
                      initial="hidden"
                      animate="visible"
                      className={`flex font-heading font-extrabold text-[17px] tracking-tight transition-colors ${
                        isNavbarDark
                          ? "text-white group-hover:text-emerald-400"
                          : "text-slate-900 group-hover:text-emerald-600"
                      }`}
                    >
                      {WORDMARK_LETTERS.map((char, index) => (
                        <motion.span
                          key={index}
                          variants={wordmarkLetterVariants}
                          className="inline-block"
                        >
                          {char}
                        </motion.span>
                      ))}
                    </motion.div>
                  )}
                </div>
              </a>

              {/* Desktop Center Nav Pills (Context-Aware Sliding Hover Pill) */}
              <div
                onMouseLeave={() => setHoveredNav(null)}
                className={`hidden lg:flex items-center gap-0.5 xl:gap-1 text-xs font-semibold px-2 xl:px-2.5 py-1 rounded-full border backdrop-blur-sm transition-all duration-300 ${
                  isNavbarDark
                    ? "border-white/10 bg-white/5"
                    : "border-slate-900/10 bg-slate-900/[0.04]"
                }`}
              >
                {[
                  ["#services", "Services"],
                  ["#how", "How It Works"],
                  ["#packages", "Plans"],
                  ["#hubs", "Coverage Hubs"],
                  ["#about", "About"],
                  ["#contact", "Contact"],
                ].map(([href, label]) => {
                  const isHovered = hoveredNav === href;
                  return (
                    <a
                      key={href}
                      href={href}
                      onMouseEnter={() => setHoveredNav(href)}
                      className={`relative px-2.5 xl:px-3 py-1 rounded-full transition-colors font-semibold z-10 ${
                        isNavbarDark
                          ? isHovered
                            ? "text-white"
                            : "text-slate-200"
                          : isHovered
                          ? "text-slate-950 font-bold"
                          : "text-slate-700"
                      }`}
                    >
                      {isHovered && (
                        <motion.span
                          layoutId="navbar-hover-pill"
                          transition={{ type: "spring", stiffness: 380, damping: 28 }}
                          className={`absolute inset-0 rounded-full -z-10 ${
                            isNavbarDark ? "bg-white/15" : "bg-slate-900/10"
                          }`}
                        />
                      )}
                      {label}
                    </a>
                  );
                })}
              </div>

              {/* Desktop Right Actions */}
              <div className="hidden lg:flex items-center gap-2 xl:gap-2.5">
                <ThemeToggle
                  className={
                    isNavbarDark
                      ? "!border-white/15 !bg-white/5 !text-slate-200 hover:!text-white hover:!bg-white/10"
                      : "!border-slate-300/80 !bg-slate-900/[0.04] !text-slate-700 hover:!text-slate-950 hover:!bg-slate-900/10"
                  }
                />
                <Link
                  to="/login"
                  className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all ${
                    isNavbarDark
                      ? "border border-white/20 hover:border-emerald-400/60 bg-white/[0.04] hover:bg-white/[0.08] text-slate-200 hover:text-white"
                      : "border border-slate-300 hover:border-emerald-500/60 bg-slate-900/[0.03] hover:bg-slate-900/[0.06] text-slate-700 hover:text-slate-950"
                  }`}
                >
                  Sign in
                </Link>
                <motion.a
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.97 }}
                  href="#packages"
                  className="relative overflow-hidden inline-flex items-center gap-1.5 px-3.5 xl:px-4 py-1.5 rounded-full text-xs font-bold bg-[#10b981] text-[#06090e] shadow-[0_0_16px_rgba(16,185,129,0.35)] hover:bg-[#34d399] transition-all group"
                >
                  <span
                    className="absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 ease-in-out bg-gradient-to-r from-transparent via-white/40 to-transparent pointer-events-none"
                    aria-hidden="true"
                  />
                  <span className="relative z-10">Choose Plan</span>
                  <ArrowRightIcon size={12} className="relative z-10 group-hover:translate-x-0.5 transition-transform" />
                </motion.a>
              </div>

              {/* Mobile / Tablet Actions */}
              <div className="lg:hidden flex items-center gap-2">
                <a
                  href="#packages"
                  className="hidden sm:inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-[#10b981] text-[#06090e] hover:bg-[#34d399] transition-all shadow-sm"
                >
                  Plans
                </a>
                <ThemeToggle
                  className={
                    isNavbarDark
                      ? "!border-white/15 !bg-white/5 !text-slate-200 hover:!text-white hover:!bg-white/10"
                      : "!border-slate-300/80 !bg-slate-900/[0.04] !text-slate-700 hover:!text-slate-950 hover:!bg-slate-900/10"
                  }
                />
                <button
                  type="button"
                  onClick={() => setMenuOpen(!menuOpen)}
                  className={`p-2 rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                    isNavbarDark
                      ? "border-white/15 bg-white/5 text-slate-200 hover:text-white hover:bg-white/10"
                      : "border-slate-300/80 bg-slate-900/[0.04] text-slate-700 hover:text-slate-950 hover:bg-slate-900/10"
                  }`}
                  aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
                  aria-expanded={menuOpen}
                  aria-controls="mobile-nav-panel"
                >
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    {menuOpen ? (
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    ) : (
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                    )}
                  </svg>
                </button>
              </div>
            </div>
          </nav>

          {/* Clean Rectangular / Softly Rounded Mobile Dropdown Panel */}
          {menuOpen && (
            <div
              id="mobile-nav-panel"
              className={`pointer-events-auto lg:hidden mt-2 p-3.5 rounded-2xl border backdrop-blur-2xl shadow-2xl space-y-1.5 transition-all animate-in fade-in slide-in-from-top-2 duration-150 max-h-[calc(100vh-5rem)] overflow-y-auto ${
                isNavbarDark
                  ? "border-white/15 bg-slate-950/95 text-slate-200"
                  : "border-slate-200 bg-white/95 text-slate-800"
              }`}
              role="dialog"
              aria-label="Mobile Navigation Menu"
            >
              <div className="space-y-1">
                {[
                  ["#services", "Services"],
                  ["#how", "How It Works"],
                  ["#packages", "Plans"],
                  ["#hubs", "Coverage Hubs"],
                  ["#about", "About"],
                  ["#contact", "Contact"],
                ].map(([href, label]) => (
                  <a
                    key={href}
                    href={href}
                    onClick={() => setMenuOpen(false)}
                    className={`block px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-colors ${
                      isNavbarDark
                        ? "text-slate-300 hover:text-white hover:bg-white/10"
                        : "text-slate-700 hover:text-slate-950 hover:bg-slate-100"
                    }`}
                  >
                    {label}
                  </a>
                ))}
              </div>
              <div className="pt-2.5 border-t border-[var(--border)] flex gap-2">
                <Link
                  to="/login"
                  onClick={() => setMenuOpen(false)}
                  className={`w-1/2 text-center py-2.5 min-h-[44px] flex items-center justify-center rounded-xl text-xs font-bold transition-all ${
                    isNavbarDark
                      ? "border border-white/20 bg-white/10 text-white hover:bg-white/20 hover:border-white/30 shadow-sm"
                      : "border border-slate-300 bg-slate-100 text-slate-900 hover:bg-slate-200 hover:border-slate-400 shadow-sm"
                  }`}
                >
                  Sign in
                </Link>
                <a
                  href="#packages"
                  onClick={() => setMenuOpen(false)}
                  className="w-1/2 text-center py-2.5 min-h-[44px] flex items-center justify-center rounded-xl text-xs font-bold bg-[#10b981] text-[#06090e] hover:bg-[#34d399] transition-all shadow-sm"
                >
                  Choose a Plan
                </a>
              </div>
            </div>
          )}
        </div>
      </motion.div>

      {/* ══════════════════════════════════════════════════════════════════ */}
      {/* ── HERO SECTION: INDUSTRIAL MAINTENANCE PHOTOGRAPHY & ENTRANCE ─── */}
      {/* ══════════════════════════════════════════════════════════════════ */}
      <header
        data-section-tone={isDark ? "dark" : "light"}
        className="relative overflow-hidden bg-gradient-to-b from-white via-[#f4f7fb] to-[#e8edf3] dark:bg-zinc-950 dark:bg-none text-slate-900 dark:text-white border-b border-slate-300/80 dark:border-white/10 dark:pt-28 dark:sm:pt-32 dark:lg:pt-36 dark:pb-24 dark:lg:pb-28 dark:text-center transition-colors"
      >
        {/* Light Mode Architectural Backdrop: Engineering Grid & Ambient Soft Radial Glows */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden z-0 block dark:hidden">
          {/* Subtle engineering grid overlay */}
          <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(15,23,42,0.05)_1px,transparent_1px),linear-gradient(to_bottom,rgba(15,23,42,0.05)_1px,transparent_1px)] bg-[size:48px_48px] [mask-image:radial-gradient(ellipse_70%_60%_at_50%_40%,#000_60%,transparent_100%)]" />

          {/* Soft ambient radial emerald glow behind headline */}
          <div className="absolute -top-12 left-1/2 -translate-x-[65%] w-[38rem] h-[24rem] bg-emerald-400/15 rounded-full blur-[100px] pointer-events-none" />

          {/* Soft ambient radial cyan glow behind headline */}
          <div className="absolute top-10 left-1/2 -translate-x-[35%] w-[36rem] h-[22rem] bg-cyan-400/15 rounded-full blur-[100px] pointer-events-none" />
        </div>

        {/* Hero Background Layer: Dark Mode ONLY Looping Cinematic Video with Dark CSS Overlay */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden z-0 hidden dark:block">
          {/* Highly compressed looping 16:9 video with enhanced brightness */}
          <video
            autoPlay
            loop
            muted
            playsInline
            poster="/images/hero-video-poster.jpg"
            className="absolute inset-0 w-full h-full object-cover filter brightness-[1.28] contrast-[1.05] saturate-[1.06]"
            style={{ objectPosition: "50% 25%" }}
          >
            <source src="/videos/hero-background.mp4" type="video/mp4" />
            <img
              src="/images/hero-video-poster.jpg"
              alt="Commercial Field Service Operations"
              className="w-full h-full object-cover filter brightness-[1.28] contrast-[1.05]"
              style={{ objectPosition: "50% 25%" }}
            />
          </video>

          {/* Refined cinematic dark gradient & radial vignette scrim: lets the video breathe while ensuring effortless contrast */}
          <div className="absolute inset-0 bg-gradient-to-b from-zinc-950/80 via-zinc-950/50 to-zinc-950" />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_0%,rgba(9,9,11,0.6)_65%,rgba(9,9,11,0.98)_100%)]" />
        </div>

        {/* ── LIGHT MODE: 2-COLUMN SPLIT SAAS HERO ── */}
        <motion.div
          variants={heroContainerVariants}
          initial="hidden"
          animate="visible"
          className="relative z-10 max-w-7xl mx-auto px-5 sm:px-6 lg:px-8 pt-28 sm:pt-32 lg:pt-36 pb-16 lg:pb-20 block dark:hidden"
        >
          <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-center text-left">
            {/* Left Column (lg:col-span-6, left-aligned) */}
            <div className="lg:col-span-6 space-y-6">
              {/* Editorial Headline */}
              <motion.h1
                variants={heroItemVariants}
                className="font-heading font-extrabold text-4xl sm:text-5xl lg:text-[54px] xl:text-[58px] tracking-tight leading-[1.08] text-slate-950"
              >
                One partner for every{" "}
                <span className="bg-gradient-to-r from-emerald-600 to-cyan-600 bg-clip-text text-transparent">
                  commercial facility repair.
                </span>
              </motion.h1>

              {/* Supporting Text */}
              <motion.p
                variants={heroItemVariants}
                className="text-base sm:text-lg font-heading font-normal text-slate-600 max-w-xl leading-relaxed tracking-tight"
              >
                Commercial maintenance across seven essential trades.
              </motion.p>

              {/* CTA Buttons */}
              <motion.div
                variants={heroItemVariants}
                className="flex flex-wrap items-center gap-4 pt-2"
              >
                <motion.a
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  href="#packages"
                  className="relative overflow-hidden inline-flex items-center gap-2 px-7 py-3.5 rounded-full font-bold text-sm bg-emerald-500 text-zinc-950 shadow-[0_0_24px_rgba(16,185,129,0.35)] hover:bg-emerald-400 hover:shadow-[0_0_32px_rgba(16,185,129,0.5)] transition-all group focus:outline-none focus:ring-2 focus:ring-emerald-400 focus:ring-offset-2"
                >
                  <span
                    className="absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 ease-in-out bg-gradient-to-r from-transparent via-white/40 to-transparent pointer-events-none"
                    aria-hidden="true"
                  />
                  <span className="relative z-10">Explore Coverage Plans</span>
                  <ArrowRightIcon size={15} className="relative z-10 group-hover:translate-x-1 transition-transform" />
                </motion.a>
                <motion.a
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  href="#how"
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full font-semibold text-sm bg-white hover:bg-slate-50 text-slate-900 border border-slate-300 shadow-sm backdrop-blur-md transition-all focus:outline-none focus:ring-2 focus:ring-slate-400 focus:ring-offset-2"
                >
                  <CompassIcon size={15} className="text-emerald-600" />
                  <span>See How It Works</span>
                </motion.a>
              </motion.div>
            </div>

            {/* Right Column (lg:col-span-6) — Animated VoltOps Live Dispatch Preview */}
            <motion.div
              variants={heroItemVariants}
              className="lg:col-span-6 flex justify-center lg:justify-end pt-4 lg:pt-0"
            >
              <LightHeroVisual shouldReduceMotion={shouldReduceMotion ?? false} />
            </motion.div>
          </div>
        </motion.div>

        {/* ── DARK MODE: FULL-BLEED CENTERED CINEMATIC HERO ── */}
        <motion.div
          variants={heroContainerVariants}
          initial="hidden"
          animate="visible"
          className="relative z-10 max-w-6xl mx-auto px-5 hidden dark:block"
        >
          {/* Editorial Headline */}
          <motion.h1
            variants={heroItemVariants}
            className="font-heading font-extrabold text-4xl sm:text-6xl lg:text-[64px] tracking-tight leading-[1.08] text-white max-w-4xl mx-auto drop-shadow-md"
          >
            One partner for every commercial facility repair.
          </motion.h1>

          {/* Supporting Text */}
          <motion.p
            variants={heroItemVariants}
            className="text-base sm:text-lg lg:text-xl font-heading font-normal text-slate-200 max-w-2xl mx-auto leading-relaxed mt-4 tracking-tight drop-shadow-sm"
          >
            Commercial maintenance across seven essential trades.
          </motion.p>

          {/* CTA Buttons */}
          <motion.div
            variants={heroItemVariants}
            className="flex flex-wrap items-center justify-center gap-4 pt-6"
          >
            <motion.a
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              href="#packages"
              className="relative overflow-hidden inline-flex items-center gap-2 px-7 py-3.5 rounded-full font-bold text-sm bg-emerald-500 text-zinc-950 shadow-[0_0_24px_rgba(16,185,129,0.35)] hover:bg-emerald-400 hover:shadow-[0_0_32px_rgba(16,185,129,0.5)] transition-all group focus:outline-none focus:ring-2 focus:ring-emerald-400 focus:ring-offset-2 focus:ring-offset-zinc-950"
            >
              <span
                className="absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 ease-in-out bg-gradient-to-r from-transparent via-white/40 to-transparent pointer-events-none"
                aria-hidden="true"
              />
              <span className="relative z-10">Explore Coverage Plans</span>
              <ArrowRightIcon size={15} className="relative z-10 group-hover:translate-x-1 transition-transform" />
            </motion.a>
            <motion.a
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              href="#how"
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full font-semibold text-sm border border-white/20 text-white bg-white/10 hover:bg-white/20 backdrop-blur-md transition-all focus:outline-none focus:ring-2 focus:ring-white/40 focus:ring-offset-2 focus:ring-offset-zinc-950"
            >
              <CompassIcon size={15} className="text-emerald-400" />
              <span>See How It Works</span>
            </motion.a>
          </motion.div>

          {/* Minimal Single-Row Glassmorphic Hybrid Billing & SLA Strip */}
          <motion.div
            variants={heroItemVariants}
            className="mt-12 inline-flex flex-wrap items-center justify-center gap-3 sm:gap-5 px-6 py-2.5 rounded-full border border-white/15 bg-zinc-950/85 backdrop-blur-xl shadow-2xl"
          >
            <div className="flex items-center gap-2">
              <CalendarIcon size={13} className="text-teal-400 shrink-0" />
              <span className="text-xs font-semibold text-slate-200">
                Pay-As-You-Go: <strong className="text-teal-300 font-bold">৳0/mo</strong>
              </span>
            </div>
            <span className="hidden sm:inline text-white/20">·</span>
            <div className="flex items-center gap-2">
              <ClockIcon size={13} className="text-cyan-400 shrink-0" />
              <span className="text-xs font-semibold text-slate-200">
                Office Care: <strong className="text-cyan-400 font-bold">Monthly AMC</strong>
              </span>
            </div>
            <span className="hidden sm:inline text-white/20">·</span>
            <div className="flex items-center gap-2">
              <ZapIcon size={13} className="text-emerald-400 shrink-0" />
              <span className="text-xs font-semibold text-slate-200">
                Priority SLA: <strong className="text-emerald-400 font-bold">30–40m Arrival</strong>
              </span>
            </div>
            <span className="hidden sm:inline text-white/20">·</span>
            <div className="flex items-center gap-2">
              <ShieldCheckIcon size={14} className="text-emerald-400" />
              <span className="text-xs font-semibold text-emerald-300">
                Fair Flat-Rate Billing
              </span>
            </div>
          </motion.div>

          {/* Subtle Animated Scroll-Down Cue */}
          <motion.div
            variants={heroItemVariants}
            className="mt-8 flex justify-center"
          >
            <motion.a
              href="#services"
              aria-label="Scroll to services"
              animate={
                shouldReduceMotion
                  ? undefined
                  : {
                      y: [0, 6, 0],
                      opacity: [0.55, 0.95, 0.55],
                    }
              }
              transition={{
                duration: 2.2,
                repeat: Infinity,
                ease: "easeInOut",
              }}
              className="group inline-flex flex-col items-center gap-1.5 text-zinc-400 hover:text-emerald-400 transition-colors focus:outline-none"
            >
              <span className="text-[10px] uppercase font-bold tracking-widest opacity-80 group-hover:opacity-100">
                Explore Platform
              </span>
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="w-4 h-4 text-emerald-400/80 group-hover:text-emerald-400 transition-colors"
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </motion.a>
          </motion.div>
        </motion.div>
      </header>

      {/* ══════════════════════════════════════════════════════════════════ */}
      {/* ── Section: The 7 Canonical Service Trades (BALANCED & CENTERED) ─ */}
      {/* ══════════════════════════════════════════════════════════════════ */}
      <section id="services" data-section-tone="auto" className="relative py-20 max-w-6xl mx-auto px-5">
        {/* Subtle radial emerald aura in Dark Mode */}
        <div
          className="pointer-events-none absolute top-6 left-1/2 -translate-x-1/2 w-full max-w-3xl h-64 bg-[radial-gradient(ellipse_at_top,rgba(16,185,129,0.12),transparent_70%)] dark:block hidden"
          aria-hidden="true"
        />
        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: "-40px" }}
          variants={sectionContainerVariants}
          className="text-center max-w-2xl mx-auto space-y-2.5 mb-14"
        >
          <span className="text-xs font-bold uppercase tracking-wider text-[#10b981] dark:text-[#34d399]">
            7 Supported Trades
          </span>
          <h2 className="text-3xl sm:text-4xl font-space font-extrabold tracking-tight text-slate-900 dark:text-white">
            What we maintain for your{" "}
            <span className="font-serif-italic font-normal text-emerald-600 dark:text-emerald-400">
              facility
            </span>
          </h2>
          <p className="text-sm text-slate-700 dark:text-slate-300 font-medium max-w-xl mx-auto">
            Commercial facility maintenance across 7 technical trades with guaranteed physical arrival SLAs.
          </p>
        </motion.div>

        {/* 7 Core Service Cards: Row 1 has 4 cards, Row 2 has 3 cards centered */}
        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: "-40px" }}
          variants={sectionContainerVariants}
          className="flex flex-wrap justify-center gap-6 items-stretch"
        >
          {CORE_SERVICES.map((trade, index) => {
            const TradeIcon = trade.icon;
            return (
              <SpotlightCard
                key={trade.id}
                delay={index * 0.06}
                spotlightColor="rgba(16, 185, 129, 0.16)"
                className="w-full sm:w-[calc(50%-12px)] lg:w-[calc(25%-18px)] rounded-2xl border border-slate-300 dark:border-white/10 bg-white dark:bg-zinc-900 shadow-md dark:shadow-none hover:border-emerald-500/50 hover:shadow-lg dark:hover:border-emerald-500/40 p-6 flex flex-col justify-between text-center group transition-colors duration-200"
              >
                <div className="flex flex-col items-center text-center w-full space-y-3">
                  {/* Trade Icon */}
                  <div
                    className="w-12 h-12 rounded-2xl flex items-center justify-center mx-auto shadow-sm p-2.5 transition-transform duration-200 group-hover:scale-110"
                    style={{
                      backgroundColor: `${trade.accentColor}18`,
                      color: trade.accentColor,
                      border: `1px solid ${trade.accentColor}35`,
                    }}
                  >
                    <TradeIcon size={22} />
                  </div>

                  {/* SLA Badge */}
                  <span
                    className="inline-flex items-center gap-1 text-[10px] font-bold font-mono px-3 py-0.5 rounded-full uppercase tracking-wider border shadow-xs mx-auto"
                    style={{
                      borderColor: `${trade.accentColor}40`,
                      color: trade.accentColor,
                      backgroundColor: `${trade.accentColor}12`,
                    }}
                  >
                    {trade.slaBadge}
                  </span>

                  {/* Title */}
                  <h3 className="text-base sm:text-lg font-bold font-service-title text-[var(--text-primary)]">
                    {trade.title}
                  </h3>

                  {/* Concise 1-Sentence Description */}
                  <p className="text-xs text-slate-600 dark:text-slate-300 text-center leading-relaxed font-normal min-h-[36px]">
                    {trade.shortDesc}
                  </p>

                  {/* 3 Compact Capability Pills */}
                  <div className="flex flex-wrap items-center justify-center gap-1.5 pt-2 w-full">
                    {trade.capabilities.map((cap) => (
                      <span
                        key={cap}
                        className="text-[11px] font-medium px-2.5 py-0.5 rounded-md bg-slate-100 dark:bg-zinc-800/80 text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-white/10 group-hover:border-emerald-500/30 transition-colors"
                      >
                        {cap}
                      </span>
                    ))}
                  </div>
                </div>
              </SpotlightCard>
            );
          })}
        </motion.div>

        {/* Single unified link below the 7 trades grid */}
        <div className="mt-10 text-center">
          <a
            href="#packages"
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full text-xs sm:text-sm font-bold border border-slate-300 dark:border-white/10 bg-white dark:bg-zinc-900 text-slate-900 dark:text-white hover:border-emerald-500 hover:text-emerald-600 dark:hover:text-emerald-400 shadow-sm transition-all"
          >
            <span>Explore All Coverage Plans</span>
            <ArrowRightIcon size={14} className="text-emerald-500" />
          </a>
        </div>
      </section>

      {/* ── Section: How It Works (CONCISE 5-STEP PROCESS) ─────────────── */}
      <section id="how" data-section-tone="auto" className="py-20 border-t border-slate-300 dark:border-white/10 bg-[#e8edf3]/50 dark:bg-zinc-950/60">
        <div className="max-w-6xl mx-auto px-5">
          <motion.div
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, margin: "-40px" }}
            variants={sectionContainerVariants}
            className="text-center max-w-xl mx-auto space-y-2.5 mb-14"
          >
            <span className="text-xs font-bold uppercase tracking-wider text-[#10b981] dark:text-[#34d399]">
              Coordination Workflow
            </span>
            <h2 className="text-3xl sm:text-4xl font-space font-extrabold tracking-tight text-slate-900 dark:text-white">
              How VoltOps resolves{" "}
              <span className="font-serif-italic font-normal text-emerald-600 dark:text-emerald-400">
                breakdowns
              </span>
            </h2>
            <p className="text-sm text-slate-700 dark:text-slate-300 font-medium">
              A straightforward path from problem report to verified on-site sign-off.
            </p>
          </motion.div>

          <div className="relative">
            {/* Desktop connecting track line behind step icons */}
            <div className="hidden md:block absolute top-[44px] left-[10%] right-[10%] h-[2px] bg-gradient-to-r from-emerald-500/10 via-emerald-500/40 to-emerald-500/10 pointer-events-none z-0" />
            <motion.div
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, margin: "-40px" }}
              variants={sectionContainerVariants}
              className="relative z-10 grid grid-cols-1 md:grid-cols-5 gap-4"
            >
              {WORKFLOW_STEPS.map(({ step, icon: StepIcon, title, desc }, index) => {
                const isHov = hoveredStep === step;
                return (
                  <SpotlightCard
                    key={step}
                    delay={index * 0.08}
                    spotlightColor="rgba(16, 185, 129, 0.14)"
                    tabIndex={0}
                    onMouseEnter={() => setHoveredStep(step)}
                    onMouseLeave={() => setHoveredStep(null)}
                    onFocus={() => setHoveredStep(step)}
                    onBlur={() => setHoveredStep(null)}
                    className={`p-5 rounded-2xl border transition-all duration-200 cursor-default shadow-md dark:shadow-none ${
                      isHov
                        ? "border-emerald-500 bg-white dark:bg-zinc-900 shadow-lg shadow-emerald-500/10"
                        : "border-slate-300 dark:border-white/10 bg-white dark:bg-zinc-900 hover:border-emerald-500/40"
                    }`}
                  >
                    <div
                      className={`w-11 h-11 rounded-xl flex items-center justify-center mb-3.5 transition-all shadow-sm ${
                        isHov
                          ? "bg-emerald-500 text-zinc-950 shadow-md shadow-emerald-500/20"
                          : "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                      }`}
                    >
                      <StepIcon size={19} />
                    </div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 mb-1 font-semibold">
                      Step 0{step}
                    </div>
                    <h3 className="font-bold font-heading text-sm text-slate-900 dark:text-white mb-1.5">{title}</h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed font-normal">{desc}</p>
                  </SpotlightCard>
                );
              })}
            </motion.div>
          </div>
        </div>
      </section>

      {/* ── Section: Hybrid Pricing & Coverage Plans ──────────────────── */}
      <section id="packages" data-section-tone="auto" className="py-20 max-w-7xl mx-auto px-5">
        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: "-40px" }}
          variants={sectionContainerVariants}
          className="text-center max-w-2xl mx-auto space-y-2.5 mb-8"
        >
          <span className="text-xs font-bold uppercase tracking-wider text-[#10b981] dark:text-[#34d399]">
            Hybrid Pricing &amp; Fair Billing
          </span>
          <h2 className="text-3xl sm:text-4xl font-space font-bold tracking-tight text-[var(--text-primary)]">
            Choose your facility{" "}
            <span className="font-serif-italic font-normal">
              coverage model
            </span>
          </h2>
          <p className="text-sm text-slate-700 dark:text-slate-300">
            Start with ৳0/mo Pay-As-You-Go, save with Office Care Monthly AMC, or lock in 24/7 Priority SLA — all 7 trades included.
          </p>
        </motion.div>

        {/* Hybrid Billing & SLA Clarification Banner */}
        <div
          className="max-w-3xl mx-auto mb-10 p-3.5 rounded-xl border border-slate-300 border-l-4 border-l-emerald-500 dark:border-white/10 dark:border-l-emerald-500 bg-white dark:bg-zinc-900 shadow-md dark:shadow-none text-xs sm:text-sm flex items-center gap-3"
        >
          <ClockIcon size={18} className="shrink-0 text-[#10b981]" />
          <div className="text-slate-800 dark:text-slate-200">
            <strong className="text-slate-900 dark:text-white">Fair Billing &amp; Physical Arrival SLA:</strong>{" "}
            Transparent flat-rate tasks across every tier, with a guaranteed 30–40 min physical technician arrival SLA on Plan C.
          </div>
        </div>

        {/* 4 Hybrid Plan Cards — Equal Height Grid with Baseline-Aligned CTAs */}
        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: "-40px" }}
          variants={sectionContainerVariants}
          className="pt-3 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6 items-stretch"
        >
          {/* PLAN_A: Pay-As-You-Go */}
          <SpotlightCard
            delay={0}
            spotlightColor="rgba(20, 184, 166, 0.14)"
            className="flex flex-col h-full transition-shadow duration-300 rounded-2xl"
          >
            <div className="h-full p-6 rounded-2xl border border-slate-300 dark:border-white/10 bg-white dark:bg-zinc-900 shadow-md dark:shadow-none flex flex-col justify-between hover:border-teal-500/50 transition-all">
              <div className="flex-1 flex flex-col">
                <div className="min-h-[52px] space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-teal-50 text-teal-800 border border-teal-200 dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-500/30 whitespace-nowrap">
                      {COVERAGE_PLANS["8hr"].topBadge}
                    </span>
                    <span className="text-[11px] px-2 py-0.5 rounded-full font-semibold border border-slate-300 dark:border-white/10 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {COVERAGE_PLANS["8hr"].code}
                    </span>
                  </div>
                  <h3 className="text-lg font-bold font-card-title text-slate-900 dark:text-white leading-snug">
                    {COVERAGE_PLANS["8hr"].name}
                  </h3>
                </div>

                <div className="my-3.5 py-3.5 border-y border-[var(--border)] min-h-[78px] flex flex-col justify-center">
                  <div className="flex items-baseline gap-1">
                    <span className="text-2xl font-extrabold font-mono tabular-nums text-slate-900 dark:text-white">
                      {COVERAGE_PLANS["8hr"].formattedPrice}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {COVERAGE_PLANS["8hr"].billingUnit}
                    </span>
                  </div>
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
                    {COVERAGE_PLANS["8hr"].vatNote}
                  </span>
                </div>

                <div className="inline-flex items-center w-fit px-3 py-1 rounded-xl border border-teal-200 dark:border-teal-500/30 bg-teal-50/70 dark:bg-teal-500/10">
                  <span className="text-xs font-bold text-teal-800 dark:text-teal-300">
                    {COVERAGE_PLANS["8hr"].inspectionFeeLabel}
                  </span>
                </div>

                <ul className="mt-4 space-y-2 text-xs text-slate-800 dark:text-slate-200 flex-1">
                  {COVERAGE_PLANS["8hr"].cardBullets.map((b) => (
                    <li key={b} className="flex items-start gap-2 font-medium leading-snug">
                      <CheckIcon className="text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                type="button"
                onClick={() => handlePlan("8hr")}
                className="mt-6 w-full py-2.5 px-4 rounded-full font-semibold text-xs border border-slate-300 dark:border-white/15 text-slate-800 dark:text-slate-200 hover:border-teal-500 hover:bg-teal-500/10 hover:text-teal-700 dark:hover:text-teal-300 transition-all flex items-center justify-center gap-1.5 whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-teal-500/40"
              >
                <span>{COVERAGE_PLANS["8hr"].ctaLabel}</span>
                <ArrowRightIcon size={12} />
              </motion.button>
            </div>
          </SpotlightCard>

          {/* PLAN_B: Office Care (Monthly AMC) */}
          <SpotlightCard
            delay={0.08}
            spotlightColor="rgba(6, 182, 212, 0.14)"
            className="flex flex-col h-full transition-shadow duration-300 rounded-2xl"
          >
            <div className="h-full p-6 rounded-2xl border border-slate-300 dark:border-white/10 bg-white dark:bg-zinc-900 shadow-md dark:shadow-none flex flex-col justify-between hover:border-emerald-500/40 transition-all">
              <div className="flex-1 flex flex-col">
                <div className="min-h-[52px] space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                      {COVERAGE_PLANS["247-standard"].subtitle}
                    </span>
                    <span className="text-[11px] px-2 py-0.5 rounded-full font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300 whitespace-nowrap">
                      {COVERAGE_PLANS["247-standard"].code}
                    </span>
                  </div>
                  <h3 className="text-lg font-bold font-card-title text-slate-900 dark:text-white leading-snug">
                    {COVERAGE_PLANS["247-standard"].name}
                  </h3>
                </div>

                <div className="my-3.5 py-3.5 border-y border-[var(--border)] min-h-[78px] flex flex-col justify-center">
                  <div className="flex items-baseline gap-1">
                    <span className="text-2xl font-extrabold font-mono tabular-nums text-slate-900 dark:text-white">
                      {COVERAGE_PLANS["247-standard"].formattedPrice}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {COVERAGE_PLANS["247-standard"].billingUnit}
                    </span>
                  </div>
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
                    ({COVERAGE_PLANS["247-standard"].vatNote})
                  </span>
                </div>

                <div className="inline-flex items-center w-fit px-3 py-1 rounded-xl border border-[var(--border)] bg-[var(--bg-surface-2)]">
                  <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                    {COVERAGE_PLANS["247-standard"].flatRateDiscountLabel}
                  </span>
                </div>

                <ul className="mt-4 space-y-2 text-xs text-slate-800 dark:text-slate-200 flex-1">
                  {COVERAGE_PLANS["247-standard"].cardBullets.map((b) => (
                    <li key={b} className="flex items-start gap-2 font-medium leading-snug">
                      <CheckIcon className="text-emerald-500 shrink-0 mt-0.5" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                type="button"
                onClick={() => handlePlan("247-standard")}
                className="mt-6 w-full py-2.5 px-4 rounded-full font-semibold text-xs border border-slate-300 dark:border-white/15 text-slate-800 dark:text-slate-200 hover:border-emerald-500 hover:bg-emerald-500/10 hover:text-emerald-600 dark:hover:text-emerald-400 transition-all flex items-center justify-center gap-1.5 whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
              >
                <span>{COVERAGE_PLANS["247-standard"].ctaLabel}</span>
                <ArrowRightIcon size={12} />
              </motion.button>
            </div>
          </SpotlightCard>

          {/* PLAN_C: 24/7 Priority SLA (Exclusive Highlighted Card) */}
          <SpotlightCard
            delay={0.16}
            spotlightColor="rgba(16, 185, 129, 0.3)"
            className="flex flex-col h-full transition-shadow duration-300 rounded-2xl relative shadow-md shadow-emerald-500/10 dark:shadow-[0_0_40px_-10px_rgba(16,185,129,0.35)]"
          >
            <div className="h-full p-6 rounded-2xl border-2 border-emerald-500 bg-white dark:bg-zinc-900 flex flex-col justify-between relative">
              <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 px-3.5 py-0.5 rounded-full bg-emerald-500 text-zinc-950 text-[10px] font-extrabold uppercase tracking-wider shadow-md flex items-center gap-1 z-20 whitespace-nowrap">
                <ZapIcon size={11} />
                <span>{COVERAGE_PLANS["247-priority"].topBadge}</span>
              </div>

              <div className="flex-1 flex flex-col">
                <div className="min-h-[52px] space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                      Emergency Priority
                    </span>
                    <span className="text-[11px] px-2 py-0.5 rounded-full font-bold bg-[#10b981]/20 text-emerald-700 dark:text-[#34d399] border border-[#10b981]/40 whitespace-nowrap">
                      {COVERAGE_PLANS["247-priority"].code}
                    </span>
                  </div>
                  <h3 className="text-lg font-bold font-card-title text-slate-900 dark:text-white leading-snug">
                    {COVERAGE_PLANS["247-priority"].name}
                  </h3>
                </div>

                <div className="my-3.5 py-3.5 border-y border-[var(--border)] min-h-[78px] flex flex-col justify-center">
                  <div className="flex items-baseline gap-1">
                    <span className="text-2xl font-extrabold font-mono tabular-nums text-slate-900 dark:text-white">
                      {COVERAGE_PLANS["247-priority"].formattedPrice}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {COVERAGE_PLANS["247-priority"].billingUnit}
                    </span>
                  </div>
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
                    ({COVERAGE_PLANS["247-priority"].vatNote})
                  </span>
                </div>

                <div className="inline-flex items-center w-fit px-3 py-1 rounded-xl border border-[#10b981]/40 bg-[#10b981]/10">
                  <span className="text-xs font-extrabold font-heading text-slate-900 dark:text-white">
                    {COVERAGE_PLANS["247-priority"].arrivalSlaLabel}
                  </span>
                </div>

                <ul className="mt-4 space-y-2 text-xs flex-1">
                  {COVERAGE_PLANS["247-priority"].cardBullets.map((b, i) => (
                    <li
                      key={b}
                      className={`flex items-start gap-2 leading-snug ${
                        i === 0 || i === 1
                          ? "font-bold text-slate-900 dark:text-white"
                          : "font-medium text-slate-800 dark:text-slate-200"
                      }`}
                    >
                      <CheckIcon className="text-[#10b981] shrink-0 mt-0.5" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                type="button"
                onClick={() => handlePlan("247-priority")}
                className="relative overflow-hidden mt-6 w-full py-2.5 px-4 rounded-full font-bold text-xs bg-emerald-500 text-zinc-950 shadow-[0_0_20px_rgba(16,185,129,0.35)] hover:bg-emerald-400 hover:shadow-[0_0_26px_rgba(16,185,129,0.5)] transition-all flex items-center justify-center gap-1.5 whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-emerald-400 focus:ring-offset-2 group"
              >
                <span
                  className="absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 ease-in-out bg-gradient-to-r from-transparent via-white/40 to-transparent pointer-events-none"
                  aria-hidden="true"
                />
                <span className="relative z-10">{COVERAGE_PLANS["247-priority"].ctaLabel}</span>
                <ArrowRightIcon size={12} className="relative z-10 group-hover:translate-x-0.5 transition-transform" />
              </motion.button>
            </div>
          </SpotlightCard>

          {/* PLAN_D: Enterprise Custom */}
          <SpotlightCard
            delay={0.24}
            spotlightColor="rgba(6, 182, 212, 0.14)"
            className="flex flex-col h-full transition-shadow duration-300 rounded-2xl"
          >
            <div className="h-full p-6 rounded-2xl border border-slate-300 dark:border-white/10 bg-white dark:bg-zinc-900 shadow-md dark:shadow-none flex flex-col justify-between hover:border-emerald-500/40 transition-all">
              <div className="flex-1 flex flex-col">
                <div className="min-h-[52px] space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                      {COVERAGE_PLANS.custom.subtitle}
                    </span>
                    <span className="text-[11px] px-2 py-0.5 rounded-full font-semibold border border-slate-300 dark:border-white/10 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {COVERAGE_PLANS.custom.code}
                    </span>
                  </div>
                  <h3 className="text-lg font-bold font-card-title text-slate-900 dark:text-white leading-snug">
                    {COVERAGE_PLANS.custom.name}
                  </h3>
                </div>

                <div className="my-3.5 py-3.5 border-y border-[var(--border)] min-h-[78px] flex flex-col justify-center">
                  <div className="flex items-baseline gap-1">
                    <span className="text-2xl font-extrabold font-mono text-slate-900 dark:text-white">
                      {COVERAGE_PLANS.custom.formattedPrice}
                    </span>
                  </div>
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
                    {COVERAGE_PLANS.custom.vatNote}
                  </span>
                </div>

                <div className="inline-flex items-center w-fit px-3 py-1 rounded-xl border border-[var(--border)] bg-[var(--bg-surface-2)]">
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    {COVERAGE_PLANS.custom.arrivalSlaLabel}
                  </span>
                </div>

                <ul className="mt-4 space-y-2 text-xs text-slate-800 dark:text-slate-200 flex-1">
                  {COVERAGE_PLANS.custom.cardBullets.map((b) => (
                    <li key={b} className="flex items-start gap-2 font-medium leading-snug">
                      <CheckIcon className="text-emerald-500 shrink-0 mt-0.5" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                type="button"
                onClick={() => handlePlan("custom")}
                className="mt-6 w-full py-2.5 px-4 rounded-full font-bold text-xs border-2 border-emerald-500 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-500 hover:text-zinc-950 transition-all flex items-center justify-center gap-1.5 whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-emerald-400"
              >
                <span>{COVERAGE_PLANS.custom.ctaLabel}</span>
                <ArrowRightIcon size={12} />
              </motion.button>
            </div>
          </SpotlightCard>
        </motion.div>

        {/* Expandable Comparison Matrix */}
        <div className="mt-10 text-center">
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            type="button"
            onClick={() => setShowMatrix(!showMatrix)}
            className="inline-flex items-center gap-2 px-6 py-2 rounded-full text-xs font-bold border border-[var(--border)] text-slate-800 dark:text-slate-200 hover:text-[var(--text-primary)] bg-[var(--bg-surface)] backdrop-blur-xl transition-all"
          >
            {showMatrix ? "Hide Plan Comparison ▲" : "Compare All Plans ▼"}
          </motion.button>
        </div>

        {showMatrix && (
          <div className="mt-6 rounded-2xl border border-slate-300 dark:border-white/10 bg-white dark:bg-zinc-900 overflow-hidden shadow-md dark:shadow-none">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-zinc-950/60">
                    <th className="py-3 px-4 font-semibold text-slate-900 dark:text-white">Coverage Dimension</th>
                    <th className="py-3 px-4 font-semibold text-teal-800 dark:text-teal-300">Plan A · Pay-As-You-Go</th>
                    <th className="py-3 px-4 font-semibold text-slate-800 dark:text-slate-200">Plan B · Office Care</th>
                    <th className="py-3 px-4 font-bold text-emerald-700 dark:text-[#34d399]">Plan C · 24/7 Priority SLA</th>
                    <th className="py-3 px-4 font-semibold text-slate-800 dark:text-slate-200">Plan D · Enterprise Custom</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-white/10">
                  {[
                    ["Monthly Fee", "৳0 / mo (No monthly fee)", "৳3,500 / mo (+ 5% VAT)", "৳8,000 / mo (+ 5% VAT)", "Custom Quote"],
                    ["Billing Style", "Pay per job (৳350 visit + flat-rate)", "Monthly AMC + discounted tasks", "24/7 Priority SLA contract", "Negotiated enterprise terms"],
                    ["Inspection / Visit Fee", "৳350 per visit", "Included (up to 4 visits)", "Included (up to 8 visits)", "Tailored per facility"],
                    ["Preventive Checkups", "On-demand only", "1 / month", "2 / month", "Tailored schedule"],
                    ["Visits / Cycle", "Pay per job (No visit cap)", "4 standard visits / cycle", "8 visits / cycle", "Tailored multi-site pool"],
                    ["Arrival SLA", "08:00–17:00 scheduled", "08:00–17:00 AMC window", "30–40 min physical arrival SLA", "Custom SLA"],
                    ["Flat-Rate Discount", "Standard Flat-Rate Book", "10% off flat-rate tasks", "Priority Flat-Rate Book", "Enterprise volume tariff"],
                    ["Supported Trades", "All 7 canonical trades", "All 7 canonical trades", "All 7 canonical trades", "All 7 canonical trades"],
                    ["Fair Billing & Rework", "Flat-Rate + 7-Day Free Rework", "Flat-Rate + 7-Day Free Rework", "Flat-Rate + 7-Day Free Rework", "Custom warranty terms"],
                  ].map(([feat, a, b, c, d]) => (
                    <tr key={feat} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                      <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-white whitespace-nowrap">{feat}</td>
                      <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300">{a}</td>
                      <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300">{b}</td>
                      <td className="py-2.5 px-4 font-bold text-emerald-700 dark:text-[#34d399]">{c}</td>
                      <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300">{d}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Fair Billing Policy + Collapsible Sample Flat-Rate Guide */}
        <FairBillingPolicy variant="landing" className="mt-14" />
      </section>

      {/* ── Section: Regional Coverage Hubs (CONCISE CARDS) ────────────── */}
      <section id="hubs" data-section-tone="auto" className="py-20 border-t border-slate-300 dark:border-white/10 bg-[#e8edf3]/50 dark:bg-zinc-950/60">
        <div className="max-w-6xl mx-auto px-5">
          <motion.div
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, margin: "-40px" }}
            variants={sectionContainerVariants}
            className="text-center max-w-xl mx-auto mb-12 space-y-2.5"
          >
            <span className="text-xs font-bold uppercase tracking-wider text-[#10b981] dark:text-[#34d399]">
              Regional Hubs
            </span>
            <h2 className="text-3xl font-space font-bold tracking-tight text-[var(--text-primary)]">
              Operational coverage deployment
            </h2>
          </motion.div>

          <motion.div
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, margin: "-40px" }}
            variants={sectionContainerVariants}
            className="grid grid-cols-1 md:grid-cols-3 gap-6"
          >
            {REGIONAL_HUBS.map((hub, idx) => (
              <SpotlightCard
                key={hub.name}
                delay={idx * 0.08}
                spotlightColor="rgba(16, 185, 129, 0.15)"
                className="rounded-2xl border border-slate-300 dark:border-white/10 bg-white dark:bg-zinc-900 shadow-md dark:shadow-none hover:border-emerald-500/50 hover:shadow-lg transition-all p-6 flex flex-col justify-between"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                      <MapPinIcon size={19} />
                    </div>
                    <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-900 border border-emerald-300 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30 tabular-nums">
                      {hub.sla}
                    </span>
                  </div>
                  <h3 className="font-bold font-heading text-base text-slate-900 dark:text-white">{hub.name}</h3>
                  <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">{hub.coverage}</div>
                </div>

                <div className="pt-3.5 border-t border-slate-200 dark:border-white/10 mt-4 flex items-center justify-between text-xs">
                  <span className="text-slate-600 dark:text-slate-400">Status</span>
                  <span className="font-bold text-emerald-700 dark:text-emerald-400">Active Standby Roster</span>
                </div>
              </SpotlightCard>
            ))}
          </motion.div>
        </div>
      </section>

      {/* ── Section: Our Operational Reach (Commercial Scale & Industrial Reach) ── */}
      <section id="statistics" data-section-tone="auto" className="relative py-20 border-t border-slate-300 dark:border-white/10 bg-[#e8edf3]/40 dark:bg-zinc-950/40 overflow-hidden">
        {/* Subtle radial emerald/cyan ambient mesh backdrop in Dark Mode */}
        <div
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_800px_at_50%_-100px,rgba(16,185,129,0.12),transparent_70%)] dark:block hidden"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute bottom-0 right-0 w-96 h-96 bg-[radial-gradient(circle_400px_at_bottom_right,rgba(6,182,212,0.08),transparent_70%)] dark:block hidden"
          aria-hidden="true"
        />
        <div className="relative z-10 max-w-6xl mx-auto px-5">
          <motion.div
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, margin: "-40px" }}
            variants={sectionContainerVariants}
            className="text-center max-w-xl mx-auto mb-14 space-y-2.5"
          >
            <span className="text-xs font-bold uppercase tracking-wider text-[#10b981] dark:text-[#34d399]">
              Our Operational Reach
            </span>
            <h2 className="text-3xl sm:text-4xl font-space font-extrabold tracking-tight text-slate-900 dark:text-white">
              Built for commercial{" "}
              <span className="font-serif-italic font-normal text-emerald-600 dark:text-emerald-400">
                operations
              </span>
            </h2>
          </motion.div>

          <motion.div
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, margin: "-40px" }}
            variants={sectionContainerVariants}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6"
          >
            {OPERATIONAL_REACH_METRICS.map((metric, idx) => (
              <SpotlightCard
                key={metric.id}
                delay={idx * 0.08}
                spotlightColor={metric.highlight ? "rgba(16, 185, 129, 0.2)" : "rgba(6, 182, 212, 0.14)"}
                className={`p-6 rounded-2xl border flex flex-col justify-between shadow-md dark:shadow-none transition-all text-center ${
                  metric.highlight
                    ? "border-2 border-emerald-500 bg-white dark:bg-zinc-900 shadow-lg shadow-emerald-500/10"
                    : "border-slate-300 dark:border-white/10 bg-white dark:bg-zinc-900 hover:border-emerald-500/50"
                }`}
              >
                <div>
                  <div
                    className={`text-4xl sm:text-5xl font-extrabold font-heading tracking-tight tabular-nums ${
                      metric.highlight
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-slate-900 dark:text-white"
                    }`}
                  >
                    <AnimatedCounter
                      value={`${metric.targetValue}${metric.suffix || ""}`}
                      duration={1.8}
                    />
                  </div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white mt-2 font-heading">
                    {metric.label}
                  </h3>
                </div>
              </SpotlightCard>
            ))}
          </motion.div>

          {/* Understated illustrative prototype disclaimer */}
          <p className="text-center text-xs text-slate-600 dark:text-slate-400 mt-8 font-medium">
            Illustrative demo figures.
          </p>
        </div>
      </section>

      {/* ── Section: About VoltOps ───────────────────────────────────────── */}
      <section id="about" data-section-tone="auto" className="py-20 max-w-6xl mx-auto px-5">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6 space-y-3 text-left">
            <span className="text-xs font-bold uppercase tracking-wider text-[#10b981] dark:text-[#34d399]">
              About VoltOps
            </span>
            <h2 className="text-3xl sm:text-4xl font-extrabold font-heading text-slate-900 dark:text-white leading-tight">
              Built for commercial{" "}
              <span className="font-serif-italic font-normal text-emerald-600 dark:text-emerald-400">
                facility coordination
              </span>
            </h2>
            <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed font-medium">
              We connect commercial facility managers with verified multi-trade technicians, eliminating unpredictable downtime and uncertified contractor delays.
            </p>
          </div>
          <div className="lg:col-span-6 space-y-3.5">
            {[
              "No uncertified technicians",
              "No double bookings",
              "Guaranteed arrival accountability",
            ].map((title, idx) => (
              <SpotlightCard
                key={title}
                delay={idx * 0.08}
                spotlightColor="rgba(16, 185, 129, 0.14)"
                className="px-6 py-5 rounded-xl border border-slate-300 dark:border-white/10 bg-white dark:bg-zinc-900 shadow-md dark:shadow-none hover:border-emerald-500/40 transition-all"
              >
                <div className="flex items-center gap-3.5 text-lg md:text-xl font-semibold tracking-tight text-slate-900 dark:text-white font-heading">
                  <CheckCircleIcon size={20} className="text-emerald-500 shrink-0" />
                  <span>{title}</span>
                </div>
              </SpotlightCard>
            ))}
          </div>
        </div>
      </section>

      {/* ── Section: Contact & Inquiries (Accessible Form) ───────────────── */}
      <section id="contact" data-section-tone="auto" className="py-20 border-t border-slate-300 dark:border-white/10 bg-[#e8edf3] dark:bg-zinc-950">
        <div className="max-w-6xl mx-auto px-5">
          {/* Banner */}
          <SpotlightCard
            delay={0.05}
            spotlightColor="rgba(16, 185, 129, 0.2)"
            className="p-8 sm:p-10 rounded-2xl flex flex-col md:flex-row items-center justify-between gap-6 bg-white dark:bg-zinc-900 border border-slate-300 border-l-4 border-l-emerald-500 dark:border-white/10 dark:border-l-emerald-500 shadow-md dark:shadow-none mb-14"
          >
            <div className="space-y-2 text-center md:text-left">
              <h2 className="text-2xl sm:text-3xl font-space font-bold tracking-tight text-slate-900 dark:text-white">
                Ready to safeguard your facility operations?
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 font-medium">
                Select a coverage plan or discuss bespoke multi-site requirements.
              </p>
            </div>
            <motion.a
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
              href="#packages"
              className="relative overflow-hidden inline-flex items-center gap-2 px-7 py-3.5 rounded-full text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-zinc-950 shrink-0 shadow-md shadow-emerald-500/20 transition-all focus:outline-none focus:ring-2 focus:ring-emerald-400 group"
            >
              <span
                className="absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 ease-in-out bg-gradient-to-r from-transparent via-white/40 to-transparent pointer-events-none"
                aria-hidden="true"
              />
              <span className="relative z-10">View Plans</span>
              <ArrowRightIcon size={14} className="relative z-10 group-hover:translate-x-0.5 transition-transform" />
            </motion.a>
          </SpotlightCard>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 text-left">
            {/* Contact info */}
            <div className="lg:col-span-5 space-y-4">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  Direct Inquiries
                </span>
                <h2 className="text-2xl sm:text-3xl font-space font-bold tracking-tight mt-1.5 text-slate-900 dark:text-white">
                  Talk with our team
                </h2>
                <p className="text-sm mt-1.5 text-slate-600 dark:text-slate-400 font-medium">
                  Enterprise inquiries or multi-facility complex coordination? Send our operations team a message.
                </p>
              </div>
              <div className="space-y-3">
                {[
                  {
                    icon: MailIcon,
                    label: "Email",
                    value: "prantakumerpandit@gmail.com",
                    href: "mailto:prantakumerpandit@gmail.com",
                  },
                  {
                    icon: PhoneIcon,
                    label: "Phone",
                    value: "+880 1793-725875",
                    href: "tel:+8801793725875",
                  },
                  { icon: MapPinIcon, label: "Operations Desk", value: "Dhaka Central & Regional Hubs, Bangladesh" },
                ].map(({ icon: Icon, label, value, href }, idx) => (
                  <SpotlightCard
                    key={label}
                    delay={idx * 0.08}
                    spotlightColor="rgba(16, 185, 129, 0.12)"
                    className="flex items-center gap-3.5 p-3.5 rounded-xl border border-slate-300 dark:border-white/10 bg-white dark:bg-zinc-900 shadow-sm dark:shadow-none"
                  >
                    <div className="w-9 h-9 rounded-lg flex items-center justify-center bg-slate-100 dark:bg-zinc-800 text-emerald-600 dark:text-emerald-400 shrink-0">
                      <Icon size={17} />
                    </div>
                    <div>
                      <span className="text-[11px] font-semibold block text-slate-600 dark:text-slate-400">{label}</span>
                      {href ? (
                        <a
                          href={href}
                          className="text-xs font-medium text-slate-800 dark:text-slate-200 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors underline-offset-2 hover:underline"
                        >
                          {value}
                        </a>
                      ) : (
                        <span className="text-xs font-medium text-slate-800 dark:text-slate-200">{value}</span>
                      )}
                    </div>
                  </SpotlightCard>
                ))}
              </div>
            </div>

            {/* Contact form */}
            <div className="lg:col-span-7">
              <SpotlightCard
                delay={0.12}
                spotlightColor="rgba(16, 185, 129, 0.14)"
                className="p-7 rounded-2xl border border-slate-300 dark:border-white/10 bg-white dark:bg-zinc-900 shadow-md dark:shadow-none"
              >
                <h3 className="text-lg font-bold font-heading mb-1 text-slate-900 dark:text-white">Send an inquiry</h3>
                <p className="text-xs mb-4 text-slate-600 dark:text-slate-400 font-medium">
                  For sales and custom schedule inquiries. For active emergencies, subscribe and log in to dispatch.
                </p>
                {contactDone ? (
                  <div className="p-4 rounded-xl text-sm border flex items-center gap-2 border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
                    <CheckCircleIcon size={18} />
                    <span>Inquiry submitted. Our coordination desk will reply within one business day.</span>
                  </div>
                ) : (
                  <form onSubmit={handleContact} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label htmlFor="landing-contact-name" className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300">Your Name</label>
                        <input
                          id="landing-contact-name"
                          name="name"
                          type="text"
                          required
                          value={cName}
                          onChange={(e) => setCName(e.target.value)}
                          placeholder="Facility Manager"
                          className="w-full px-4 py-2.5 rounded-xl text-sm border border-slate-300 dark:border-white/10 bg-slate-100 dark:bg-zinc-950 text-slate-900 dark:text-white placeholder:text-slate-500 dark:placeholder:text-zinc-500 focus:outline-none focus:bg-white dark:focus:bg-zinc-900 focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition-all"
                        />
                      </div>
                      <div>
                        <label htmlFor="landing-contact-email" className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300">Business Email</label>
                        <input
                          id="landing-contact-email"
                          name="email"
                          type="email"
                          required
                          value={cEmail}
                          onChange={(e) => setCEmail(e.target.value)}
                          placeholder="manager@company.com"
                          className="w-full px-4 py-2.5 rounded-xl text-sm border border-slate-300 dark:border-white/10 bg-slate-100 dark:bg-zinc-950 text-slate-900 dark:text-white placeholder:text-slate-500 dark:placeholder:text-zinc-500 focus:outline-none focus:bg-white dark:focus:bg-zinc-900 focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition-all"
                        />
                      </div>
                    </div>
                    <div>
                      <label htmlFor="landing-contact-company" className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300">Company / Facility Name</label>
                      <input
                        id="landing-contact-company"
                        name="company"
                        type="text"
                        value={cCompany}
                        onChange={(e) => setCCompany(e.target.value)}
                        placeholder="Apex Galleria Complex"
                        className="w-full px-4 py-2.5 rounded-xl text-sm border border-slate-300 dark:border-white/10 bg-slate-100 dark:bg-zinc-950 text-slate-900 dark:text-white placeholder:text-slate-500 dark:placeholder:text-zinc-500 focus:outline-none focus:bg-white dark:focus:bg-zinc-900 focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition-all"
                      />
                    </div>
                    <div>
                      <label htmlFor="landing-contact-message" className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300">Message</label>
                      <textarea
                        id="landing-contact-message"
                        name="message"
                        rows={3}
                        required
                        value={cMsg}
                        onChange={(e) => setCMsg(e.target.value)}
                        placeholder="Describe your facility locations, equipment types, and coverage requirements..."
                        className="w-full px-4 py-2.5 rounded-xl text-sm border border-slate-300 dark:border-white/10 bg-slate-100 dark:bg-zinc-950 text-slate-900 dark:text-white placeholder:text-slate-500 dark:placeholder:text-zinc-500 focus:outline-none focus:bg-white dark:focus:bg-zinc-900 focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition-all resize-none"
                      />
                    </div>
                    {contactError && (
                      <div
                        role="alert"
                        className="p-3.5 rounded-xl text-xs border border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300 space-y-1"
                      >
                        <p className="font-semibold">{contactError}</p>
                        <p>
                          Please email us directly at{" "}
                          <a
                            href={`mailto:prantakumerpandit@gmail.com?subject=${encodeURIComponent("New VoltOps Inquiry")}`}
                            className="underline font-semibold hover:text-rose-900 dark:hover:text-rose-200"
                          >
                            prantakumerpandit@gmail.com
                          </a>
                          .
                        </p>
                      </div>
                    )}
                    <motion.button
                      whileHover={contactSending ? undefined : { scale: 1.02 }}
                      whileTap={contactSending ? undefined : { scale: 0.98 }}
                      type="submit"
                      disabled={contactSending}
                      aria-busy={contactSending}
                      className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full text-xs font-bold bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 disabled:cursor-not-allowed text-zinc-950 shadow-md shadow-emerald-500/20 transition-all"
                    >
                      <span>{contactSending ? "Sending..." : "Send Inquiry"}</span>
                      <ArrowRightIcon size={14} />
                    </motion.button>
                  </form>
                )}
              </SpotlightCard>
            </div>
          </div>
        </div>
      </section>

      {/* ── Puku-Grade Architectural Dot-Matrix Skyline Footer ──────────── */}
      <footer
        data-section-tone="dark"
        className="relative overflow-hidden bg-[#141518] text-zinc-100 min-h-[500px] md:min-h-[540px] flex flex-col justify-between border-t border-white/[0.06]"
      >
        {/* Full-bleed procedural dot-matrix city skyline */}
        <DottedSkylineCanvas />

        {/* Subtle dark text-protection scrim behind ONLY the right link columns */}
        <div
          className="pointer-events-none absolute top-0 right-0 h-[78%] w-full lg:w-[46%] bg-[radial-gradient(ellipse_at_top_right,rgba(20,21,24,0.74)_0%,rgba(20,21,24,0.34)_52%,transparent_80%)] z-0"
          aria-hidden="true"
        />

        {/* Top Row: Left Brand + Tagline + Monochrome Theme Toggle | Open Center | Right 3 Columns */}
        <div className="relative z-10 w-full max-w-[1400px] mx-auto px-6 md:px-12 pt-14 md:pt-16">
          <div className="flex flex-col lg:flex-row justify-between gap-12">
            {/* Left Column */}
            <div className="lg:max-w-sm space-y-6 text-left">
              <a
                href="#"
                className="inline-flex items-center gap-2.5 group w-fit focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/40 rounded"
              >
                <span
                  className="flex h-7 w-7 items-center justify-center rounded-[5px] bg-emerald-600 text-white shrink-0"
                  aria-hidden="true"
                >
                  <ZapIcon size={16} />
                </span>
                <span className="font-heading font-bold text-xl tracking-tight text-white">
                  VoltOps
                </span>
              </a>

              <p className="text-[26px] md:text-[32px] font-medium leading-[1.15] tracking-tight text-white">
                Commercial dispatch built for speed and proof.
              </p>

              <div
                role="group"
                aria-label="Theme switcher"
                className="inline-flex items-center bg-white/[0.05] border border-white/10 rounded-md p-0.5"
              >
                {(["light", "dark"] as const).map((mode) => {
                  const active = resolved === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setTheme(mode)}
                      aria-pressed={active}
                      className={`px-3 py-1 rounded-[4px] text-xs font-medium capitalize transition-colors ${
                        active
                          ? "bg-white/[0.14] text-white"
                          : "text-zinc-400 hover:text-white"
                      }`}
                    >
                      {mode}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right Columns (Center stays completely open on desktop for the skyline) */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-12 xl:gap-16 text-left">
              {/* Column 1: PLATFORM */}
              <div>
                <h3 className="text-[11px] font-medium tracking-[0.12em] uppercase text-zinc-400 mb-4">
                  PLATFORM
                </h3>
                <ul className="space-y-1">
                  <li>
                    <a
                      href="#services"
                      className="text-[15px] leading-8 text-zinc-200 hover:text-white transition-colors"
                    >
                      Services & Trades
                    </a>
                  </li>
                  <li>
                    <a
                      href="#how"
                      className="text-[15px] leading-8 text-zinc-200 hover:text-white transition-colors"
                    >
                      How It Works
                    </a>
                  </li>
                  <li>
                    <a
                      href="#packages"
                      className="text-[15px] leading-8 text-zinc-200 hover:text-white transition-colors"
                    >
                      Coverage Plans
                    </a>
                  </li>
                </ul>
              </div>

              {/* Column 2: SUPPORT */}
              <div>
                <h3 className="text-[11px] font-medium tracking-[0.12em] uppercase text-zinc-400 mb-4">
                  SUPPORT
                </h3>
                <ul className="space-y-1">
                  <li>
                    <a
                      href="#contact"
                      className="text-[15px] leading-8 text-zinc-200 hover:text-white transition-colors"
                    >
                      Dispatch Inquiries
                    </a>
                  </li>
                  <li>
                    <a
                      href="#hubs"
                      className="text-[15px] leading-8 text-zinc-200 hover:text-white transition-colors"
                    >
                      Regional Hubs
                    </a>
                  </li>
                  <li>
                    <a
                      href="#statistics"
                      className="text-[15px] leading-8 text-zinc-200 hover:text-white transition-colors"
                    >
                      SLA Commitments
                    </a>
                  </li>
                  <li>
                    <span className="text-[15px] leading-8 text-zinc-300 hover:text-white transition-colors cursor-default">
                      24/7 Hotline Support
                    </span>
                  </li>
                </ul>
              </div>

              {/* Column 3: GOVERNANCE */}
              <div className="col-span-2 sm:col-span-1">
                <h3 className="text-[11px] font-medium tracking-[0.12em] uppercase text-zinc-400 mb-4">
                  GOVERNANCE
                </h3>
                <ul className="space-y-1">
                  <li>
                    <span className="text-[15px] leading-8 text-zinc-200 hover:text-white transition-colors cursor-default">
                      Service Level Terms
                    </span>
                  </li>
                  <li>
                    <span className="text-[15px] leading-8 text-zinc-200 hover:text-white transition-colors cursor-default">
                      Commercial Privacy
                    </span>
                  </li>
                  <li>
                    <span className="text-[15px] leading-8 text-zinc-200 hover:text-white transition-colors cursor-default">
                      Safety & Compliance
                    </span>
                  </li>
                  <li>
                    <span className="text-[15px] leading-8 text-zinc-200 hover:text-white transition-colors cursor-default">
                      Audit Trail Standards
                    </span>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Area: Compact Monospace Legal Block + Unified Payment Strip & Credit */}
        <div className="relative z-10 w-full max-w-[1400px] mx-auto px-6 md:px-12 pb-6 pt-24 md:pt-28">
          <div className="font-mono text-[12px] leading-relaxed text-zinc-300/90 space-y-0.5 mb-4 text-left">
            <p>© 2026 VoltOps · Commercial facility coordination</p>
            <p>Dhaka Central & Regional Hubs, Bangladesh</p>
            <p>
              Phone:{" "}
              <a
                href="tel:+8801793725875"
                className="text-zinc-200 hover:text-white transition-colors"
              >
                +880 1793-725875
              </a>{" "}
              · Email:{" "}
              <a
                href="mailto:prantakumerpandit@gmail.com"
                className="text-zinc-200 hover:text-white transition-colors"
              >
                prantakumerpandit@gmail.com
              </a>
            </p>
          </div>

          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 lg:pr-20">
            {/* Unified Slim Payment Gateway & Card Strip */}
            <div
              className="inline-flex flex-wrap items-center gap-4 bg-white rounded-[3px] px-4 py-1.5 shadow-sm w-fit"
              aria-label="Accepted payment gateways and cards"
            >
              {/* SSLCommerz */}
              <span
                className="inline-flex items-center gap-1 select-none"
                title="SSLCommerz"
                aria-label="SSLCommerz"
              >
                <svg className="h-3.5 w-3.5 shrink-0" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <circle cx="12" cy="12" r="11" fill="#ED1C24" />
                  <path d="M12 6.5a3 3 0 0 0-3 3v1.5h6V9.5a3 3 0 0 0-3-3Zm-1.5 4.5V9.5a1.5 1.5 0 0 1 3 0V11h-3Z" fill="#fff" />
                  <rect x="8" y="11" width="8" height="6.5" rx="1" fill="#fff" />
                </svg>
                <span className="text-[11px] font-extrabold tracking-tight leading-none">
                  <span className="text-[#ED1C24]">SSL</span>
                  <span className="text-slate-900">Commerz</span>
                </span>
              </span>

              {/* VISA */}
              <span
                className="text-[12px] font-black italic tracking-tight text-[#1434CB] leading-none select-none"
                title="Visa"
                aria-label="Visa"
              >
                VISA
              </span>

              {/* Mastercard */}
              <span
                className="inline-flex items-center gap-1 select-none"
                title="Mastercard"
                aria-label="Mastercard"
              >
                <svg className="h-3.5 w-5 shrink-0" viewBox="0 0 28 18" fill="none" aria-hidden="true">
                  <circle cx="10" cy="9" r="7" fill="#EB001B" />
                  <circle cx="18" cy="9" r="7" fill="#F79E1B" />
                  <path d="M14 3.4a7 7 0 0 1 0 11.2 7 7 0 0 1 0-11.2Z" fill="#FF5F00" />
                </svg>
                <span className="sr-only">Mastercard</span>
              </span>

              {/* AMEX */}
              <span
                className="inline-flex items-center justify-center rounded-[2px] bg-[#006FCF] px-1.5 py-0.5 text-[9.5px] font-black tracking-wider text-white leading-none select-none"
                title="American Express"
                aria-label="AMEX"
              >
                AMEX
              </span>

              {/* bKash */}
              <span
                className="inline-flex items-center gap-1 select-none"
                title="bKash"
                aria-label="bKash"
              >
                <svg className="h-3.5 w-3.5 shrink-0" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path fill="#E2136E" d="M13.5 2 2 9l7 13 13-5.2L13.5 2Z" />
                  <path fill="#C0104B" d="M16 22l6-5.2-13 5.2h7Z" />
                </svg>
                <span className="text-[11px] font-extrabold tracking-tight text-[#E2136E] leading-none">
                  bKash
                </span>
              </span>
            </div>

            {/* Subtle Inline Credit */}
            <div className="flex items-center gap-1.5 text-xs md:text-[13px] text-zinc-300">
              <span>Developed by</span>
              <a
                href="https://github.com/pranta2003/VoltOps-Frontend"
                target="_blank"
                rel="noopener noreferrer"
                className="text-white hover:underline underline-offset-4 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/60 rounded"
              >
                Team Pranta
              </a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
