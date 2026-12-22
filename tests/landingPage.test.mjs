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
