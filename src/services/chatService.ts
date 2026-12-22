import api from "../api/axios";

export type ChatLang = "en" | "bn";

export interface ChatHistoryItem {
  role: "user" | "assistant";
  content: string;
}

export interface ChatRequestPayload {
  message: string;
  lang: ChatLang;
  language?: ChatLang;
  history: ChatHistoryItem[];
}

export interface ChatApiResponse {
  reply?: string;
  data?: {
    reply?: string;
  };
}

export const CHAT_REQUEST_TIMEOUT_MS = 25000;
export const CHAT_RETRY_DELAY_MS = 600;
export const CHAT_HISTORY_LIMIT = 10;

export type UiChatLanguage = "EN" | "BN";

export interface ChatTurnLike {
  sender: "assistant" | "user";
  text: string;
  isError?: boolean;
}

export function toChatLang(lang: UiChatLanguage): ChatLang {
  return lang === "BN" ? "bn" : "en";
}

/**
 * Builds the prior-conversation history array sent with the next `/chat` request.
 * Preserves all non-error turns across both EN and BN (including the latest assistant turn)
 * up to `limit` (default 10) turns.
 */
export function buildChatHistory(
  messages: readonly ChatTurnLike[],
  limit: number = CHAT_HISTORY_LIMIT
): ChatHistoryItem[] {
  return messages
    .filter((m) => !m.isError && m.text.trim().length > 0)
    .slice(-limit)
    .map((m) => ({
      role: m.sender === "user" ? "user" : "assistant",
      content: m.text,
    }));
}

const TRANSIENT_STATUS_CODES = new Set([502, 503, 504]);

/**
 * Returns true when an Axios/network error is transient and safe to auto-retry once
 * (network disconnect/timeout with no response, or 502/503/504 gateway errors).
 */
export function isTransientChatError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;

  const err = error as {
    code?: string;
    response?: { status?: number };
  };

  if (err.code === "ERR_CANCELED") {
    return false;
  }

  const status = err.response?.status;
  if (typeof status === "number") {
    return TRANSIENT_STATUS_CODES.has(status);
  }

  // No HTTP response received (network failure, cold-start reset, or timeout)
  return true;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export interface SendSupportChatOptions {
  timeoutMs?: number;
  retryDelayMs?: number;
  postFn?: (
    url: string,
    data: ChatRequestPayload,
    config: { timeout: number }
  ) => Promise<{ data: ChatApiResponse }>;
}

/**
 * Sends a support chat turn to `/chat` with a 25s timeout and 1 automatic retry
 * on transient network or 502/503/504 errors.
 */
export async function sendSupportChatMessage(
  payload: ChatRequestPayload,
  options: SendSupportChatOptions = {}
): Promise<{ data: ChatApiResponse }> {
  const timeoutMs = options.timeoutMs ?? CHAT_REQUEST_TIMEOUT_MS;
  const retryDelayMs = options.retryDelayMs ?? CHAT_RETRY_DELAY_MS;
  const postFn =
    options.postFn ??
    ((url: string, data: ChatRequestPayload, config: { timeout: number }) =>
      api.post<ChatApiResponse>(url, data, config));

  const normalizedPayload: ChatRequestPayload = {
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
      await delay(retryDelayMs);
    }

    return await postFn("/chat", normalizedPayload, { timeout: timeoutMs });
  }
}
