import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();

test("LandingPage.tsx has valid imports and hero heading", () => {
  const content = fs.readFileSync(path.join(root, "src/pages/LandingPage.tsx"), "utf8");
  assert.ok(content.includes("export function LandingPage()"), "LandingPage must be exported");
  assert.ok(content.includes("<motion.h1"), "LandingPage must contain hero <motion.h1>");
  assert.ok(!content.includes("OPERATIONAL_REACH_DISCLAIMER"), "Removed unused OPERATIONAL_REACH_DISCLAIMER");
});

test("SupportChatWidget.tsx safely extracts and sanitizes bot replies", () => {
  const content = fs.readFileSync(path.join(root, "src/components/SupportChatWidget.tsx"), "utf8");
  assert.ok(
    content.includes("res?.data?.reply ?? res?.data?.data?.reply ?? \"\""),
    "Must safely extract reply"
  );
  assert.ok(
    content.includes("String(rawReply).replace(/\\*\\*/g, \"\").trim()"),
    "Must safely sanitize ** markers without throwing on undefined"
  );
  assert.ok(
    content.includes('aria-label="Assistant is typing"'),
    "Must render accessible WhatsApp-style typing indicator"
  );
  assert.ok(
    content.includes("pr-4"),
    "Quick-reply chips bar must include pr-4 horizontal scroll padding"
  );
  assert.ok(
    content.includes("disabled={!inputText.trim() || isSending}"),
    "Submit button must prevent duplicate sends while waiting"
  );
  assert.ok(
    !content.includes("key={language}"),
    "Chat panel must never remount on language toggle"
  );
  assert.ok(
    content.includes('id.startsWith("msg-welcome-")') && content.includes("buildChatHistory"),
    "Language toggle must keep active conversation messages and build full history across EN/BN turns"
  );
});

test("About VoltOps right-side cards are header-only with upgraded typography", () => {
  const content = fs.readFileSync(path.join(root, "src/pages/LandingPage.tsx"), "utf8");
  for (const title of [
    "No uncertified technicians",
    "No double bookings",
    "Guaranteed arrival accountability",
  ]) {
    assert.ok(content.includes(title), `Missing About card title: ${title}`);
  }
  for (const removedDesc of [
    "Trade licenses and safety credentials are authenticated before dispatch.",
    "Live workload balancing and hub proximity prevent overlapping assignments.",
    "Transparent physical arrival countdowns and digital itemized sign-off.",
  ]) {
    assert.ok(!content.includes(removedDesc), `Removed About subtext should not remain: ${removedDesc}`);
  }
  assert.ok(
    content.includes("text-lg md:text-xl font-semibold tracking-tight"),
    "About cards must use upgraded editorial header typography"
  );
});

test("Real contact phone number replaces all 1XXX placeholders across src/", () => {
  const landing = fs.readFileSync(path.join(root, "src/pages/LandingPage.tsx"), "utf8");
  assert.ok(landing.includes("+880 1793-725875"), "LandingPage must show +880 1793-725875");
  assert.ok(landing.includes("tel:+8801793725875"), "LandingPage must include tel:+8801793725875 link");

  const walk = (dir) => {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) {
        const src = fs.readFileSync(fullPath, "utf8");
        assert.ok(!src.includes("1XXX-XXXXXX"), `Placeholder 1XXX-XXXXXX found in ${fullPath}`);
        assert.ok(!src.includes("+880 1XXX"), `Placeholder +880 1XXX found in ${fullPath}`);
      }
    }
  };
  walk(path.join(root, "src"));
});

test("Landing footer renders Puku-style DottedSkylineCanvas, theme toggle, payment strip, and Team Pranta credit", () => {
  const landing = fs.readFileSync(path.join(root, "src/pages/LandingPage.tsx"), "utf8");
  const skyline = fs.readFileSync(
    path.join(root, "src/components/landing/DottedSkylineCanvas.tsx"),
    "utf8"
  );

  assert.ok(landing.includes("<DottedSkylineCanvas"), "Footer must render DottedSkylineCanvas");
  assert.ok(skyline.includes("<canvas"), "DottedSkylineCanvas must render an HTML5 <canvas>");
  assert.ok(skyline.includes("devicePixelRatio"), "DottedSkylineCanvas must be DPR-scaled");
  assert.ok(skyline.includes("ResizeObserver"), "DottedSkylineCanvas must redraw via ResizeObserver");
  assert.ok(skyline.includes("roundRect"), "DottedSkylineCanvas must render rounded square matrix cells");
  assert.ok(landing.includes("bg-[#141518]"), "Footer must use #141518 Puku-grade dark shell");
  assert.ok(landing.includes("bg-white rounded-[3px]"), "Footer must use a single unified slim white payment strip");
  assert.ok(landing.includes("Commercial dispatch built for speed and proof."));
  assert.ok(landing.includes("PLATFORM") && landing.includes("SUPPORT") && landing.includes("GOVERNANCE"));
  assert.ok(landing.includes("© 2026 VoltOps · Commercial facility coordination"));
  assert.ok(landing.includes("prantakumerpandit@gmail.com"));
  assert.ok(!landing.includes("Payment Ecosystem"), "Legacy Payment Ecosystem box must be removed");
  assert.ok(!landing.includes("Planned Gateway Methods"), "Legacy Planned Gateway Methods pill must be removed");
  for (const badge of ["SSLCommerz", "Visa", "Mastercard", "AMEX", "bKash"]) {
    assert.ok(landing.includes(badge), `Compact footer payment strip must include ${badge}`);
  }
  assert.ok(landing.includes("Team Pranta"), "Footer must preserve Team Pranta credit");
  assert.ok(landing.includes("lg:pr-20"), "Team Pranta credit must clear floating chat bubble on desktop");
});

test("FairBillingPolicy component renders all 3 Fair Billing pillars, Sample Flat-Rate Guide, and unbounded PLAN_A dashboard display", () => {
  const landing = fs.readFileSync(path.join(root, "src/pages/LandingPage.tsx"), "utf8");
  const fairBilling = fs.readFileSync(path.join(root, "src/components/FairBillingPolicy.tsx"), "utf8");
  const pricing = fs.readFileSync(path.join(root, "src/config/coveragePricing.ts"), "utf8");
  const dashboard = fs.readFileSync(path.join(root, "src/pages/CustomerDashboard.tsx"), "utf8");

  assert.ok(landing.includes("<FairBillingPolicy"), "LandingPage must render FairBillingPolicy");
  assert.ok(fairBilling.includes("fetchPricingCatalog"), "FairBillingPolicy must hydrate from /pricing/catalog");
  assert.ok(fairBilling.includes("fetchPriceBook"), "FairBillingPolicy must hydrate full table from /pricing/price-book");
  assert.ok(fairBilling.includes("Sample Flat-Rate Guide"), "FairBillingPolicy must render Sample Flat-Rate Guide");
  assert.ok(fairBilling.includes("৳350 inspection + capped quote"), "FairBillingPolicy must explain ৳350 inspection + capped quote");
  assert.ok(fairBilling.includes("Office Care Saves 10%"), "FairBillingPolicy must highlight Office Care 10% savings");

  // 3 Fair Billing pillars in config
  assert.ok(pricing.includes("Flat-Rate Price Book"), "Must define Flat-Rate Price Book");
  assert.ok(pricing.includes("10 minutes or 2 hours"), "Must clarify 10 minutes vs 2 hours fixed rate");
  assert.ok(pricing.includes("Inspection + Upfront Quote"), "Must define Inspection + Upfront Quote");
  assert.ok(pricing.includes("7-Day Free Rework"), "Must define 7-Day Free Rework guarantee");

  // Unbounded PLAN_A display on CustomerDashboard
  assert.ok(dashboard.includes("Pay-Per-Job (No Visit Cap)"), "CustomerDashboard must render unbounded Pay-Per-Job label for PLAN_A");
  assert.ok(dashboard.includes("৳0") && dashboard.includes("/ mo"), "CustomerDashboard must show ৳0 / mo badge for Pay-As-You-Go");
  assert.ok(dashboard.includes("FairBillingPolicy"), "CustomerDashboard must expose FairBillingPolicy modal");
});

test("Pricing cards are minimal (no eyebrows, 1 highlight pill, 3 short bullets per plan)", () => {
  const landing = fs.readFileSync(path.join(root, "src/pages/LandingPage.tsx"), "utf8");
  const pricing = fs.readFileSync(path.join(root, "src/config/coveragePricing.ts"), "utf8");

  assert.ok(!pricing.includes("NO MONTHLY FEE"), "Plan A must not keep NO MONTHLY FEE eyebrow");
  assert.ok(!landing.includes("Emergency Priority"), "Plan C must not render Emergency Priority eyebrow");
  assert.ok(pricing.includes('topBadge: "FASTEST RESPONSE"'), "Plan C must keep floating FASTEST RESPONSE badge");

  for (const pill of ["৳350 visit fee", "10% off flat rates", "30–40 min SLA", "Custom SLA"]) {
    assert.ok(pricing.includes(pill), `Missing highlight pill: ${pill}`);
  }
  for (const bullet of [
    "Flat-rate task pricing",
    "08:00–17:00 window",
    "All 7 trades",
    "4 visits / cycle",
    "1 preventive checkup / mo",
    "08:00–17:00 · All 7 trades",
    "8 visits / cycle",
    "2 preventive checkups / mo",
    "24/7 emergency · All 7 trades",
    "Custom visit allowance",
    "Multi-facility coverage",
    "Dedicated account lead",
  ]) {
    assert.ok(pricing.includes(bullet), `Missing minimal bullet: ${bullet}`);
  }
  for (const cta of ["Start Pay-As-You-Go", "Select Office Care", "Select Priority", "Contact Sales"]) {
    assert.ok(pricing.includes(cta), `Missing CTA label: ${cta}`);
  }
});

test("SmoothScroll (Lenis) is mounted safely with reduced-motion and prevent-scroll guards", () => {
  const app = fs.readFileSync(path.join(root, "src/App.tsx"), "utf8");
  const smooth = fs.readFileSync(path.join(root, "src/components/SmoothScroll.tsx"), "utf8");
  const chat = fs.readFileSync(path.join(root, "src/components/SupportChatWidget.tsx"), "utf8");
  const receipt = fs.readFileSync(path.join(root, "src/components/DemonstrationReceiptModal.tsx"), "utf8");

  assert.ok(app.includes("<SmoothScroll />"), "App.tsx must mount <SmoothScroll />");
  assert.ok(smooth.includes("lerp: 0.09"), "SmoothScroll must configure lerp: 0.09");
  assert.ok(smooth.includes("smoothWheel: true"), "SmoothScroll must enable smoothWheel");
  assert.ok(smooth.includes("prefers-reduced-motion: reduce"), "SmoothScroll must disable under reduced motion");
  assert.ok(smooth.includes("data-lenis-prevent"), "SmoothScroll must respect data-lenis-prevent");
  assert.ok(smooth.includes("scrollTo(0, { immediate: true })"), "SmoothScroll must reset scroll on route changes");
  assert.ok(smooth.includes("destroy()"), "SmoothScroll must destroy Lenis on unmount");
  assert.ok(chat.includes("data-lenis-prevent"), "SupportChatWidget must guard inner scroll with data-lenis-prevent");
  assert.ok(receipt.includes("data-lenis-prevent"), "DemonstrationReceiptModal must guard modal scroll with data-lenis-prevent");
});

test("Light Mode hero uses concise CourtSide-style copy and sleek LightHeroVisual dispatch window", () => {
  const landing = fs.readFileSync(path.join(root, "src/pages/LandingPage.tsx"), "utf8");
  const lightHero = fs.readFileSync(
    path.join(root, "src/components/landing/LightHeroVisual.tsx"),
    "utf8"
  );

  // Light Mode left column hierarchy
  assert.ok(landing.includes("LIVE COMMERCIAL DISPATCH"), "Light hero must show subtle eyebrow");
  assert.ok(landing.includes("Facility repairs,"), "Hero headline must include 'Facility repairs,'");
  assert.ok(landing.includes("dispatched fast."), "Hero headline must include emerald 'dispatched fast.'");
  assert.ok(
    landing.includes("Find verified technicians across Mirpur &amp; Dhaka in seconds."),
    "Light hero must show concise 1-line subtitle"
  );
  assert.ok(landing.includes("Choose a plan"), "Hero must include 'Choose a plan' primary CTA");
  assert.ok(landing.includes("How it works"), "Hero must include 'How it works' secondary link");

  // LightHeroVisual dispatch app mockup window
  assert.ok(lightHero.includes("voltops.app/dispatch"), "Mockup must include voltops.app/dispatch URL pill");
  assert.ok(lightHero.includes("Live Dispatch") && lightHero.includes("Technicians") && lightHero.includes("Invoices"), "Mockup must include compact sidebar items");
  assert.ok(lightHero.includes("Find a technician"), "Mockup must include 'Find a technician' header");
  assert.ok(lightHero.includes("Mirpur 1") && lightHero.includes("CCTV &amp; Security"), "Mockup must show Mirpur 1 and CCTV & Security chips");
  assert.ok(lightHero.includes("Available now"), "Mockup must show Available now technician pill");
  assert.ok(lightHero.includes("WO-204") && lightHero.includes("Busy ·"), "Mockup must show compact Busy WO-204 row");
  assert.ok(lightHero.includes('"Now"') && lightHero.includes('"Today"') && lightHero.includes('"24/7 SLA"'), "Mockup must include selectable window chips");
  assert.ok(lightHero.includes("৳350") && lightHero.includes("visit fee") && lightHero.includes("Dispatch"), "Mockup must show ৳350 visit fee and Dispatch CTA");
  assert.ok(lightHero.includes("Technician assigned ·"), "Mockup must show floating Technician assigned confirmation badge");
});

test("Dark Mode hero preserves background video and removes the 4-item bottom info pill bar", () => {
  const landing = fs.readFileSync(path.join(root, "src/pages/LandingPage.tsx"), "utf8");
  const headerStart = landing.indexOf("<header");
  const headerEnd = landing.indexOf("</header>");
  assert.ok(headerStart !== -1 && headerEnd > headerStart, "LandingPage must contain <header>...</header>");
  const heroBlock = landing.slice(headerStart, headerEnd);

  assert.ok(heroBlock.includes("/videos/hero-background.mp4"), "Dark Mode hero must preserve background video");
  assert.ok(!heroBlock.includes("Fair Flat-Rate Billing"), "Dark Mode hero must remove 4-item bottom info pill bar");
  assert.ok(!heroBlock.includes("Pay-As-You-Go:"), "Dark Mode hero must remove Pay-As-You-Go bottom pill");
  assert.ok(!heroBlock.includes("Explore Platform"), "Dark Mode hero scroll cue must be minimal without text clutter");
  assert.ok(
    heroBlock.includes("Verified technicians across Mirpur &amp; Dhaka in seconds."),
    "Dark Mode hero must use concise single-line subtitle"
  );
});
