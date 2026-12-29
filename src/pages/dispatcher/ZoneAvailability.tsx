import { FC, useState } from "react";
import { Link } from "react-router-dom";
import { Layout } from "../../components/Layout";
import { LiveZoneAvailabilityBoard } from "../../components/dispatcher/LiveZoneAvailabilityBoard";
import { ArrowRightIcon } from "../../components/Icons";

export const ZoneAvailability: FC = () => {
  const [refreshKey, setRefreshKey] = useState(0);

  return (
    <Layout
      title="Zone Availability"
      action={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setRefreshKey((k) => k + 1)}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-300 dark:border-white/10 bg-white dark:bg-zinc-900 text-slate-700 dark:text-zinc-200 hover:border-emerald-500 hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors"
          >
            Refresh
          </button>
          <Link
            to="/dispatcher/requests"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white dark:bg-[#10b981] dark:hover:bg-[#34d399] dark:text-zinc-950 transition-colors"
          >
            <span>Service Requests</span>
            <ArrowRightIcon size={12} />
          </Link>
        </div>
      }
    >
      <div className="space-y-4 pb-16">
        <LiveZoneAvailabilityBoard refreshKey={refreshKey} />
      </div>
    </Layout>
  );
};
