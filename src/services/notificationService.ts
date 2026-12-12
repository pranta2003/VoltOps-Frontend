// ============================================================================
// VoltOps Unified Notification & Customer Feedback Service
// ============================================================================
// Serves all four portals: CUSTOMER, DISPATCHER, TECHNICIAN, ADMIN.
// Backed by operationalStore / localStorage persistence.
// ============================================================================

import api from "../api/axios";
import { Role } from "../types";
import { AppNotification, CustomerFeedback } from "../types/notification";
import { operationalStore } from "./operationalStore";

export const INITIAL_NOTIFICATIONS: AppNotification[] = [];

const READ_STORAGE_PREFIX = "voltops_read_notifs_";

function getReadIds(userId?: string): Set<string> {
  try {
    const raw = localStorage.getItem(`${READ_STORAGE_PREFIX}${userId || "anon"}`);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed) : new Set();
  } catch {
    return new Set();
  }
}

function saveReadIds(userId: string | undefined, ids: Set<string>) {
  try {
    localStorage.setItem(`${READ_STORAGE_PREFIX}${userId || "anon"}`, JSON.stringify(Array.from(ids)));
  } catch {
    // Ignore storage quota errors
  }
}

const STORAGE_NOTIFS_KEY = "voltops_notifications_v1";
const STORAGE_FEEDBACK_KEY = "voltops_customer_feedback_v1";

function loadNotifications(): AppNotification[] {
  try {
    const raw = localStorage.getItem(STORAGE_NOTIFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // fallback
  }
  return [...INITIAL_NOTIFICATIONS];
}

function saveNotifications(notifs: AppNotification[]): void {
  try {
    localStorage.setItem(STORAGE_NOTIFS_KEY, JSON.stringify(notifs));
  } catch {
    // ignore
  }
}

function loadFeedbacks(): Record<string, CustomerFeedback> {
  try {
    const raw = localStorage.getItem(STORAGE_FEEDBACK_KEY);
    if (raw) {
      return JSON.parse(raw);
    }
  } catch {
    // ignore
  }
  return {};
}

function saveFeedbacks(feedbacks: Record<string, CustomerFeedback>): void {
  try {
    localStorage.setItem(STORAGE_FEEDBACK_KEY, JSON.stringify(feedbacks));
  } catch {
    // ignore
  }
}

export const notificationService = {
  getNotifications(role: Role, userId?: string): AppNotification[] {
    const all = loadNotifications();
    return all.filter((n) => {
      if (n.role !== role) return false;
      if (role === "CUSTOMER" && userId && n.userId) {
        return n.userId === userId || n.userId === "cust-epz-01";
      }
      return true;
    });
  },

  async fetchNotifications(role: Role, userId?: string): Promise<AppNotification[]> {
    try {
      const res = await api.get("/notifications");
      const raw = res.data?.data ?? res.data?.notifications ?? [];
      if (!Array.isArray(raw)) return [];
      const readIds = getReadIds(userId);
      return raw.map((n: any) => ({
        id: String(n.id),
        role: (n.role || role) as Role,
        userId: n.userId || userId,
        title: n.title || "Notification",
        message: n.message || "",
        timestamp: n.timestamp || n.createdAt || new Date().toISOString(),
        read: Boolean(n.read) || readIds.has(String(n.id)),
        type: (n.type || "info") as AppNotification["type"],
        link: n.link,
        actionLabel: n.actionLabel,
      }));
    } catch {
      return [];
    }
  },

  getUnreadCount(role: Role, userId?: string): number {
    return this.getNotifications(role, userId).filter((n) => !n.read).length;
  },

  markAsRead(notificationId: string, userId?: string): void {
    const readIds = getReadIds(userId);
    readIds.add(notificationId);
    saveReadIds(userId, readIds);

    const all = loadNotifications();
    const target = all.find((n) => n.id === notificationId);
    if (target) {
      target.read = true;
      saveNotifications(all);
    }
  },

  markAllAsRead(role: Role, userId?: string, ids?: string[]): void {
    if (ids && ids.length > 0) {
      const readIds = getReadIds(userId);
      ids.forEach((id) => readIds.add(id));
      saveReadIds(userId, readIds);
    }

    const all = loadNotifications();
    for (const n of all) {
      if (n.role === role) {
        if (role === "CUSTOMER" && userId && n.userId && n.userId !== userId && n.userId !== "cust-epz-01") {
          continue;
        }
        n.read = true;
      }
    }
    saveNotifications(all);
  },

  addNotification(notification: Omit<AppNotification, "id" | "timestamp" | "read">): AppNotification {
    const all = loadNotifications();
    const newNotif: AppNotification = {
      ...notification,
      id: `notif-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: new Date().toISOString(),
      read: false,
    };
    all.unshift(newNotif);
    saveNotifications(all);
    return newNotif;
  },

  // Customer Feedback API
  submitFeedback(feedback: CustomerFeedback): void {
    const feedbacks = loadFeedbacks();
    feedbacks[feedback.workOrderId] = feedback;
    saveFeedbacks(feedbacks);

    // Also notify Dispatcher of feedback received
    this.addNotification({
      role: "DISPATCHER",
      title: "Customer Rating Submitted",
      message: `${feedback.customerName || "Customer"} submitted a ${feedback.rating}★ rating for Work Order ${feedback.workOrderId}${feedback.comment ? `: "${feedback.comment}"` : "."}`,
      type: "success",
      link: "/dispatcher/work-orders",
    });
  },

  hasProvidedFeedback(workOrderId: string): boolean {
    const feedbacks = loadFeedbacks();
    return Boolean(feedbacks[workOrderId]);
  },

  getFeedback(workOrderId: string): CustomerFeedback | null {
    const feedbacks = loadFeedbacks();
    return feedbacks[workOrderId] || null;
  },
};
