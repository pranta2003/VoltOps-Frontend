// ============================================================================
// VoltOps Unified Notification & Customer Feedback Service
// ============================================================================
// Serves all four portals: CUSTOMER, DISPATCHER, TECHNICIAN, ADMIN.
// Backed by operationalStore / localStorage persistence.
// ============================================================================

import api from "../api/axios";
import { Role } from "../types";
import { AppNotification, CustomerFeedback } from "../types/notification";

export const INITIAL_NOTIFICATIONS: AppNotification[] = [];

const VALID_ROUTE_SET = new Set([
  "/admin",
  "/admin/users",
  "/admin/technicians",
  "/admin/dispatchers",
  "/admin/audit",
  "/admin/reports",
  "/admin/messages",
  "/dispatcher",
  "/dispatcher/requests",
  "/dispatcher/work-orders",
  "/dispatcher/technicians",
  "/dispatcher/schedule",
  "/dispatcher/audit",
  "/dispatcher/leave",
  "/dispatcher/messages",
  "/technician",
  "/technician/jobs",
  "/technician/skills",
  "/technician/leave",
  "/technician/messages",
  "/customer",
  "/customer/new-request",
  "/customer/history",
  "/customer/assets",
  "/customer/invoices",
  "/customer/messages",
  "/checkout",
]);

function roleDefaultRoute(role: Role): string {
  switch (role) {
    case "ADMIN":
      return "/admin";
    case "DISPATCHER":
      return "/dispatcher";
    case "TECHNICIAN":
      return "/technician";
    case "CUSTOMER":
    default:
      return "/customer";
  }
}

export function resolveNotificationRoute(
  rawLink: string | undefined | null,
  rawType: string | undefined | null,
  role: Role,
  senderId?: string | null
): string {
  const link = (rawLink || "").trim();
  const type = (rawType || "").toUpperCase();

  if (type === "MESSAGE_RECEIVED") {
    const baseMessagesPath = `/${role.toLowerCase()}/messages`;
    if (senderId && senderId.trim()) {
      return `${baseMessagesPath}?with=${encodeURIComponent(senderId.trim())}`;
    }
    if (link && link.includes("/messages")) {
      const qsIndex = link.indexOf("?");
      return qsIndex >= 0 ? `${baseMessagesPath}${link.slice(qsIndex)}` : baseMessagesPath;
    }
    return baseMessagesPath;
  }

  if (link) {
    const cleanPath = link.split("?")[0].replace(/\/+$/, "") || "/";
    if (cleanPath === "/admin/verifications") {
      return role === "ADMIN" ? "/admin/technicians" : roleDefaultRoute(role);
    }
    if (cleanPath.startsWith("/work-orders")) {
      if (role === "DISPATCHER") return "/dispatcher/work-orders";
      if (role === "TECHNICIAN") return "/technician/jobs";
      if (role === "ADMIN") return "/admin/audit";
      return "/customer";
    }
    if (VALID_ROUTE_SET.has(cleanPath)) {
      return link;
    }
  }

  switch (type) {
    case "SERVICE_REQUEST_NEW":
      return "/dispatcher/requests";
    case "LEAVE_REQUEST_SUBMITTED":
      return "/dispatcher/leave";
    case "LEAVE_REQUEST_ESCALATED":
      return role === "ADMIN" ? "/admin" : "/dispatcher/leave";
    case "LEAVE_APPROVED":
    case "LEAVE_REJECTED":
      return "/technician/leave";
    case "STAFF_REPORT_SUBMITTED":
    case "TECHNICIAN_REPORT_SUBMITTED":
      return role === "ADMIN" ? "/admin/reports" : "/dispatcher";
    case "EXTRA_PARTS_SUBMITTED":
    case "COMPLETION_REPORT_SUBMITTED":
    case "COMPLETION_AWAITING_APPROVAL":
      return "/dispatcher/work-orders";
    case "EXTRA_PARTS_BILLED":
    case "INVOICE_READY":
      return "/customer/invoices";
    case "VERIFICATION_NEEDED":
    case "CREDENTIAL_EXPIRING":
      return role === "ADMIN" ? "/admin/technicians" : "/technician/skills";
    case "VERIFICATION_STATUS_CHANGED":
      return "/technician/skills";
    case "WORK_ORDER_ASSIGNED":
    case "WORK_ORDER_REASSIGNED":
    case "WORK_ORDER_PRIORITY_CHANGED":
    case "EXTRA_PARTS_APPROVED":
    case "EXTRA_PARTS_REJECTED":
    case "COMPLETION_APPROVED":
    case "COMPLETION_REJECTED":
      return role === "TECHNICIAN" ? "/technician/jobs" : roleDefaultRoute(role);
    case "SLA_BREACH":
    case "PAYMENT_ANOMALY":
      return role === "ADMIN" ? "/admin/audit" : "/dispatcher/work-orders";
    case "SLA_WARNING":
    case "URGENT_ESCALATION":
      return "/dispatcher/work-orders";
    default:
      return roleDefaultRoute(role);
  }
}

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
      return raw.map((n: any) => {
        const senderId =
          n.senderId ??
          n.fromUserId ??
          n.metadata?.senderId ??
          n.data?.senderId ??
          undefined;
        return {
          id: String(n.id),
          role: (n.role || role) as Role,
          userId: n.userId || userId,
          senderId: senderId ? String(senderId) : undefined,
          title: n.title || "Notification",
          message: n.message || "",
          timestamp: n.timestamp || n.createdAt || new Date().toISOString(),
          read: Boolean(n.read) || readIds.has(String(n.id)),
          type: (n.type || "info") as AppNotification["type"],
          link: resolveNotificationRoute(n.link, n.type, role, senderId),
          actionLabel: n.actionLabel,
        };
      });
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

    if (notificationId && !notificationId.startsWith("notif-")) {
      api.patch(`/notifications/${encodeURIComponent(notificationId)}/read`).catch(() => {});
    }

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

    api.post("/notifications/read-all").catch(() => {});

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
