import { FC } from "react";
import { motion } from "framer-motion";

interface LightHeroVisualProps {
  shouldReduceMotion?: boolean;
}

export const LightHeroVisual: FC<LightHeroVisualProps> = ({ shouldReduceMotion = false }) => {
  return (
    <div className="relative w-full max-w-[540px] mx-auto lg:ml-auto">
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

        {/* Window Body Shell */}
        <div className="grid grid-cols-1 sm:grid-cols-12 min-h-[300px]">
          <div className="sm:col-span-12 p-4 sm:p-5 text-xs text-slate-500">
            Live Dispatch Workspace
          </div>
        </div>
      </motion.div>
    </div>
  );
};
