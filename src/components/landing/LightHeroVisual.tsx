import { FC, useState } from "react";
import { motion } from "framer-motion";
import {
  RadioIcon,
  WrenchIcon,
  FileTextIcon,
  MapPinIcon,
  ShieldCheckIcon,
  ArrowRightIcon,
  CheckCircleIcon,
} from "../Icons";

interface LightHeroVisualProps {
  shouldReduceMotion?: boolean;
}

const DISPATCH_WINDOWS = ["Now", "Today", "24/7 SLA"] as const;
type DispatchWindow = (typeof DISPATCH_WINDOWS)[number];

const PREVIEW_ZONES = {
  "Mirpur 1": {
    availableName: "Mahmudul Hasan",
    availableInitials: "MH",
    availableMeta: "Licensed · 14 min away",
    busyName: "Tanvir Ahmed",
    busyInitials: "TA",
    busyCode: "WO-204",
  },
  "Mirpur 2": {
    availableName: "Saiful Islam",
    availableInitials: "SI",
    availableMeta: "Licensed · 16 min away",
    busyName: "Moshiur Rahman",
    busyInitials: "MR",
    busyCode: "WO-209",
  },
} as const;
type PreviewZone = keyof typeof PREVIEW_ZONES;

export const LightHeroVisual: FC<LightHeroVisualProps> = ({ shouldReduceMotion = false }) => {
  const [selectedWindow, setSelectedWindow] = useState<DispatchWindow>("Now");
  const [selectedZone, setSelectedZone] = useState<PreviewZone>("Mirpur 1");
  const zonePreview = PREVIEW_ZONES[selectedZone];
  return (
    <div className="relative w-full max-w-[560px] mx-auto lg:ml-auto pb-1 sm:pb-5">
      {/* Subtle mint backdrop glow */}
      <div
        className="absolute -inset-4 bg-gradient-to-tr from-emerald-200/40 via-teal-100/30 to-white/0 rounded-[28px] blur-2xl pointer-events-none"
        aria-hidden="true"
      />

      {/* VoltOps Dispatch App Mockup Window */}
      <motion.div
        initial={shouldReduceMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10 rounded-2xl border border-slate-200/90 bg-white shadow-[0_24px_60px_-20px_rgba(15,23,42,0.14)] overflow-hidden text-left"
      >
        {/* Minimal Browser Top Bar */}
        <div className="flex items-center justify-between px-4 py-2.5 bg-slate-50/90 border-b border-slate-200/80">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            <span className="w-2.5 h-2.5 rounded-full bg-slate-300/90" />
            <span className="w-2.5 h-2.5 rounded-full bg-slate-300/90" />
            <span className="w-2.5 h-2.5 rounded-full bg-slate-300/90" />
          </div>

          <div className="px-3 py-0.5 rounded-full bg-white border border-slate-200/90 text-[11px] font-medium text-slate-500 tracking-tight">
            voltops.app/dispatch
          </div>

          <div className="w-10" aria-hidden="true" />
        </div>

        {/* Window Body: Compact Sidebar + Main Preview */}
        <div className="grid grid-cols-1 sm:grid-cols-12 min-h-[296px]">
          {/* Compact Mini Sidebar */}
          <aside className="hidden sm:flex sm:col-span-4 flex-col justify-between p-3.5 bg-slate-50/75 border-r border-slate-200/80 min-w-0">
            <div className="space-y-1">
              <div className="flex items-center gap-2 px-2.5 py-2 rounded-lg bg-emerald-50 text-emerald-900 border border-emerald-200/80 text-[11px] font-semibold">
                <RadioIcon size={13} className="text-emerald-600 shrink-0" />
                <span className="truncate">Live Dispatch</span>
              </div>
              <div className="flex items-center gap-2 px-2.5 py-2 rounded-lg text-slate-600 text-[11px] font-medium">
                <WrenchIcon size={13} className="text-slate-400 shrink-0" />
                <span className="truncate">Technicians</span>
              </div>
              <div className="flex items-center gap-2 px-2.5 py-2 rounded-lg text-slate-600 text-[11px] font-medium">
                <FileTextIcon size={13} className="text-slate-400 shrink-0" />
                <span className="truncate">Invoices</span>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200/70 flex items-center gap-1.5 px-2 text-[10px] font-medium text-slate-500">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
              <span className="truncate">Dhaka Ops · Online</span>
            </div>
          </aside>

          {/* Main Preview Body */}
          <div className="sm:col-span-8 p-4 sm:p-4.5 space-y-3 bg-white min-w-0">
            {/* Header + Zone/Trade Chips */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold tracking-tight text-slate-900">
                  Find a technician
                </span>
                <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200/80 px-2 py-0.5 rounded-full">
                  Live
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setSelectedZone((prev) => (prev === "Mirpur 1" ? "Mirpur 2" : "Mirpur 1"))
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-900 border border-emerald-200 hover:bg-emerald-100/80 transition-colors"
                >
                  <MapPinIcon size={11} className="text-emerald-600 shrink-0" />
                  {selectedZone}
                </button>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200/90">
                  <ShieldCheckIcon size={11} className="text-slate-500 shrink-0" />
                  CCTV &amp; Security
                </span>
              </div>
            </div>

            {/* Technician Availability Rows */}
            <div className="space-y-2">
              {/* Highlighted Available Technician Row */}
              <div className="flex items-center justify-between gap-2.5 p-2.5 rounded-xl border border-emerald-200 bg-emerald-50/50">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-8 h-8 rounded-full bg-emerald-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                    {zonePreview.availableInitials}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 truncate">
                      {zonePreview.availableName}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {zonePreview.availableMeta}
                    </div>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                  Available now
                </span>
              </div>

              {/* Compact Busy Technician Row */}
              <div className="flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl border border-slate-200/80 bg-slate-50/70 opacity-85">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-7 h-7 rounded-full bg-slate-200 text-slate-600 text-[10px] font-bold flex items-center justify-center shrink-0">
                    {zonePreview.busyInitials}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-700 truncate">
                      {zonePreview.busyName}
                    </div>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold font-mono bg-amber-50 text-amber-800 border border-amber-200 shrink-0 tabular-nums">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                  Busy · {zonePreview.busyCode}
                </span>
              </div>
            </div>

            {/* Selectable Time / Priority Chips */}
            <div className="flex items-center gap-1.5 pt-0.5">
              {DISPATCH_WINDOWS.map((slot) => {
                const isSelected = selectedWindow === slot;
                return (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => setSelectedWindow(slot)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all ${
                      isSelected
                        ? "bg-slate-900 text-white shadow-xs"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200/80 hover:text-slate-900"
                    }`}
                  >
                    {slot}
                  </button>
                );
              })}
            </div>

            {/* Bottom Action Bar: Visit Fee + Dispatch Pill */}
            <div className="pt-3 mt-1 border-t border-slate-200/80 flex items-center justify-between gap-2">
              <div className="text-[11px] text-slate-500 font-medium">
                <span className="font-bold text-slate-900 tabular-nums">৳350</span> visit fee
              </div>
              <a
                href="#packages"
                className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full text-[11px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition-colors"
              >
                <span>Dispatch</span>
                <ArrowRightIcon size={12} />
              </a>
            </div>
          </div>
        </div>
      </motion.div>

      {/* Overlapping Bottom-Left Confirmation Badge */}
      <motion.div
        initial={shouldReduceMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
        className="relative sm:absolute sm:-bottom-4 sm:-left-4 z-20 mt-3 sm:mt-0 inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-white border border-emerald-200/90 shadow-[0_12px_28px_-10px_rgba(15,23,42,0.18)]"
      >
        <CheckCircleIcon size={15} className="text-emerald-600 shrink-0" />
        <span className="text-xs font-semibold text-slate-800 whitespace-nowrap">
          Technician assigned · {selectedZone}
        </span>
      </motion.div>
    </div>
  );
};
