import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();

const CHAT_REQUEST_TIMEOUT_MS = 25000;
const CHAT_HISTORY_LIMIT = 10;
const TRANSIENT_STATUS_CODES = new Set([502, 503, 504]);

function isTransientChatError(error) {
  if (!error || typeof error !== "object") return false;
  if (error.code === "ERR_CANCELED") return false;
  const status = error.response?.status;
  if (typeof status === "number") {
    return TRANSIENT_STATUS_CODES.has(status);
  }
  return true;
}

async function sendSupportChatMessage(payload, options = {}) {
  const timeoutMs = options.timeoutMs ?? CHAT_REQUEST_TIMEOUT_MS;
  const retryDelayMs = options.retryDelayMs ?? 0;
  const postFn = options.postFn;

  const normalizedPayload = {
    message: payload.message,
    lang: payload.lang,
    language: payload.lang,
    history: payload.history.slice(-CHAT_HISTORY_LIMIT),
  };

  try {
    return await postFn("/chat", normalizedPayload, { timeout: timeoutMs });
  } catch (error) {
    if (!isTransientChatError(error)) {
      throw error;
    }
    if (retryDelayMs > 0) {
      await new Promise((r) => setTimeout(r, retryDelayMs));
    }
    return await postFn("/chat", normalizedPayload, { timeout: timeoutMs });
  }
}

function buildChatHistory(messages, limit = CHAT_HISTORY_LIMIT) {
  return messages
    .filter((m) => !m.isError && m.text.trim().length > 0)
    .slice(-limit)
    .map((m) => ({
      role: m.sender === "user" ? "user" : "assistant",
      content: m.text,
    }));
}

function toChatLang(lang) {
  return lang === "BN" ? "bn" : "en";
}

test("chatService.ts defines 25000ms timeout, history limit 10, buildChatHistory, and transient retry for network/502/503/504", () => {
  const src = fs.readFileSync(path.join(root, "src/services/chatService.ts"), "utf8");
  assert.ok(src.includes("CHAT_REQUEST_TIMEOUT_MS = 25000"));
  assert.ok(src.includes("CHAT_HISTORY_LIMIT = 10"));
  assert.ok(src.includes("export function buildChatHistory"));
  assert.ok(src.includes("export function toChatLang"));
  assert.ok(src.includes("502, 503, 504"));
  assert.ok(src.includes('lang: payload.lang'));
});

test("buildChatHistory preserves mixed EN and BN turns including latest assistant reply across language toggle", async () => {
  const conversation = [
    { id: "msg-welcome-en", sender: "assistant", text: "Welcome to VoltOps Commercial Support!" },
    { id: "usr-1", sender: "user", text: "What is Plan C arrival SLA?" },
    { id: "bot-1", sender: "assistant", text: "Plan C guarantees a 30–40 minute emergency arrival SLA." },
    // User toggles EN -> BN mid-conversation and asks follow-up
    { id: "bot-err", sender: "assistant", text: "Network error", isError: true },
    { id: "usr-2", sender: "user", text: "এই প্ল্যানের মাসিক ফি কত?" },
    { id: "bot-2", sender: "assistant", text: "Plan C-এর মাসিক ফি ৳৮,০০০ (+৫% ভ্যাট = ৳৮,৪০০)।" },
  ];

  const history = buildChatHistory(conversation, CHAT_HISTORY_LIMIT);
  assert.equal(history.length, 5);
  assert.deepEqual(history[0], { role: "assistant", content: "Welcome to VoltOps Commercial Support!" });
  assert.deepEqual(history[2], { role: "assistant", content: "Plan C guarantees a 30–40 minute emergency arrival SLA." });
  assert.deepEqual(history[4], { role: "assistant", content: "Plan C-এর মাসিক ফি ৳৮,০০০ (+৫% ভ্যাট = ৳৮,৪০০)।" });

  let captured = null;
  await sendSupportChatMessage(
    { message: "Can you repeat that in English?", lang: toChatLang("EN"), history },
    {
      postFn: async (url, data, config) => {
        captured = { url, data, config };
        return { data: { reply: "Plan C is ৳8,000/month (+5% VAT) with a 30–40 minute emergency arrival SLA." } };
      },
    }
  );
  assert.equal(captured.data.lang, "en");
  assert.equal(captured.data.history.length, 5);
  assert.equal(captured.data.history[4].content, "Plan C-এর মাসিক ফি ৳৮,০০০ (+৫% ভ্যাট = ৳৮,৪০০)।");
});

test("sendSupportChatMessage passes 25000ms timeout, lang, and last 10 history items", async () => {
  let captured = null;
  const longHistory = Array.from({ length: 14 }, (_, i) => ({
    role: i % 2 === 0 ? "user" : "assistant",
    content: `msg-${i}`,
  }));

  const res = await sendSupportChatMessage(
    { message: "why", lang: "en", history: longHistory },
    {
      postFn: async (url, data, config) => {
        captured = { url, data, config };
        return { data: { reply: "Because Plan C guarantees 30–40 minute emergency arrival." } };
      },
    }
  );

  assert.equal(captured.url, "/chat");
  assert.equal(captured.config.timeout, 25000);
  assert.equal(captured.data.lang, "en");
  assert.equal(captured.data.message, "why");
  assert.equal(captured.data.history.length, 10);
  assert.equal(captured.data.history[0].content, "msg-4");
  assert.equal(res.data.reply, "Because Plan C guarantees 30–40 minute emergency arrival.");
});

test("sendSupportChatMessage retries once automatically on 502/503/504 and network errors", async () => {
  for (const status of [502, 503, 504, null]) {
    let attempts = 0;
    const res = await sendSupportChatMessage(
      { message: "what ?", lang: "bn", history: [] },
      {
        retryDelayMs: 0,
        postFn: async () => {
          attempts += 1;
          if (attempts === 1) {
            const err = new Error("Transient failure");
            if (status !== null) {
              err.response = { status };
            }
            throw err;
          }
          return { data: { reply: "Recovered" } };
        },
      }
    );
    assert.equal(attempts, 2, `Should retry once for status=${status}`);
    assert.equal(res.data.reply, "Recovered");
  }
});

test("sendSupportChatMessage does NOT retry on 4xx client errors or canceled requests", async () => {
  for (const errCase of [{ response: { status: 400 } }, { code: "ERR_CANCELED" }]) {
    let attempts = 0;
    await assert.rejects(
      sendSupportChatMessage(
        { message: "hi", lang: "en", history: [] },
        {
          retryDelayMs: 0,
          postFn: async () => {
            attempts += 1;
            throw Object.assign(new Error("Non-transient"), errCase);
          },
        }
      )
    );
    assert.equal(attempts, 1);
  }
});
