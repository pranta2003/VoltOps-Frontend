import { useState, useEffect, useId } from "react";
import { Link } from "react-router-dom";
import { Layout } from "../components/Layout";
import { useAuth } from "../context/AuthContext";
import { MetricCard } from "../components/MetricCard";
import { HorizontalBarChart } from "../components/charts/HorizontalBarChart";
import { technicianService } from "../services/technicianService";
import { formatWorkOrderCode } from "../services/dispatcherService";
import { operationalStore } from "../services/operationalStore";
import { WorkOrder } from "../types";
import {
  WrenchIcon,
  ClockIcon,
  ShieldCheckIcon,
  ArrowRightIcon,
  AlertTriangleIcon,
  MapPinIcon,
  CheckCircleIcon,
  PhoneIcon,
  XIcon,
} from "../components/Icons";

interface TechnicianJobItem {
  id: string;
  displayId: string;
  requestId: string;
  customerName: string;
  customerPhone?: string;
  facilityAddress: string;
  category: string;
  assetName: string;
  assetSerial?: string;
  problemSummary: string;
  priority: "URGENT" | "HIGH" | "MEDIUM" | "LOW";
  status: "ASSIGNED" | "TRAVELLING" | "ON_SITE" | "WORK_COMPLETED_AWAITING_CONFIRMATION" | "COMPLETED";
  arrivalSlaRemainingMinutes?: number;
  isSlaBreached?: boolean;
  scheduledTime: string;
  workNotes?: string;
  completionReport?: any;
}

export function TechnicianDashboard() {
  const { user } = useAuth();
  const [jobs, setJobs] = useState<TechnicianJobItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedJob, setSelectedJob] = useState<TechnicianJobItem | null>(null);
  const [completionModalJob, setCompletionModalJob] = useState<TechnicianJobItem | null>(null);
  const [completionNotes, setCompletionNotes] = useState("");
  const [materialsUsed, setMaterialsUsed] = useState("");
  const [laborHours, setLaborHours] = useState("1.0 hour");
  const [completionError, setCompletionError] = useState<string | null>(null);
  const [isSubmittingCompletion, setIsSubmittingCompletion] = useState(false);
  const [interimNote, setInterimNote] = useState("");
  const [isSavingInterim, setIsSavingInterim] = useState(false);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

  const completionModalHeadingId = useId();
  const inspectModalHeadingId = useId();

  function loadTechJobs() {
    setIsLoading(true);
    setLoadError(null);
    technicianService
      .getJobs(user?.id)
      .then((res) => {
        const mapped: TechnicianJobItem[] = res.data.map((w: WorkOrder) => {
          let arrivalSlaRemainingMinutes: number | undefined = undefined;
          let isSlaBreached = false;
          if ((w.status === "TRAVELLING" || w.status === "ASSIGNED") && w.slaDeadline) {
            const diffMinutes = Math.round((new Date(w.slaDeadline).getTime() - Date.now()) / 60000);
            if (diffMinutes <= 0) {
              isSlaBreached = true;
              arrivalSlaRemainingMinutes = 0;
            } else {
              arrivalSlaRemainingMinutes = diffMinutes;
            }
          }

          return {
            id: w.id,
            displayId: formatWorkOrderCode(w),
            requestId: w.requestId,
            customerName: w.customerName,
            customerPhone: w.customerPhone || "—",
            facilityAddress: w.facilityAddress,
            category: w.category,
            assetName: w.assetName,
            assetSerial: w.assetName.includes("(") ? w.assetName.split("(")[1]?.replace(")", "") : "—",
            problemSummary: w.problemSummary,
            priority: w.priority,
            status: (w.status === "UNASSIGNED" ? "ASSIGNED" : w.status) as any,
            arrivalSlaRemainingMinutes,
            isSlaBreached,
            scheduledTime: w.status === "COMPLETED" ? "Completed Today" : "Immediate Dispatch",
            workNotes: w.workNotes,
            completionReport: w.completionReport,
          };
        });
        setJobs(mapped);
      })
      .catch((err: any) => {
        setLoadError(err?.message || "Failed to load assigned work orders.");
        setJobs([]);
      })
      .finally(() => {
        setIsLoading(false);
      });
  }

  useEffect(() => {
    loadTechJobs();
    const unsubscribe = operationalStore.subscribe(() => {
      loadTechJobs();
    });
    return unsubscribe;
  }, [user?.id]);

  const activeJobs = jobs.filter((j) => j.status !== "COMPLETED");
  const enRouteJob =
    jobs.find(
      (j) =>
        j.status === "TRAVELLING" ||
        j.status === "ON_SITE" ||
        (j.status === "ASSIGNED" && j.priority === "URGENT")
    ) || jobs.find((j) => j.status === "ASSIGNED");
  const completedCount = jobs.filter((j) => j.status === "COMPLETED").length;

  const sortedRouteJobs = [...jobs].sort((a, b) => {
    const order: Record<string, number> = {
      TRAVELLING: 0,
      ON_SITE: 1,
      ASSIGNED: 2,
      WORK_COMPLETED_AWAITING_CONFIRMATION: 3,
      COMPLETED: 4,
    };
    return (order[a.status] ?? 5) - (order[b.status] ?? 5);
  });

  const handleDirectTransition = async (job: TechnicianJobItem, nextStatus: "TRAVELLING" | "ON_SITE") => {
    setIsUpdatingStatus(true);
    try {
      await technicianService.updateJobStatus(
        job.id,
        nextStatus,
        nextStatus === "TRAVELLING" ? "En route to facility site" : "Technician arrived on site at facility",
        user?.name || "Technician"
      );
      setActionSuccess(
        `Job ${job.displayId} marked as ${nextStatus === "TRAVELLING" ? "En Route (TRAVELLING)" : "Arrived On Site (ON_SITE)"}`
      );
      if (selectedJob && selectedJob.id === job.id) {
        setSelectedJob({ ...selectedJob, status: nextStatus });
      }
      loadTechJobs();
      setTimeout(() => setActionSuccess(null), 4000);
    } catch (err: any) {
      alert(err.message || "Failed to update job status.");
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleSaveInterimProgress = async () => {
    if (!selectedJob || !interimNote.trim()) return;
    setIsSavingInterim(true);
    try {
      await technicianService.recordWorkProgress(
        selectedJob.id,
        interimNote.trim(),
        user?.name || "Technician"
      );
      setActionSuccess(`Interim progress note recorded for ${selectedJob.displayId}.`);
      setInterimNote("");
      loadTechJobs();
      setTimeout(() => setActionSuccess(null), 4000);
    } catch (err: any) {
      alert(err.message || "Failed to save progress note.");
    } finally {
      setIsSavingInterim(false);
    }
  };

  const handleSubmitCompletion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!completionModalJob || isSubmittingCompletion) return;

    if (!completionNotes.trim()) {
      setCompletionError("Please provide diagnostic observations and resolution notes detailing the completed work.");
      return;
    }

    setIsSubmittingCompletion(true);
    setCompletionError(null);

    try {
      const detailedNotes = `${completionNotes.trim()} [Labor: ${laborHours}]`;
      await technicianService.submitJobCompletion(completionModalJob.id, {
        notes: detailedNotes,
        materialsUsed: materialsUsed.trim() || "No replacement parts required (Diagnostic / Calibration only)",
        technicianName: user?.name || "Technician",
      });

      setActionSuccess(
        `Completion report submitted for ${completionModalJob.displayId}. Work order moved to 'Pending Confirmation'.`
      );
      setCompletionModalJob(null);
      if (selectedJob && selectedJob.id === completionModalJob.id) {
        setSelectedJob(null);
      }
      setCompletionNotes("");
      setMaterialsUsed("");
      setLaborHours("1.0 hour");
      loadTechJobs();
      setTimeout(() => setActionSuccess(null), 5000);
    } catch (err: any) {
      setCompletionError(err.message || "Failed to submit job completion report.");
    } finally {
      setIsSubmittingCompletion(false);
    }
  };

  const getStatusBadge = (status: TechnicianJobItem["status"]) => {
    switch (status) {
      case "ASSIGNED":
        return "bg-slate-200/70 text-slate-800 dark:bg-zinc-800 dark:text-zinc-300 border-slate-300 dark:border-white/10";
      case "TRAVELLING":
        return "bg-cyan-100 text-cyan-900 dark:bg-cyan-500/15 dark:text-cyan-300 border-cyan-300 dark:border-cyan-500/30 font-semibold";
      case "ON_SITE":
        return "bg-purple-500/10 text-purple-700 dark:text-purple-400 border-purple-500/20";
      case "WORK_COMPLETED_AWAITING_CONFIRMATION":
        return "bg-cyan-500/10 text-cyan-700 dark:text-cyan-400 border-cyan-500/20";
      case "COMPLETED":
        return "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20";
    }
  };

  return (
    <Layout
      title="Dashboard"
      action={
        <Link
          to="/technician/jobs"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white transition-all shadow-sm"
        >
          <span>Open My Jobs</span>
          <ArrowRightIcon size={12} />
        </Link>
      }
    >
      <div className="space-y-4 pb-24">
        {/* Load error alert */}
        {loadError && (
          <div className="p-3 rounded-xl border border-red-500/30 bg-red-500/10 text-red-800 dark:text-red-300 text-xs font-semibold flex items-center justify-between">
            <span>{loadError}</span>
            <button type="button" onClick={loadTechJobs} className="underline font-bold">
              Retry
            </button>
          </div>
        )}

        {/* Action success alert */}
        {actionSuccess && (
          <div className="p-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 text-xs font-semibold flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CheckCircleIcon size={15} />
              <span>{actionSuccess}</span>
            </div>
            <button
              type="button"
              onClick={() => setActionSuccess(null)}
              className="text-emerald-600 hover:text-emerald-800 p-0.5"
            >
              <XIcon size={13} />
            </button>
          </div>
        )}

        {/* ── Status Metric Cards (Restrained Operational Typography) ────────── */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <Link to="/technician/jobs" className="block transition-transform hover:-translate-y-0.5">
            <MetricCard
              label="Assigned Workload"
              value={`${activeJobs.length} Active`}
              subtext={`${jobs.filter((j) => j.status === "TRAVELLING").length} En Route · ${jobs.filter((j) => j.status === "ASSIGNED").length} Dispatched`}
              icon={WrenchIcon}
              trend={{ direction: "up", label: "Today's Schedule" }}
            />
          </Link>

          <div className="transition-transform hover:-translate-y-0.5">
            <MetricCard
              label="Transit SLA"
              value={(() => {
                if (!enRouteJob) return "On Standby";
                if (enRouteJob.isSlaBreached) return "Expired";
                const remaining =
                  typeof enRouteJob.arrivalSlaRemainingMinutes === "number"
                    ? enRouteJob.arrivalSlaRemainingMinutes
                    : (enRouteJob as any).slaDeadline
                    ? Math.max(0, Math.round((new Date((enRouteJob as any).slaDeadline).getTime() - Date.now()) / 60000))
                    : null;
                return remaining !== null && !Number.isNaN(remaining) ? `${remaining}m left` : "Active";
              })()}
              subtext={
                enRouteJob
                  ? `Target: 20m · ${enRouteJob.assetName}`
                  : "No Active Transit Alarm"
              }
              icon={ClockIcon}
              alert={!!enRouteJob && (enRouteJob.isSlaBreached || (enRouteJob.arrivalSlaRemainingMinutes ?? 0) <= 5)}
              trend={{
                direction: enRouteJob ? (enRouteJob.isSlaBreached ? "down" : "neutral") : "neutral",
                label: enRouteJob ? (enRouteJob.isSlaBreached ? "SLA Breached" : "Arrival Active") : "Standby",
              }}
            />
          </div>

          <Link to="/technician/skills" className="block transition-transform hover:-translate-y-0.5">
            <MetricCard
              label="Passport Status"
              value="Certified"
              subtext="DOE Master Electrician · Active"
              icon={ShieldCheckIcon}
              trend={{ direction: "neutral", label: "Tier 1 Active" }}
            />
          </Link>
        </div>

        {/* ── Active Priority Spotlight Card (Clean, Concise, with Working Action) ─ */}
        {enRouteJob ? (
          <div className="p-4 rounded-xl border border-rose-300 dark:border-rose-500/30 bg-rose-50/70 dark:bg-rose-950/20 shadow-md dark:shadow-none flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-400 flex items-center justify-center shrink-0 mt-0.5">
                <AlertTriangleIcon size={16} />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-xs text-rose-800 dark:text-rose-400">{enRouteJob.displayId}</span>
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-200/80 text-rose-900 dark:bg-rose-500/20 dark:text-rose-300 border border-rose-300 dark:border-rose-500/30">
                    {enRouteJob.priority} Priority
                  </span>
                  {enRouteJob.arrivalSlaRemainingMinutes !== undefined && (
                    <span
                      className={`text-xs font-mono tabular-nums ${
                        enRouteJob.isSlaBreached
                          ? "text-rose-700 dark:text-rose-400 font-bold"
                          : "text-slate-700 dark:text-zinc-300 font-medium"
                      }`}
                    >
                      {enRouteJob.isSlaBreached ? "SLA Expired (0m)" : `${enRouteJob.arrivalSlaRemainingMinutes}m remaining`}
                    </span>
                  )}
                </div>
                <div className="font-heading font-semibold text-xs sm:text-sm text-slate-950 dark:text-zinc-50 truncate mt-0.5">
                  {enRouteJob.assetName}
                </div>
                <p className="text-xs text-slate-700 dark:text-zinc-400 font-medium truncate mt-0.5">
                  {enRouteJob.problemSummary} · {enRouteJob.customerName} ({enRouteJob.facilityAddress})
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {enRouteJob.status === "ASSIGNED" && (
                <button
                  type="button"
                  onClick={() => handleDirectTransition(enRouteJob, "TRAVELLING")}
                  disabled={isUpdatingStatus}
                  className="px-3.5 py-1.5 rounded-lg text-xs font-bold bg-cyan-600 text-white hover:bg-cyan-700 transition-all shadow-sm disabled:opacity-50"
                >
                  Start Travel
                </button>
              )}
              {enRouteJob.status === "TRAVELLING" && (
                <button
                  type="button"
                  onClick={() => handleDirectTransition(enRouteJob, "ON_SITE")}
                  disabled={isUpdatingStatus}
                  className="px-3.5 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 transition-all shadow-sm disabled:opacity-50"
                >
                  Confirm Arrival
                </button>
              )}
              {enRouteJob.status === "ON_SITE" && (
                <button
                  type="button"
                  onClick={() => {
                    setCompletionModalJob(enRouteJob);
                    setCompletionNotes("");
                    setMaterialsUsed("");
                    setCompletionError(null);
                  }}
                  className="px-3.5 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 transition-all shadow-sm"
                >
                  Complete Job
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedJob(enRouteJob)}
                className="px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-white/10 text-slate-700 dark:text-zinc-300 hover:text-slate-950 dark:hover:text-zinc-50 hover:bg-white dark:hover:bg-zinc-800 transition-all"
              >
                Details
              </button>
            </div>
          </div>
        ) : (
          <div className="p-4 rounded-xl border border-emerald-300 dark:border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-950/20 shadow-md dark:shadow-none flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-400 flex items-center justify-center">
                <CheckCircleIcon size={16} />
              </div>
              <div>
                <span className="text-xs font-bold text-emerald-900 dark:text-emerald-300">All emergency transits clear</span>
                <p className="text-xs text-slate-700 dark:text-zinc-400 font-medium">Completed {completedCount} work orders today. Standby for next dispatch assignment.</p>
              </div>
            </div>
            <Link
              to="/technician/jobs"
              className="text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline"
            >
              View roster
            </Link>
          </div>
        )}

        {/* ── Visual Schedule Route & Competency ── */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
          {/* Today's Shift Route Progression */}
          <div className="lg:col-span-7 p-4 rounded-xl border border-slate-300 bg-white shadow-md dark:border-white/5 dark:bg-zinc-900 dark:shadow-none flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/5 pb-2 mb-2.5">
                <h3 className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
                  Today's dispatch route
                </h3>
                <span className="text-xs font-mono tabular-nums px-2 py-0.5 rounded bg-slate-100 dark:bg-zinc-950 text-slate-700 dark:text-zinc-400 border border-slate-200 dark:border-white/5 font-medium">
                  08:00 - 18:00
                </span>
              </div>

              <div className="space-y-2 pt-0.5">
                {isLoading ? (
                  <div className="py-8 text-center text-xs text-slate-600 dark:text-zinc-400">Loading schedule...</div>
                ) : jobs.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-600 dark:text-zinc-400">No jobs assigned yet.</div>
                ) : (
                  sortedRouteJobs.slice(0, 4).map((job) => (
                    <div
                      key={job.id}
                      className="flex items-center justify-between gap-3 p-2.5 rounded-lg border border-slate-200 dark:border-white/5 bg-slate-50 dark:bg-zinc-950/50 hover:bg-slate-100 dark:hover:bg-zinc-800/50 transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`w-6 h-6 rounded-md flex items-center justify-center font-mono text-xs font-bold shrink-0 ${
                            job.status === "COMPLETED"
                              ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-400"
                              : job.status === "TRAVELLING"
                              ? "bg-cyan-100 text-cyan-800 dark:bg-cyan-500/20 dark:text-cyan-300 animate-pulse border border-cyan-300 dark:border-cyan-500/30"
                              : "bg-slate-200 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300"
                          }`}
                        >
                          {job.status === "COMPLETED" ? "✓" : job.displayId.slice(-2)}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-xs text-slate-950 dark:text-zinc-50 truncate">
                              {job.customerName}
                            </span>
                            <span className="text-[10px] font-mono text-slate-600 dark:text-zinc-400 font-medium">({job.displayId})</span>
                          </div>
                          <div className="text-[11px] text-slate-600 dark:text-zinc-400 font-medium truncate">
                            {job.assetName} · {job.facilityAddress}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${getStatusBadge(
                            job.status
                          )}`}
                        >
                          {job.status.replace(/_/g, " ")}
                        </span>
                        <button
                          type="button"
                          onClick={() => setSelectedJob(job)}
                          className="px-2 py-0.5 rounded text-[11px] font-medium border border-slate-300 dark:border-white/10 text-slate-700 dark:text-zinc-300 hover:text-slate-950 dark:hover:text-zinc-50 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-all"
                        >
                          Manage
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Skill Passport Competency Overview */}
          <div className="lg:col-span-5 p-4 rounded-xl border border-slate-300 bg-white shadow-md dark:border-white/5 dark:bg-zinc-900 dark:shadow-none flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/5 pb-2 mb-2.5">
                <h3 className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
                  Trade competency
                </h3>
                <span className="text-xs font-mono text-emerald-800 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-500/10 border border-emerald-300 dark:border-emerald-500/20 px-2 py-0.5 rounded font-bold">
                  Tier 1
                </span>
              </div>
              <HorizontalBarChart
                data={[
                  { label: "High-Voltage Switchgear & Transformers", value: 96, color: "emerald", secondaryLabel: "Class A Master License (DOE-BD)" },
                  { label: "Automatic Transfer Switches (ATS)", value: 92, color: "emerald", secondaryLabel: "Cummins & Perkins Certified" },
                  { label: "Three-Phase Motors & Star-Delta Starters", value: 88, color: "emerald", secondaryLabel: "Siemens Level 2 Upkeep" },
                  { label: "Infrared Thermal Busbar Diagnostics", value: 85, color: "emerald", secondaryLabel: "FLIR Level 1 Certified" },
                ]}
                valueSuffix="%"
              />
            </div>
          </div>
        </div>

        {/* ── Job Details & Direct Action Modal ─────────────────────────────── */}
        {selectedJob && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={inspectModalHeadingId}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in"
          >
            <div className="w-full max-w-lg rounded-2xl border border-slate-300 bg-white p-5 shadow-2xl space-y-3.5 dark:border-white/10 dark:bg-zinc-900">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/5 pb-2.5">
                <div>
                  <span className="text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400">
                    {selectedJob.displayId} · Ref: {selectedJob.requestId}
                  </span>
                  <h3 id={inspectModalHeadingId} className="font-heading font-bold text-base text-slate-950 dark:text-zinc-50">
                    {selectedJob.customerName}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedJob(null)}
                  aria-label="Close details"
                  className="p-1 rounded-lg text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-zinc-100"
                >
                  <XIcon size={16} />
                </button>
              </div>

              <div className="space-y-2.5 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-white/5 space-y-1.5">
                  <div className="flex justify-between items-center">
                    <span className="text-slate-600 dark:text-zinc-400 font-medium">Current Status</span>
                    <span className={`px-2 py-0.5 rounded text-[11px] font-semibold border ${getStatusBadge(selectedJob.status)}`}>
                      {selectedJob.status.replace(/_/g, " ")}
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-600 dark:text-zinc-400 font-medium">Target Equipment</span>
                    <span className="font-semibold text-slate-950 dark:text-zinc-50">{selectedJob.assetName}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-600 dark:text-zinc-400 font-medium">Trade Category</span>
                    <span className="font-medium text-slate-700 dark:text-zinc-300">{selectedJob.category}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-600 dark:text-zinc-400 font-medium">Facility Address</span>
                    <span className="font-medium text-slate-950 dark:text-zinc-50 text-right max-w-[260px] truncate">
                      {selectedJob.facilityAddress}
                    </span>
                  </div>
                  {selectedJob.customerPhone && (
                    <div className="flex justify-between items-center">
                      <span className="text-slate-600 dark:text-zinc-400 font-medium">Site Contact</span>
                      <span className="text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
                        <PhoneIcon size={11} />
                        <span>{selectedJob.customerPhone}</span>
                      </span>
                    </div>
                  )}
                </div>

                <div>
                  <h4 className="font-semibold text-slate-900 dark:text-zinc-100 mb-1">Problem Description</h4>
                  <p className="p-2.5 rounded-lg bg-slate-50 dark:bg-zinc-950 text-slate-800 dark:text-zinc-200 border border-slate-200 dark:border-white/5">
                    {selectedJob.problemSummary}
                  </p>
                </div>

                {selectedJob.workNotes && (
                  <div>
                    <h4 className="font-semibold text-[var(--text-primary)] mb-1">Work & Triage Notes</h4>
                    <p className="p-2.5 rounded-lg bg-blue-500/5 text-blue-900 dark:text-blue-300 border border-blue-500/20">
                      {selectedJob.workNotes}
                    </p>
                  </div>
                )}

                {/* On-Site Interim Note Input */}
                {selectedJob.status === "ON_SITE" && (
                  <div className="p-2.5 rounded-xl border border-purple-300 dark:border-purple-500/30 bg-purple-50 dark:bg-purple-950/20 space-y-1.5">
                    <label className="block font-semibold text-purple-950 dark:text-purple-300 text-[11px]">
                      Add Interim Progress Note:
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={interimNote}
                        onChange={(e) => setInterimNote(e.target.value)}
                        placeholder="e.g. Isolation complete; testing primary feeder..."
                        className="flex-1 text-xs p-1.5 rounded-lg border border-slate-300 dark:border-white/10 bg-white dark:bg-zinc-950 text-slate-950 dark:text-zinc-50 focus:outline-none focus:ring-1 focus:ring-purple-500"
                      />
                      <button
                        type="button"
                        onClick={handleSaveInterimProgress}
                        disabled={isSavingInterim || !interimNote.trim()}
                        className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-purple-600 text-white hover:bg-purple-700 disabled:opacity-50"
                      >
                        {isSavingInterim ? "Saving..." : "Record"}
                      </button>
                    </div>
                  </div>
                )}

                {selectedJob.status === "WORK_COMPLETED_AWAITING_CONFIRMATION" && (
                  <div className="p-2.5 rounded-xl border border-cyan-300 dark:border-cyan-500/30 bg-cyan-50 dark:bg-cyan-500/10 text-cyan-950 dark:text-cyan-300">
                    <span className="font-bold block">Completion Report Submitted</span>
                    <span>Awaiting dispatcher verification and customer sign-off.</span>
                  </div>
                )}
              </div>

              {/* Action Buttons inside Modal */}
              <div className="flex items-center justify-between pt-2.5 border-t border-slate-200 dark:border-white/5">
                <button
                  type="button"
                  onClick={() => setSelectedJob(null)}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-white/10 text-slate-700 dark:text-zinc-300 hover:text-slate-950 dark:hover:text-zinc-100 hover:bg-slate-100 dark:hover:bg-zinc-800"
                >
                  Close
                </button>

                <div className="flex items-center gap-2">
                  {selectedJob.status === "ASSIGNED" && (
                    <button
                      type="button"
                      onClick={() => handleDirectTransition(selectedJob, "TRAVELLING")}
                      disabled={isUpdatingStatus}
                      className="px-3.5 py-1.5 rounded-lg text-xs font-bold bg-amber-500 text-slate-950 hover:bg-amber-400 transition-all shadow-sm disabled:opacity-50"
                    >
                      {isUpdatingStatus ? "Updating..." : "Start Travel"}
                    </button>
                  )}
                  {selectedJob.status === "TRAVELLING" && (
                    <button
                      type="button"
                      onClick={() => handleDirectTransition(selectedJob, "ON_SITE")}
                      disabled={isUpdatingStatus}
                      className="px-3.5 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 transition-all shadow-sm disabled:opacity-50"
                    >
                      {isUpdatingStatus ? "Updating..." : "Confirm Arrival"}
                    </button>
                  )}
                  {selectedJob.status === "ON_SITE" && (
                    <button
                      type="button"
                      onClick={() => {
                        setCompletionModalJob(selectedJob);
                        setCompletionNotes("");
                        setMaterialsUsed("");
                        setCompletionError(null);
                      }}
                      className="px-3.5 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 transition-all shadow-sm"
                    >
                      Submit Completion Report
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── Completion Report Modal ───────────────────────────────────────── */}
        {completionModalJob && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={completionModalHeadingId}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in"
          >
            <div className="w-full max-w-lg rounded-2xl border border-slate-300 bg-white p-5 shadow-2xl space-y-3.5 dark:border-white/10 dark:bg-zinc-900">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/5 pb-2.5">
                <div>
                  <div className="text-[11px] font-mono font-bold text-emerald-600 dark:text-emerald-400">
                    REPORT JOB COMPLETION
                  </div>
                  <h3 id={completionModalHeadingId} className="font-heading font-bold text-sm sm:text-base text-slate-950 dark:text-zinc-50">
                    {completionModalJob.displayId} · {completionModalJob.assetName}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-zinc-400 font-medium truncate">
                    {completionModalJob.customerName} ({completionModalJob.facilityAddress})
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCompletionModalJob(null)}
                  disabled={isSubmittingCompletion}
                  aria-label="Close completion form"
                  className="p-1 rounded-lg text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-zinc-100"
                >
                  <XIcon size={16} />
                </button>
              </div>

              {completionError && (
                <div className="p-2.5 rounded-xl border border-red-300 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 text-xs text-red-700 dark:text-red-400 flex items-center gap-2">
                  <AlertTriangleIcon size={14} className="shrink-0 text-red-500" />
                  <span>{completionError}</span>
                </div>
              )}

              <form onSubmit={handleSubmitCompletion} className="space-y-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-800 dark:text-zinc-200 mb-1">
                    Diagnostic Findings & Work Performed <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={completionNotes}
                    onChange={(e) => setCompletionNotes(e.target.value)}
                    placeholder="Describe testing performed, corrective repair steps taken, and operational verification..."
                    className="w-full text-xs p-2.5 rounded-lg border border-slate-300 dark:border-white/10 bg-slate-50 dark:bg-zinc-950 text-slate-950 dark:text-zinc-50 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-800 dark:text-zinc-200 mb-1">
                      Replacement Materials / Parts
                    </label>
                    <input
                      type="text"
                      value={materialsUsed}
                      onChange={(e) => setMaterialsUsed(e.target.value)}
                      placeholder="e.g. 250A Fuse Link, Seal kit"
                      className="w-full text-xs p-2 rounded-lg border border-slate-300 dark:border-white/10 bg-slate-50 dark:bg-zinc-950 text-slate-950 dark:text-zinc-50 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-800 dark:text-zinc-200 mb-1">
                      Labor Duration Spent
                    </label>
                    <select
                      value={laborHours}
                      onChange={(e) => setLaborHours(e.target.value)}
                      className="w-full text-xs p-2 rounded-lg border border-slate-300 dark:border-white/10 bg-slate-50 dark:bg-zinc-950 text-slate-950 dark:text-zinc-50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                    >
                      <option value="0.5 hour">0.5 hour (30 min)</option>
                      <option value="1.0 hour">1.0 hour (Standard)</option>
                      <option value="1.5 hours">1.5 hours</option>
                      <option value="2.0 hours">2.0 hours (Major Repair)</option>
                      <option value="3.0+ hours">3.0+ hours (Overtime)</option>
                    </select>
                  </div>
                </div>

                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-white/5 text-[11px] text-slate-600 dark:text-zinc-400 font-medium">
                  Submitting this completion report records physical on-site restoration and advances this work order to <strong>Completion Pending Confirmation</strong>.
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-white/5">
                  <button
                    type="button"
                    onClick={() => setCompletionModalJob(null)}
                    disabled={isSubmittingCompletion}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-white/10 text-slate-700 dark:text-zinc-300 hover:text-slate-950 dark:hover:text-zinc-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingCompletion}
                    className="px-4 py-1.5 rounded-lg text-xs font-bold bg-[#10b981] text-[#06090e] hover:bg-[#34d399] transition-all shadow-sm disabled:opacity-50"
                  >
                    {isSubmittingCompletion ? "Submitting..." : "Submit Completion Report"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}