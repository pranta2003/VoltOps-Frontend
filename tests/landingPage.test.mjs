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
});
