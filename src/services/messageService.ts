// ============================================================================
// VoltOps Direct Messaging Service
// ============================================================================
// Integrates with /api/messages/* endpoints across all 4 portals while
// enforcing role-based contact visibility (RBAC) in the UI.
// ============================================================================

import api from "../api/axios";
import { Role } from "../types";
import { extractApiErrorMessage } from "../utils/apiError";
import {
  ALLOWED_MESSAGE_RECIPIENT_ROLES,
  isRoleAllowedToMessage,
  filterAllowedMessageContacts,
  formatMessageRoleLabel,
  getMessagesRouteForRole,
} from "../utils/messageRbac";

export {
  ALLOWED_MESSAGE_RECIPIENT_ROLES,
  isRoleAllowedToMessage,
  filterAllowedMessageContacts,
  formatMessageRoleLabel,
  getMessagesRouteForRole,
};

export interface MessageContact {
  id: string;
  name: string;
  role: Role;
  email?: string;
  company?: string;
  hub?: string;
  avatarUrl?: string;
}

export interface DirectMessage {
  id: string;
  senderId: string;
  recipientId: string;
  body: string;
  referenceCode?: string;
  read: boolean;
  createdAt: string;
  sender?: Partial<MessageContact>;
  recipient?: Partial<MessageContact>;
}

export interface MessageConversation {
  userId: string;
  user: MessageContact;
  lastMessage?: {
    id: string;
    body: string;
    createdAt: string;
    senderId: string;
    referenceCode?: string;
  };
  unreadCount: number;
}

export interface SendMessageInput {
  recipientId: string;
  body: string;
  referenceCode?: string;
}

export const MESSAGES_UPDATED_EVENT = "voltops:messages-updated";
const STORAGE_MESSAGES_KEY = "voltops_direct_messages_v1";

function isLocalPreviewSession(): boolean {
  if (typeof window === "undefined") return false;
  return Boolean(
    window.sessionStorage?.getItem("voltops_preview_user") ||
      window.sessionStorage?.getItem("voltops_preview_role") ||
      !window.localStorage?.getItem("voltops_token")
  );
}

function isNetworkOrUnmountedError(err: any): boolean {
  if (!err?.response || err?.code === "ERR_NETWORK") return true;
  const status = err?.response?.status;
  const msg = String(err?.response?.data?.message || "").toLowerCase();
  return status === 404 && (msg === "route not found" || msg.includes("cannot get") || msg.includes("cannot post"));
}

function normalizeContact(raw: any): MessageContact {
  return {
    id: String(raw?.id ?? raw?.userId ?? ""),
    name: String(raw?.name ?? raw?.fullName ?? "User"),
    role: String(raw?.role ?? "DISPATCHER").toUpperCase() as Role,
    email: raw?.email ?? undefined,
    company: raw?.company ?? raw?.companyName ?? undefined,
    hub: raw?.hub ?? raw?.branch ?? raw?.zone ?? undefined,
    avatarUrl: raw?.avatarUrl ?? undefined,
  };
}

function normalizeMessage(raw: any): DirectMessage {
  return {
    id: String(raw?.id ?? `msg-${Date.now()}`),
    senderId: String(raw?.senderId ?? raw?.sender?.id ?? ""),
    recipientId: String(raw?.recipientId ?? raw?.receiverId ?? raw?.recipient?.id ?? ""),
    body: String(raw?.body ?? raw?.content ?? raw?.message ?? raw?.text ?? ""),
    referenceCode: raw?.referenceCode ?? raw?.ref ?? raw?.workOrderRef ?? raw?.ticketRef ?? undefined,
    read: Boolean(raw?.read ?? raw?.isRead ?? false),
    createdAt: raw?.createdAt ?? raw?.sentAt ?? raw?.timestamp ?? new Date().toISOString(),
    sender: raw?.sender ? normalizeContact(raw.sender) : undefined,
    recipient: raw?.recipient ? normalizeContact(raw.recipient) : undefined,
  };
}

function normalizeConversation(raw: any): MessageConversation {
  const userObj = raw?.user ?? raw?.peer ?? raw?.contact ?? raw?.otherUser ?? raw;
  const contact = normalizeContact({
    ...userObj,
    id: raw?.userId ?? userObj?.id ?? raw?.peerId,
  });
  const lastRaw = raw?.lastMessage ?? raw?.latestMessage ?? null;
  return {
    userId: contact.id,
    user: contact,
    lastMessage: lastRaw
      ? {
          id: String(lastRaw.id ?? ""),
          body: String(lastRaw.body ?? lastRaw.content ?? lastRaw.message ?? ""),
          createdAt: lastRaw.createdAt ?? lastRaw.sentAt ?? new Date().toISOString(),
          senderId: String(lastRaw.senderId ?? ""),
          referenceCode: lastRaw.referenceCode ?? lastRaw.ref ?? undefined,
        }
      : undefined,
    unreadCount: Number(raw?.unreadCount ?? raw?.unread ?? 0),
  };
}

function unwrapList(payload: any): any[] {
  if (Array.isArray(payload)) return payload;
  if (payload && typeof payload === "object") {
    if (Array.isArray(payload.data)) return payload.data;
    if (Array.isArray(payload.contacts)) return payload.contacts;
    if (Array.isArray(payload.conversations)) return payload.conversations;
    if (Array.isArray(payload.messages)) return payload.messages;
    if (Array.isArray(payload.items)) return payload.items;
  }
  return [];
}

const PREVIEW_CONTACTS: MessageContact[] = [
  {
    id: "usr-preview-dispatcher",
    name: "Rafiq Dispatcher",
    role: "DISPATCHER",
    email: "dispatcher@voltops.com",
    hub: "EPZ Industrial Core",
  },
  {
    id: "usr-preview-admin",
    name: "Pranta Admin",
    role: "ADMIN",
    email: "admin@voltops.com",
    hub: "VoltOps Central",
  },
  {
    id: "tech-01",
    name: "Kamrul Islam",
    role: "TECHNICIAN",
    email: "kamrul.tech@voltops.internal",
    hub: "EPZ Industrial Core",
  },
  {
    id: "cust-epz-01",
    name: "Apex Facility Manager",
    role: "CUSTOMER",
    email: "facility@apexmills.com",
    company: "Apex Spinning & Weaving Mills, Savar",
  },
];

function loadPreviewMessages(): DirectMessage[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_MESSAGES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return [];
}

function savePreviewMessages(items: DirectMessage[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_MESSAGES_KEY, JSON.stringify(items));
  } catch {
    // ignore
  }
}

function getCurrentPreviewUserId(): string {
  if (typeof window === "undefined") return "usr-preview";
  try {
    const previewStr = window.sessionStorage.getItem("voltops_preview_user");
    if (previewStr) return JSON.parse(previewStr)?.id || "usr-preview";
    const userStr = window.localStorage.getItem("voltops_user");
    if (userStr) return JSON.parse(userStr)?.id || "usr-preview";
  } catch {
    // ignore
  }
  return "usr-preview";
}

function emitMessagesUpdated(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(MESSAGES_UPDATED_EVENT));
  }
}

export const messageService = {
  async getContacts(currentUserRole?: Role | null, currentUserId?: string | null): Promise<MessageContact[]> {
    if (!isLocalPreviewSession()) {
      try {
        const res = await api.get("/messages/contacts");
        const list = unwrapList(res.data).map(normalizeContact).filter((c) => c.id);
        return currentUserRole ? filterAllowedMessageContacts(currentUserRole, list, currentUserId) : list;
      } catch (err: any) {
        if (!isNetworkOrUnmountedError(err)) {
          throw new Error(extractApiErrorMessage(err, "Failed to load contacts."));
        }
      }
    }

    return currentUserRole
      ? filterAllowedMessageContacts(currentUserRole, PREVIEW_CONTACTS, currentUserId)
      : PREVIEW_CONTACTS;
  },

  async getConversations(): Promise<MessageConversation[]> {
    if (!isLocalPreviewSession()) {
      try {
        const res = await api.get("/messages/conversations");
        return unwrapList(res.data).map(normalizeConversation).filter((c) => c.userId);
      } catch (err: any) {
        if (!isNetworkOrUnmountedError(err)) {
          throw new Error(extractApiErrorMessage(err, "Failed to load conversations."));
        }
      }
    }

    const meId = getCurrentPreviewUserId();
    const msgs = loadPreviewMessages();
    const map = new Map<string, MessageConversation>();
    for (const m of msgs) {
      if (m.senderId !== meId && m.recipientId !== meId) continue;
      const peerId = m.senderId === meId ? m.recipientId : m.senderId;
      const contact = PREVIEW_CONTACTS.find((c) => c.id === peerId) || {
        id: peerId,
        name: peerId,
        role: "DISPATCHER" as Role,
      };
      const existing = map.get(peerId);
      const isUnread = !m.read && m.recipientId === meId;
      if (!existing) {
        map.set(peerId, {
          userId: peerId,
          user: contact,
          lastMessage: {
            id: m.id,
            body: m.body,
            createdAt: m.createdAt,
            senderId: m.senderId,
            referenceCode: m.referenceCode,
          },
          unreadCount: isUnread ? 1 : 0,
        });
      } else {
        if (new Date(m.createdAt).getTime() >= new Date(existing.lastMessage?.createdAt || 0).getTime()) {
          existing.lastMessage = {
            id: m.id,
            body: m.body,
            createdAt: m.createdAt,
            senderId: m.senderId,
            referenceCode: m.referenceCode,
          };
        }
        if (isUnread) existing.unreadCount += 1;
      }
    }
    return Array.from(map.values()).sort(
      (a, b) =>
        new Date(b.lastMessage?.createdAt || 0).getTime() -
        new Date(a.lastMessage?.createdAt || 0).getTime()
    );
  },

  async getThread(userId: string): Promise<DirectMessage[]> {
    if (!userId) return [];
    if (!isLocalPreviewSession()) {
      try {
        const res = await api.get(`/messages/with/${encodeURIComponent(userId)}`);
        return unwrapList(res.data).map(normalizeMessage);
      } catch (err: any) {
        if (!isNetworkOrUnmountedError(err)) {
          throw new Error(extractApiErrorMessage(err, "Failed to load message thread."));
        }
      }
    }

    const meId = getCurrentPreviewUserId();
    return loadPreviewMessages()
      .filter(
        (m) =>
          (m.senderId === meId && m.recipientId === userId) ||
          (m.senderId === userId && m.recipientId === meId)
      )
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  },

  async sendMessage(input: SendMessageInput): Promise<DirectMessage> {
    const trimmedBody = input.body.trim();
    if (!trimmedBody) {
      throw new Error("Message cannot be empty.");
    }
    if (!input.recipientId) {
      throw new Error("Recipient is required.");
    }

    if (!isLocalPreviewSession()) {
      try {
        const payload: Record<string, any> = {
          recipientId: input.recipientId,
          receiverId: input.recipientId,
          content: trimmedBody,
          body: trimmedBody,
        };
        if (input.referenceCode?.trim()) {
          payload.referenceCode = input.referenceCode.trim();
          payload.ref = input.referenceCode.trim();
        }
        const res = await api.post("/messages", payload);
        const created = res.data?.data ?? res.data?.message ?? res.data;
        emitMessagesUpdated();
        return normalizeMessage(created);
      } catch (err: any) {
        if (!isNetworkOrUnmountedError(err)) {
          throw new Error(extractApiErrorMessage(err, "Failed to send message."));
        }
      }
    }

    const meId = getCurrentPreviewUserId();
    const newMsg: DirectMessage = {
      id: `msg-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      senderId: meId,
      recipientId: input.recipientId,
      body: trimmedBody,
      referenceCode: input.referenceCode?.trim() || undefined,
      read: true,
      createdAt: new Date().toISOString(),
    };
    const all = loadPreviewMessages();
    all.push(newMsg);
    savePreviewMessages(all);
    emitMessagesUpdated();
    return newMsg;
  },

  async getUnreadCount(): Promise<number> {
    if (!isLocalPreviewSession()) {
      try {
        const res = await api.get("/messages/unread-count");
        const count =
          res.data?.count ??
          res.data?.unreadCount ??
          res.data?.data?.count ??
          res.data?.data?.unreadCount ??
          0;
        return Number(count) || 0;
      } catch {
        return 0;
      }
    }

    const meId = getCurrentPreviewUserId();
    return loadPreviewMessages().filter((m) => m.recipientId === meId && !m.read).length;
  },

  async markThreadRead(userId: string): Promise<void> {
    if (!userId) return;
    if (!isLocalPreviewSession()) {
      try {
        await api.patch(`/messages/read/${encodeURIComponent(userId)}`);
        emitMessagesUpdated();
        return;
      } catch (err: any) {
        const status = err?.response?.status;
        if (status === 404 || status === 405) {
          try {
            await api.post(`/messages/read/${encodeURIComponent(userId)}`);
            emitMessagesUpdated();
            return;
          } catch {
            // ignore
          }
        }
        return;
      }
    }

    const meId = getCurrentPreviewUserId();
    const all = loadPreviewMessages();
    let changed = false;
    for (const m of all) {
      if (m.senderId === userId && m.recipientId === meId && !m.read) {
        m.read = true;
        changed = true;
      }
    }
    if (changed) {
      savePreviewMessages(all);
      emitMessagesUpdated();
    }
  },
};
