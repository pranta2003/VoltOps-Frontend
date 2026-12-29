import { ReactNode, useState, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { ThemeToggle } from "./ThemeToggle";
import { NotificationCenter } from "./NotificationCenter";
import { ReportIssueModal } from "./ReportIssueModal";
import { messageService, MESSAGES_UPDATED_EVENT } from "../services/messageService";
import {
  BuildingIcon,
  RadioIcon,
  WrenchIcon,
  ShieldCheckIcon,
  SettingsIcon,
  ClockIcon,
  CheckCircleIcon,
  AlertTriangleIcon,
  MenuIcon,
  XIcon,
  ZapIcon,
  MessageSquareIcon,
  MapPinIcon,
} from "./Icons";

interface LayoutProps {
  children: ReactNode;
  title: string;
  subtitle?: string;
  action?: ReactNode;
}

export function Layout({ children, title, subtitle, action }: LayoutProps) {
  const { user, logout, isPreview, exitPreview } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [unreadMessagesCount, setUnreadMessagesCount] = useState(0);

  async function handleSignOut() {
    await logout();
    navigate("/login", { replace: true });
  }

  // Close mobile drawer on route change
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  // Close mobile drawer on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Poll unread direct messages count while tab is visible + listen to updates
  useEffect(() => {
    if (!user?.id) {
      setUnreadMessagesCount(0);
      return;
    }

    let cancelled = false;
    const refreshUnread = () => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      messageService
        .getUnreadCount()
        .then((count) => {
          if (!cancelled) setUnreadMessagesCount(count);
        })
        .catch(() => {});
    };

    refreshUnread();
    const interval = setInterval(refreshUnread, 15000);
    window.addEventListener(MESSAGES_UPDATED_EVENT, refreshUnread);
    document.addEventListener("visibilitychange", refreshUnread);

    return () => {
      cancelled = true;
      clearInterval(interval);
      window.removeEventListener(MESSAGES_UPDATED_EVENT, refreshUnread);
      document.removeEventListener("visibilitychange", refreshUnread);
    };
  }, [user?.id, location.pathname]);

  // Derive navigation links based on user role
  const role = user?.role || "CUSTOMER";

  const getNavLinks = () => {
    switch (role) {
      case "DISPATCHER":
        return [
          { label: "Dashboard", path: "/dispatcher", icon: RadioIcon },
          { label: "Service Requests", path: "/dispatcher/requests", icon: AlertTriangleIcon },
          { label: "Work Orders", path: "/dispatcher/work-orders", icon: WrenchIcon },
          { label: "Zone Availability", path: "/dispatcher/availability", icon: MapPinIcon },
          { label: "Technicians", path: "/dispatcher/technicians", icon: ShieldCheckIcon },
          { label: "Schedule", path: "/dispatcher/schedule", icon: ClockIcon },
          { label: "Leave Requests", path: "/dispatcher/leave", icon: ClockIcon },
          { label: "Messages", path: "/dispatcher/messages", icon: MessageSquareIcon, badge: unreadMessagesCount },
          { label: "Audit Log", path: "/dispatcher/audit", icon: CheckCircleIcon },
        ];
      case "ADMIN":
        return [
          { label: "Admin Console", path: "/admin", icon: SettingsIcon },
          { label: "User Management", path: "/admin/users", icon: BuildingIcon },
          { label: "Dispatchers", path: "/admin/dispatchers", icon: RadioIcon },
          { label: "Technicians", path: "/admin/technicians", icon: ShieldCheckIcon },
          { label: "Reports", path: "/admin/reports", icon: AlertTriangleIcon },
          { label: "Messages", path: "/admin/messages", icon: MessageSquareIcon, badge: unreadMessagesCount },
          { label: "Audit Log", path: "/admin/audit", icon: CheckCircleIcon },
        ];
      case "TECHNICIAN":
        return [
          { label: "Dashboard", path: "/technician", icon: WrenchIcon },
          { label: "My Jobs", path: "/technician/jobs", icon: ClockIcon },
          { label: "Skills Passport", path: "/technician/skills", icon: ShieldCheckIcon },
          { label: "Leave Requests", path: "/technician/leave", icon: AlertTriangleIcon },
          { label: "Messages", path: "/technician/messages", icon: MessageSquareIcon, badge: unreadMessagesCount },
        ];
      case "CUSTOMER":
      default:
        return [
          { label: "My Dashboard", path: "/customer", icon: BuildingIcon },
          { label: "New Request", path: "/customer/new-request", icon: AlertTriangleIcon },
          { label: "Facility Assets", path: "/customer/assets", icon: WrenchIcon },
          { label: "Invoices & Billing", path: "/customer/invoices", icon: CheckCircleIcon },
          { label: "Messages", path: "/customer/messages", icon: MessageSquareIcon, badge: unreadMessagesCount },
        ];
    }
  };

  const navLinks = getNavLinks();

  // Get user initials
  const initials = user?.name
    ? user.name
        .split(" ")
        .map((n) => n[0])
        .join("")
        .substring(0, 2)
        .toUpperCase()
    : "VO";

  return (
    <div className="flex h-screen w-full max-w-full overflow-hidden bg-[#e8edf3] dark:bg-[var(--bg-base)] text-[var(--text-primary)]">
      {/* ── Desktop Sidebar (Linear / Vercel Neutral Slate: 256px wide) ──── */}
      <aside className="hidden lg:flex w-64 shrink-0 flex-col justify-between border-r border-slate-800/80 bg-[#0b1117] text-slate-300 select-none">
        <div>
          {/* Brand header */}
          <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.08]">
            <Link to="/" className="flex items-center gap-2.5 group">
              <div className="w-7 h-7 rounded-lg bg-[#10b981] flex items-center justify-center font-extrabold shadow-sm shrink-0">
                <ZapIcon size={15} className="text-[#06090e]" />
              </div>
              <div className="min-w-0">
                <span className="font-heading font-extrabold text-base tracking-tight text-white group-hover:text-[#10b981] transition-colors block">
                  VoltOps
                </span>
                <span className="block text-[10px] font-medium text-slate-400 capitalize">
                  {role.toLowerCase()} portal
                </span>
              </div>
            </Link>
          </div>

          {/* Navigation Links */}
          <nav className="p-3 space-y-1">
            {navLinks.map((item) => {
              const isActive = location.pathname === item.path;
              const Icon = item.icon;
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs font-medium transition-all ${
                    isActive
                      ? "bg-white/[0.12] text-white font-semibold shadow-sm"
                      : "text-slate-400 hover:text-white hover:bg-white/[0.06]"
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon size={16} className={`shrink-0 ${isActive ? "text-[#10b981]" : "text-slate-400"}`} />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-[#10b981] text-[#06090e] tabular-nums shrink-0">
                      {item.badge > 99 ? "99+" : item.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* User Account / Footer Card */}
        <div className="p-3 border-t border-white/[0.08]">
          <div className="p-2.5 rounded-xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-[#10b981]/20 text-[#10b981] font-bold text-xs flex items-center justify-center shrink-0 border border-[#10b981]/30">
                {initials}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white truncate">{user?.name || "User"}</div>
                <div className="text-[11px] text-slate-400 capitalize truncate">{role.toLowerCase()}</div>
              </div>
            </div>
            <button
              onClick={handleSignOut}
              type="button"
              className="text-[11px] text-slate-300 hover:text-white transition-all px-2.5 py-1 rounded-full border border-white/20 hover:border-emerald-400/60 bg-white/[0.04] hover:bg-white/[0.08] shrink-0"
              title="Sign out"
            >
              Sign out
            </button>
          </div>
        </div>
      </aside>

      {/* ── Main Content Shell ─────────────────────────────────────────── */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Local Preview Notification Strip (Strictly dev mode) */}
        {isPreview && (
          <aside
            aria-label="Developer Preview Notice"
            className="shrink-0 bg-emerald-50 dark:bg-emerald-500/10 border-b border-emerald-200 dark:border-emerald-500/20 px-3.5 py-1.5 flex items-center justify-between text-xs text-emerald-800 dark:text-emerald-400 font-medium select-none z-20"
          >
            <div className="flex items-center gap-2 truncate">
              <span className="font-bold tracking-tight text-xs uppercase text-emerald-800 dark:text-emerald-400">
                LOCAL PREVIEW · {role}
              </span>
            </div>
            <button
              type="button"
              onClick={exitPreview}
              className="px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-100 hover:bg-emerald-200 text-emerald-800 border border-emerald-300 dark:bg-emerald-500/20 dark:hover:bg-emerald-500/30 dark:text-emerald-300 dark:border-emerald-500/30 transition-colors shrink-0"
            >
              Exit Preview
            </button>
          </aside>
        )}

        {/* Top Header Bar */}
        <header className="relative z-50 h-14 shrink-0 border-b border-slate-200/80 dark:border-white/15 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-md shadow-sm px-4 sm:px-6 flex items-center justify-between gap-3 min-w-0 w-full">
          <div className="flex items-center gap-2.5 min-w-0">
            {/* Mobile menu trigger */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="lg:hidden p-1.5 rounded-lg border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text-primary)] shrink-0"
              aria-label="Toggle Navigation Menu"
            >
              <MenuIcon size={17} />
            </button>

            <div className="min-w-0">
              <h1 className="font-heading font-semibold text-base sm:text-lg text-[var(--text-primary)] tracking-tight truncate">
                {title}
              </h1>
              {subtitle && (
                <p className="text-xs text-[var(--text-muted)] hidden md:block truncate">
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          {/* Right Header Affordances: Report Issue, Notifications, Two-state Theme Toggle, Header Action */}
          <div className="flex items-center gap-2 shrink-0">
            {role !== "ADMIN" && (
              <button
                type="button"
                onClick={() => setReportModalOpen(true)}
                className="px-2.5 py-1.5 rounded-xl border border-rose-200 dark:border-rose-500/20 bg-rose-50/70 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs font-semibold hover:bg-rose-100 dark:hover:bg-rose-500/20 transition-all"
              >
                Report Issue / Staff
              </button>
            )}

            {/* Notification Center */}
            <NotificationCenter />

            {/* Two-state Theme Toggle */}
            <ThemeToggle />

            {/* Header Action slot */}
            {action && <div className="flex items-center gap-1.5">{action}</div>}
          </div>
        </header>

        {/* Mobile Navigation Drawer Overlay */}
        {mobileMenuOpen && (
          <div className="lg:hidden fixed inset-0 z-50 flex">
            {/* Backdrop */}
            <div
              className="fixed inset-0 bg-black/60 backdrop-blur-sm"
              onClick={() => setMobileMenuOpen(false)}
            />

            {/* Slide-over Menu */}
            <div className="relative w-64 max-w-[80vw] h-full bg-[#0b1117] text-slate-200 border-r border-slate-800 p-4 flex flex-col justify-between z-10 shadow-2xl">
              <div>
                <div className="flex items-center justify-between pb-3 border-b border-white/[0.08] mb-3">
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-md bg-[#10b981] flex items-center justify-center font-bold text-xs text-black">
                      <ZapIcon size={13} />
                    </div>
                    <span className="font-bold text-sm text-white">VoltOps</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(false)}
                    className="p-1 rounded-md text-slate-400 hover:text-white"
                  >
                    <XIcon size={16} />
                  </button>
                </div>

                <nav className="space-y-1">
                  {navLinks.map((item) => {
                    const isActive = location.pathname === item.path;
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.path}
                        to={item.path}
                        onClick={() => setMobileMenuOpen(false)}
                        className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs font-medium ${
                          isActive
                            ? "bg-white/15 text-white font-semibold"
                            : "text-slate-400 hover:text-white hover:bg-white/[0.06]"
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <Icon size={15} className={isActive ? "text-[#10b981]" : "text-slate-400"} />
                          <span className="truncate">{item.label}</span>
                        </span>
                        {item.badge !== undefined && item.badge > 0 && (
                          <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-[#10b981] text-[#06090e] tabular-nums shrink-0">
                            {item.badge > 99 ? "99+" : item.badge}
                          </span>
                        )}
                      </Link>
                    );
                  })}
                </nav>
              </div>

              <div className="pt-3 border-t border-white/[0.08] flex items-center justify-between">
                <span className="text-xs text-slate-400 truncate">{user?.name}</span>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="text-xs text-[#10b981] font-semibold hover:underline"
                >
                  Sign out
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Scrollable Dashboard Body */}
        <main className="relative z-0 flex-1 overflow-y-auto overflow-x-hidden p-3 sm:p-5 lg:p-6 w-full min-w-0 bg-[#e8edf3] dark:bg-zinc-950">
          <div className="max-w-7xl mx-auto space-y-4 w-full min-w-0">
            {children}
          </div>
        </main>
      </div>
      <ReportIssueModal isOpen={reportModalOpen} onClose={() => setReportModalOpen(false)} />
    </div>
  );
}
