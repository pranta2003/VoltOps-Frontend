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

test("FairBillingPolicy component renders all 3 Fair Billing pillars, Standard Rate Card, and unbounded PLAN_A dashboard display", () => {
  const landing = fs.readFileSync(path.join(root, "src/pages/LandingPage.tsx"), "utf8");
  const fairBilling = fs.readFileSync(path.join(root, "src/components/FairBillingPolicy.tsx"), "utf8");
  const pricing = fs.readFileSync(path.join(root, "src/config/coveragePricing.ts"), "utf8");
  const dashboard = fs.readFileSync(path.join(root, "src/pages/CustomerDashboard.tsx"), "utf8");

  assert.ok(landing.includes("<FairBillingPolicy"), "LandingPage must render FairBillingPolicy");
  assert.ok(fairBilling.includes("fetchPricingCatalog"), "FairBillingPolicy must hydrate from /pricing/catalog");
  assert.ok(fairBilling.includes("fetchPriceBook"), "FairBillingPolicy must hydrate full table from /pricing/price-book");
  assert.ok(fairBilling.includes("Standard Rate Card"), "FairBillingPolicy must render Standard Rate Card title");
  assert.ok(fairBilling.includes("Standard rate card") && fairBilling.includes("Hide rate card"), "FairBillingPolicy must use minimal rate card toggle labels");
  assert.ok(fairBilling.includes("Office Care · 10% off"), "FairBillingPolicy must show concise Office Care · 10% off pill");
  assert.ok(
    fairBilling.includes("Parts billed at cost · ৳350 inspection for complex faults."),
    "FairBillingPolicy must show minimal footer cost & inspection note"
  );
  assert.ok(!fairBilling.includes("7 canonical trades"), "Rate card must not expose internal jargon '7 canonical trades'");
  assert.ok(!fairBilling.includes("▲") && !fairBilling.includes("▼"), "Rate card trigger must use SVG chevron instead of Unicode triangles");

  // 3 Fair Billing pillars in config
  assert.ok(pricing.includes("Flat-Rate Price Book"), "Must define Flat-Rate Price Book");
  assert.ok(pricing.includes("10 minutes or 2 hours"), "Must clarify 10 minutes vs 2 hours fixed rate");
  assert.ok(pricing.includes("Inspection + Upfront Quote"), "Must define Inspection + Upfront Quote");
  assert.ok(pricing.includes("7-Day Free Rework"), "Must define 7-Day Free Rework guarantee");

  // Clean Pay-As-You-Go card on CustomerDashboard
  assert.ok(dashboard.includes("৳350 visit fee · Pay per job"), "CustomerDashboard must render concise Pay-As-You-Go visit fee subtitle");
  assert.ok(dashboard.includes("৳0") && dashboard.includes("/mo"), "CustomerDashboard must show ৳0 /mo badge for Pay-As-You-Go");
  assert.ok(dashboard.includes("Rates &rarr;"), "CustomerDashboard must expose concise Rates link");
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

test("Light Mode hero uses international editorial split, Instrument Sans typography, and single-row proof strip", () => {
  const landing = fs.readFileSync(path.join(root, "src/pages/LandingPage.tsx"), "utf8");
  const headerStart = landing.indexOf("<header");
  const headerEnd = landing.indexOf("</header>");
  assert.ok(headerStart !== -1 && headerEnd > headerStart, "LandingPage must contain <header>...</header>");
  const heroBlock = landing.slice(headerStart, headerEnd);

  assert.ok(heroBlock.includes("bg-white"), "Light Mode hero must use crisp white backdrop");
  assert.ok(heroBlock.includes("Commercial maintenance,"), "Hero headline must include 'Commercial maintenance,'");
  assert.ok(heroBlock.includes("simplified."), "Hero headline must include balanced second line 'simplified.'");
  assert.ok(heroBlock.includes("font-editorial font-semibold"), "Hero headline must use refined font-editorial font-semibold");
  assert.ok(heroBlock.includes("tracking-[-0.035em]"), "Hero headline must use tight editorial tracking");
  assert.ok(heroBlock.includes("rounded-lg") && heroBlock.includes("Choose a plan"), "Primary CTA must be a crisp rounded-lg button");
  assert.ok(heroBlock.includes("How it works"), "Secondary CTA must include 'How it works'");
  assert.ok(heroBlock.includes("/images/hero-facility-light.jpg"), "Light Mode hero must render /images/hero-facility-light.jpg");
  assert.ok(heroBlock.includes("aspect-[16/11]") && heroBlock.includes("ring-1 ring-black/5"), "Light Mode photo frame must use aspect-[16/11] and ring-1 ring-black/5");

  // Single-row editorial proof strip (city-wide, no Mirpur 1 & 2 in hero)
  assert.ok(!heroBlock.includes("Mirpur 1 &amp; 2"), "Light hero proof strip must not include Mirpur 1 & 2");
  assert.ok(heroBlock.includes("24/7 Priority SLA"), "Light hero proof strip must show 24/7 Priority SLA");
  assert.ok(heroBlock.includes("7 Trades"), "Light hero proof strip must show 7 Trades");
  assert.ok(heroBlock.includes("Flat-Rate Billing"), "Light hero proof strip must show Flat-Rate Billing");
  assert.ok(
    heroBlock.includes("Verified electrical, HVAC, and security technicians across Dhaka."),
    "Light hero subtitle must use city-wide Dhaka phrasing"
  );
});

test("Dark Mode hero restores full-bleed looping video with bottom-left editorial anchor", () => {
  const landing = fs.readFileSync(path.join(root, "src/pages/LandingPage.tsx"), "utf8");
  const headerStart = landing.indexOf("<header");
  const headerEnd = landing.indexOf("</header>");
  assert.ok(headerStart !== -1 && headerEnd > headerStart, "LandingPage must contain <header>...</header>");
  const heroBlock = landing.slice(headerStart, headerEnd);

  assert.ok(heroBlock.includes("<video"), "Dark Mode hero must mount the looping <video> element");
  assert.ok(heroBlock.includes("/videos/hero-background.mp4"), "Dark Mode hero must restore original /videos/hero-background.mp4");
  assert.ok(heroBlock.includes('poster="/images/hero-video-poster.jpg"'), "Dark Mode video must include original poster");
  assert.ok(heroBlock.includes("hidden dark:flex items-end"), "Dark Mode hero must use bottom-left editorial anchor");
  assert.ok(heroBlock.includes("border-l border-white/15"), "Dark Mode hero must render architectural vertical left rail");
  assert.ok(heroBlock.includes("w-[2px] h-10 bg-emerald-400/90"), "Dark Mode left rail must include emerald accent bar");
  assert.ok(!heroBlock.includes("DHAKA DISPATCH"), "Dark Mode hero must not render DHAKA DISPATCH eyebrow");
  assert.ok(heroBlock.includes("Commercial Maintenance On Demand"), "Dark Mode hero must render executive headline");
  assert.ok(
    heroBlock.includes("Certified technicians across seven essential trades."),
    "Dark Mode hero must render single-line seven trades subtitle"
  );
  assert.ok(heroBlock.includes("Scroll to explore"), "Dark Mode hero must show understated bottom-right scroll indicator");
});

test("Hero V3 assets are valid (Light JPEG + Dark MP4) and unused files are removed", () => {
  assert.equal(
    fs.existsSync(path.join(root, "src/components/landing/LightHeroVisual.tsx")),
    false,
    "Coded browser mockup LightHeroVisual.tsx must stay deleted"
  );
  assert.equal(
    fs.existsSync(path.join(root, "public/images/hero-facility-dark.jpg")),
    false,
    "Unused hero-facility-dark.jpg must be removed after restoring Dark Mode video"
  );
  assert.ok(
    fs.existsSync(path.join(root, "public/videos/hero-background.mp4")),
    "Restored Dark Mode hero-background.mp4 must exist"
  );

  const landing = fs.readFileSync(path.join(root, "src/pages/LandingPage.tsx"), "utf8");
  assert.ok(!landing.includes("LightHeroVisual"), "LandingPage must not reference LightHeroVisual");

  const lightFull = path.join(root, "public/images/hero-facility-light.jpg");
  assert.ok(fs.existsSync(lightFull), "Missing Light Mode hero photograph");
  const buf = fs.readFileSync(lightFull);
  assert.ok(buf.length > 50_000, "hero-facility-light.jpg must be a real high-res image (>50KB)");
  assert.equal(buf[0], 0xff, "hero-facility-light.jpg must start with JPEG SOI marker");
  assert.equal(buf[1], 0xd8, "hero-facility-light.jpg must have JPEG SOI marker");
  assert.equal(buf[2], 0xff, "hero-facility-light.jpg must have JPEG marker prefix");
});

test("Hero V3 enforces Instrument Sans editorial typography, eager image loading, and zero neon glow", () => {
  const indexHtml = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const tailwindCfg = fs.readFileSync(path.join(root, "tailwind.config.js"), "utf8");
  const landing = fs.readFileSync(path.join(root, "src/pages/LandingPage.tsx"), "utf8");
  const headerStart = landing.indexOf("<header");
  const headerEnd = landing.indexOf("</header>");
  const heroBlock = landing.slice(headerStart, headerEnd);

  assert.ok(indexHtml.includes("Instrument+Sans:wght@400;500;600"), "index.html must load Instrument Sans 400/500/600 weights");
  assert.ok(tailwindCfg.includes("editorial:"), "tailwind.config.js must register editorial font family token");
  assert.ok(!heroBlock.includes("font-extrabold"), "Hero V3 must not use chunky font-extrabold");
  assert.ok(!heroBlock.includes("font-black"), "Hero V3 must not use chunky font-black");
  assert.ok(heroBlock.includes('loading="eager"'), "Light Mode hero photograph must set loading='eager'");
  assert.ok(heroBlock.includes('fetchPriority="high"'), "Light Mode hero photograph must set fetchPriority='high'");
  assert.ok(!heroBlock.includes("rgba(16,185,129"), "Hero CTAs must have zero neon emerald glow shadows");
  assert.ok(!heroBlock.includes("rgba(5,150,105"), "Hero CTAs must have zero neon green glow shadows");
});

test("Pricing cards use compact max-w-6xl grid, proportional sizing, and native hover lift", () => {
  const landing = fs.readFileSync(path.join(root, "src/pages/LandingPage.tsx"), "utf8");
  const pkgStart = landing.indexOf('id="packages"');
  const pkgEnd = landing.indexOf('id="hubs"');
  assert.ok(pkgStart !== -1 && pkgEnd > pkgStart, "LandingPage must contain #packages section");
  const pkgBlock = landing.slice(pkgStart, pkgEnd);

  assert.ok(pkgBlock.includes("COVERAGE PLANS"), "Plans section must render minimal COVERAGE PLANS eyebrow");
  assert.ok(pkgBlock.includes("Simple, transparent coverage"), "Plans section must render minimal headline");
  assert.ok(
    pkgBlock.includes("Pay per job or lock in monthly care across all 7 trades."),
    "Plans section must render concise single-line subtitle"
  );
  assert.ok(
    !pkgBlock.includes("Fair Billing &amp; Physical Arrival SLA"),
    "Plans section must not render duplicate Fair Billing & Physical Arrival SLA banner box"
  );
  assert.ok(pkgBlock.includes("max-w-6xl mx-auto"), "Plans section must use max-w-6xl editorial width");
  assert.ok(pkgBlock.includes("gap-4 lg:gap-5"), "Plans grid must use compact gap-4 lg:gap-5");
  assert.equal(
    (pkgBlock.match(/h-full p-5 rounded-2xl/g) || []).length,
    4,
    "All 4 pricing cards must use compact p-5 padding"
  );
  assert.equal(
    (pkgBlock.match(/text-2xl lg:text-\[28px\]/g) || []).length,
    4,
    "All 4 pricing cards must use proportional text-2xl lg:text-[28px] price scale"
  );
  assert.ok(
    (pkgBlock.match(/hover:-translate-y-1/g) || []).length >= 4,
    "All 4 pricing cards must share smooth hover:-translate-y-1 lift"
  );
});

test("FairBillingPolicy cards match native SpotlightCard system, plain-English copy, and hover animations", () => {
  const fairBilling = fs.readFileSync(
    path.join(root, "src/components/FairBillingPolicy.tsx"),
    "utf8"
  );
  const landing = fs.readFileSync(path.join(root, "src/pages/LandingPage.tsx"), "utf8");

  assert.ok(fairBilling.includes("HOW BILLING WORKS"), "FairBillingPolicy must show HOW BILLING WORKS eyebrow");
  assert.ok(fairBilling.includes("Simple, fair pricing"), "FairBillingPolicy must show Simple, fair pricing heading");
  assert.ok(fairBilling.includes("<SpotlightCard"), "FairBillingPolicy must use native SpotlightCard wrapper");
  assert.ok(fairBilling.includes("max-w-6xl mx-auto"), "FairBillingPolicy landing container must match max-w-6xl");
  assert.ok(fairBilling.includes("hover:-translate-y-1"), "FairBillingPolicy cards must use native hover:-translate-y-1 lift");
  assert.ok(fairBilling.includes("group-hover:bg-emerald-500"), "FairBillingPolicy icon box must animate on hover");
  assert.ok(fairBilling.includes("Fixed job prices"), "Must render Fixed job prices card title");
  assert.ok(fairBilling.includes("Upfront quote first"), "Must render Upfront quote first card title");
  assert.ok(fairBilling.includes("7-day free fix"), "Must render 7-day free fix card title");

  // 7 service cards must not repeat SLA badges or bottom capability pills
  assert.ok(!landing.includes("trade.slaBadge"), "7 service cards must not render repeated slaBadge pills");
  assert.ok(!landing.includes("trade.capabilities"), "7 service cards must not render redundant bottom capability pills");
});

test("Standard Rate Card renders interactive trade filter tabs, short labels, 3-column table, and flagship preview", () => {
  const fairBilling = fs.readFileSync(
    path.join(root, "src/components/FairBillingPolicy.tsx"),
    "utf8"
  );
  const pricing = fs.readFileSync(
    path.join(root, "src/config/coveragePricing.ts"),
    "utf8"
  );

  assert.ok(fairBilling.includes("max-w-5xl mx-auto"), "Rate card container must be constrained to max-w-5xl mx-auto");
  assert.ok(fairBilling.includes("RATE_CARD_TRADE_TABS"), "Rate card must render horizontal trade filter tabs");
  assert.ok(fairBilling.includes("selectFlagshipTasksPerTrade"), "Rate card All preview must select 1 flagship task per trade");
  assert.ok(fairBilling.includes("formatRateCardTaskTitle"), "Rate card must format task names into concise titles");
  assert.ok(fairBilling.includes("getTradeShortLabel"), "Rate card must render crisp short trade badges");
  assert.ok(fairBilling.includes('role="tablist"') && fairBilling.includes('role="tab"'), "Filter bar must use accessible tablist/tab roles");
  assert.ok(fairBilling.includes("View all ${tasks.length}") && fairBilling.includes("Show less"), "Footer must render View all / Show less toggle");

  for (const shortTab of ["All", "Electrical", "HVAC", "CCTV", "Network", "IT", "Plumbing", "Facility"]) {
    assert.ok(pricing.includes(`"${shortTab}"`), `coveragePricing.ts must export short rate card tab: ${shortTab}`);
  }
});
