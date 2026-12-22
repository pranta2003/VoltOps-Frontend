import { useState, useRef, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { notificationService, resolveNotificationRoute } from "../services/notificationService";
import { AppNotification } from "../types/notification";
import {
  BellIcon,
  CheckCircleIcon,
  AlertTriangleIcon,
  ClockIcon,
  WrenchIcon,
  XIcon,
  MessageSquareIcon,
} from "./Icons";

export function NotificationCenter() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const role = user?.role || "CUSTOMER";
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const refreshNotifs = () => {
    notificationService
      .fetchNotifications(role, user?.id)
      .then((items) => setNotifications(items))
      .catch(() => setNotifications([]));
  };

  // Fetch notifications on mount, role/user change, panel open, and every 30s
  useEffect(() => {
    refreshNotifs();
    const interval = setInterval(refreshNotifs, 30000);
    return () => clearInterval(interval);
  }, [role, user?.id, isOpen]);

  // Click outside to close
  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        panelRef.current &&
        !panelRef.current.contains(e.target as Node) &&
        triggerRef.current &&
        !triggerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  const handleItemClick = (n: AppNotification) => {
    notificationService.markAsRead(n.id, user?.id);
    setNotifications((prev) => prev.map((item) => (item.id === n.id ? { ...item, read: true } : item)));
    setIsOpen(false);
    const targetRoute = resolveNotificationRoute(n.link, n.type, role, n.senderId);
    if (targetRoute) {
      navigate(targetRoute);
    }
  };

  const handleMarkAllRead = () => {
    notificationService.markAllAsRead(role, user?.id, notifications.map((n) => n.id));
    setNotifications((prev) => prev.map((item) => ({ ...item, read: true })));
  };

  const formatTimestamp = (iso: string) => {
    try {
      const date = new Date(iso);
      const diffMs = Date.now() - date.getTime();
      const diffMin = Math.floor(diffMs / 60000);
      if (diffMin < 2) return "Just now";
      if (diffMin < 60) return `${diffMin}m ago`;
      const diffHours = Math.floor(diffMin / 60);
      if (diffHours < 24) return `${diffHours}h ago`;
      return date.toLocaleDateString("en-BD", { month: "short", day: "numeric" });
    } catch {
      return "Recent";
    }
  };

  const getTypeMeta = (type: AppNotification["type"]) => {
    const normalized = String(type || "info").toUpperCase();
    if (
      normalized === "SUCCESS" ||
      normalized === "WORK_ORDER_COMPLETED" ||
      normalized === "LEAVE_APPROVED" ||
      normalized === "EXTRA_PARTS_APPROVED" ||
      normalized === "COMPLETION_APPROVED" ||
      normalized === "VERIFICATION_STATUS_CHANGED"
    ) {
      return {
        icon: <CheckCircleIcon size={14} className="text-emerald-500 shrink-0 mt-0.5" />,
        badge: normalized === "SUCCESS" ? null : normalized.replace(/_/g, " "),
        badgeClass: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
      };
    }
    if (
      normalized === "WARNING" ||
      normalized === "CREDENTIAL_EXPIRING" ||
      normalized === "SLA_WARNING" ||
      normalized === "LEAVE_REQUEST_SUBMITTED" ||
      normalized === "LEAVE_REQUEST_ESCALATED" ||
      normalized === "VERIFICATION_NEEDED" ||
      normalized === "EXTRA_PARTS_SUBMITTED" ||
      normalized === "COMPLETION_AWAITING_APPROVAL"
    ) {
      return {
        icon: <ClockIcon size={14} className="text-amber-500 shrink-0 mt-0.5" />,
        badge: normalized === "WARNING" ? null : normalized.replace(/_/g, " "),
        badgeClass: "bg-amber-500/10 text-amber-700 dark:text-amber-300",
      };
    }
    if (
      normalized === "ALERT" ||
      normalized === "SLA_BREACH" ||
      normalized === "PAYMENT_ANOMALY" ||
      normalized === "URGENT_ESCALATION" ||
      normalized === "STAFF_REPORT_SUBMITTED" ||
      normalized === "TECHNICIAN_REPORT_SUBMITTED" ||
      normalized === "LEAVE_REJECTED" ||
      normalized === "EXTRA_PARTS_REJECTED" ||
      normalized === "COMPLETION_REJECTED" ||
      normalized === "WORK_ORDER_CANCELLED"
    ) {
      return {
        icon: <AlertTriangleIcon size={14} className="text-rose-500 shrink-0 mt-0.5" />,
        badge: normalized === "ALERT" ? null : normalized.replace(/_/g, " "),
        badgeClass: "bg-rose-500/10 text-rose-700 dark:text-rose-300",
      };
    }
    if (normalized === "MESSAGE_RECEIVED") {
      return {
        icon: <MessageSquareIcon size={14} className="text-emerald-500 shrink-0 mt-0.5" />,
        badge: "NEW MESSAGE",
        badgeClass: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
      };
    }
    return {
      icon: <WrenchIcon size={14} className="text-blue-500 shrink-0 mt-0.5" />,
      badge: normalized === "INFO" ? null : normalized.replace(/_/g, " "),
      badgeClass: "bg-blue-500/10 text-blue-700 dark:text-blue-300",
    };
  };

  return (
    <div className="relative">
      {/* Bell Trigger Button */}
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-label={`Notifications ${unreadCount > 0 ? `(${unreadCount} unread)` : ""}`}
        aria-expanded={isOpen}
        title="Notifications"
        className="relative p-2 rounded-xl border border-[var(--border)] bg-[var(--bg-surface-2)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-all flex items-center justify-center shrink-0 active:scale-95"
      >
        <BellIcon size={15} />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] px-1 items-center justify-center rounded-full bg-[#10b981] text-[10px] font-bold text-[#06090e] shadow-sm animate-fade-in">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {/* Popover Dropdown Panel */}
      {isOpen && (
        <div
          ref={panelRef}
          role="region"
          aria-label="Notifications Panel"
          className="absolute right-0 mt-2 w-[calc(100vw-2rem)] sm:w-96 max-w-[400px] rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-slate-900 shadow-2xl z-[9999] overflow-hidden animate-fade-in text-[var(--text-primary)]"
        >
          {/* Header */}
          <div className="px-4 py-3 border-b border-[var(--border)] flex items-center justify-between bg-[var(--bg-surface-2)]/50">
            <div className="flex items-center gap-2">
              <span className="font-heading font-bold text-xs">Notifications</span>
              {unreadCount > 0 && (
                <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
                  {unreadCount} unread
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400 hover:underline"
                >
                  Mark all as read
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="text-[var(--text-muted)] hover:text-[var(--text-primary)] p-0.5 rounded-md"
                aria-label="Close notifications"
              >
                <XIcon size={13} />
              </button>
            </div>
          </div>

          {/* List of Notifications */}
          <div className="max-h-[360px] overflow-y-auto divide-y divide-[var(--border)]">
            {notifications.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <CheckCircleIcon size={24} className="mx-auto text-emerald-500/80" />
                <p className="text-xs font-semibold text-[var(--text-primary)]">You're all caught up</p>
                <p className="text-[11px] text-[var(--text-muted)]">No new notifications for your role.</p>
              </div>
            ) : (
              notifications.map((n) => {
                const typeMeta = getTypeMeta(n.type);
                return (
                  <div
                    key={n.id}
                    onClick={() => handleItemClick(n)}
                    className={`p-3.5 flex items-start gap-3 transition-colors cursor-pointer hover:bg-[var(--bg-surface-2)] ${
                      !n.read ? "bg-emerald-500/[0.04]" : ""
                    }`}
                  >
                    {typeMeta.icon}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2 mb-0.5">
                        <span
                          className={`text-xs line-clamp-2 leading-snug break-words ${
                            !n.read ? "font-bold text-[var(--text-primary)]" : "font-medium text-[var(--text-secondary)]"
                          }`}
                        >
                          {n.title}
                        </span>
                        {!n.read && (
                          <span className="w-2 h-2 rounded-full bg-[#10b981] shrink-0 mt-1" />
                        )}
                      </div>
                      <p className="text-[11px] text-[var(--text-muted)] line-clamp-3 leading-relaxed break-words">
                        {n.message}
                      </p>
                      <div className="flex items-center justify-between gap-2 mt-1.5 text-[10px] text-[var(--text-muted)]">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="shrink-0">{formatTimestamp(n.timestamp)}</span>
                          {typeMeta.badge && (
                            <span
                              className={`px-1.5 py-0.5 rounded font-semibold uppercase tracking-wide text-[9px] truncate ${typeMeta.badgeClass}`}
                            >
                              {typeMeta.badge}
                            </span>
                          )}
                        </div>
                        {n.actionLabel && (
                          <span className="font-semibold text-[#10b981] hover:underline shrink-0">
                            {n.actionLabel} &rarr;
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
