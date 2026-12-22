import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Layout } from "../../components/Layout";
import { useAuth } from "../../context/AuthContext";
import { operationalStore } from "../../services/operationalStore";
import {
  technicianService,
  TechnicianPassportData,
  isLicenseExpired,
} from "../../services/technicianService";
import {
  CheckCircleIcon,
  AlertTriangleIcon,
  MessageSquareIcon,
  MapPinIcon,
} from "../../components/Icons";

function getInitials(name?: string): string {
  if (!name) return "TC";
  return name
    .split(" ")
    .filter(Boolean)
    .map((n) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function formatStatusLabel(status?: string): string {
  const s = String(status || "AVAILABLE").toUpperCase();
  switch (s) {
    case "ON_JOB":
      return "On Job";
    case "TRAVELLING":
      return "En Route";
    case "ON_LEAVE":
      return "On Leave";
    case "OFF_DUTY":
      return "Off Duty";
    case "UNAVAILABLE":
      return "Unavailable";
    case "BREAK":
      return "On Break";
    case "AVAILABLE":
    default:
      return "Available";
  }
}

function getStatusPillClass(status?: string): string {
  const s = String(status || "AVAILABLE").toUpperCase();
  if (s === "AVAILABLE") {
    return "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30";
  }
  if (s === "ON_JOB" || s === "TRAVELLING") {
    return "bg-cyan-50 text-cyan-800 border-cyan-200 dark:bg-cyan-500/15 dark:text-cyan-300 dark:border-cyan-500/30";
  }
  return "bg-slate-100 text-slate-700 border-slate-300 dark:bg-zinc-800 dark:text-zinc-300 dark:border-white/10";
}

function formatExpiryDate(expiryDate?: string | null): string {
  if (!expiryDate) return "No expiry";
  const d = new Date(expiryDate);
  if (Number.isNaN(d.getTime())) return String(expiryDate);
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function SkillPassport() {
  const { user } = useAuth();
  const [profile, setProfile] = useState<TechnicianPassportData | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const loadProfile = () => {
      technicianService
        .getMyProfile(user)
        .then((data) => {
          if (active) setProfile(data);
        })
        .finally(() => {
          if (active) setIsLoading(false);
        });
    };

    loadProfile();
    const unsub = operationalStore.subscribe(() => {
      loadProfile();
    });
    return () => {
      active = false;
      unsub();
    };
  }, [user?.id, user?.name, user?.email]);

  const displayName = profile?.name || user?.name || "Technician";

  return (
    <Layout title="Skill Passport">
      <div className="space-y-5 max-w-4xl pb-20">
        {/* ── Header Card ──────────────────────────────────────────────── */}
        <div className="p-5 rounded-xl border border-slate-300 dark:border-white/10 bg-white dark:bg-zinc-900 shadow-sm dark:shadow-none">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-12 h-12 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 dark:bg-emerald-500/15 dark:border-emerald-500/30 dark:text-emerald-300 font-bold text-base flex items-center justify-center shrink-0">
                {getInitials(displayName)}
              </div>

              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-base font-bold text-slate-950 dark:text-zinc-50 font-heading truncate">
                    {displayName}
                  </h2>

                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${getStatusPillClass(
                      profile?.status
                    )}`}
                  >
                    {formatStatusLabel(profile?.status)}
                  </span>

                  {profile?.verified && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30">
                      <CheckCircleIcon size={11} className="text-emerald-600 dark:text-emerald-400" />
                      <span>Verified</span>
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-zinc-400 font-medium flex-wrap">
                  <span>{profile?.primaryTrade || "Field Technician"}</span>
                  <span className="text-slate-300 dark:text-zinc-700">·</span>
                  <span className="inline-flex items-center gap-1">
                    <MapPinIcon size={12} className="text-slate-400" />
                    <span>{profile?.hub || "Assigned Hub"}</span>
                  </span>
                </div>
              </div>
            </div>

            <Link
              to="/technician/messages"
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white dark:bg-[#10b981] dark:text-zinc-950 dark:hover:bg-[#34d399] transition-all shadow-xs shrink-0 self-start sm:self-auto"
            >
              <MessageSquareIcon size={14} />
              <span>Message Dispatcher</span>
            </Link>
          </div>
        </div>

        {/* ── Licenses ─────────────────────────────────────────────────── */}
        <div className="rounded-xl border border-slate-300 dark:border-white/10 bg-white dark:bg-zinc-900 shadow-sm dark:shadow-none overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-white/10">
            <h3 className="font-heading font-bold text-xs uppercase tracking-wider text-slate-700 dark:text-zinc-300">
              Licenses
            </h3>
          </div>

          {isLoading ? (
            <div className="p-6 text-xs text-slate-500 dark:text-zinc-400">
              Loading credentials...
            </div>
          ) : !profile?.licenses || profile.licenses.length === 0 ? (
            <div className="p-6 text-xs text-slate-500 dark:text-zinc-400">
              No licenses on file.
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-white/5">
              {profile.licenses.map((lic) => {
                const expired = isLicenseExpired(lic.expiryDate);
                return (
                  <div
                    key={lic.id}
                    className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-2 flex-wrap min-w-0">
                      <span className="font-semibold text-slate-950 dark:text-zinc-50">
                        {lic.name}
                      </span>
                      <span className="text-slate-300 dark:text-zinc-700">·</span>
                      <span className="font-mono text-[11px] text-slate-600 dark:text-zinc-400">
                        {formatExpiryDate(lic.expiryDate)}
                      </span>
                    </div>

                    {expired ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-300 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30">
                        <AlertTriangleIcon size={11} />
                        <span>Expired</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-300 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30">
                        <CheckCircleIcon size={11} className="text-emerald-600 dark:text-emerald-400" />
                        <span>Verified</span>
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* ── Skills ───────────────────────────────────────────────────── */}
        <div className="p-5 rounded-xl border border-slate-300 dark:border-white/10 bg-white dark:bg-zinc-900 shadow-sm dark:shadow-none space-y-3">
          <h3 className="font-heading font-bold text-xs uppercase tracking-wider text-slate-700 dark:text-zinc-300">
            Skills
          </h3>

          {isLoading ? (
            <div className="text-xs text-slate-500 dark:text-zinc-400">Loading skills...</div>
          ) : profile?.skills && profile.skills.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {profile.skills.map((skillName) => (
                <span
                  key={skillName}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 dark:border-white/10 dark:bg-zinc-950 dark:text-zinc-200"
                >
                  {skillName}
                </span>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500 dark:text-zinc-400">No skills recorded yet.</p>
          )}
        </div>
      </div>
    </Layout>
  );
}
