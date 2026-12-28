import { useState, useEffect, FormEvent } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Layout } from "../../components/Layout";
import { useAuth } from "../../context/AuthContext";
import {
  CANONICAL_SERVICE_CATEGORIES,
  ServiceCategory,
  PriorityLevel,
  CoveragePlanId,
  APPROVED_COVERAGE_PLANS,
  ServiceRequest,
} from "../../types";
import { customerService } from "../../services/customerService";
import { operationalStore } from "../../services/operationalStore";
import {
  LIVE_AVAILABILITY_ZONES,
  SERVICE_ZONES,
  extractZoneFromAddress,
} from "../../config/operationalReach";
import {
  AlertTriangleIcon,
  WrenchIcon,
  ArrowRightIcon,
  ShieldCheckIcon,
  MapPinIcon,
} from "../../components/Icons";

const CUSTOMER_ASSETS = [
  "Standby Generator G-01 (Cummins 250kVA)",
  "Main Substation Transformer T-04 (500kVA)",
  "Central Chiller Unit #2 (Carrier 120TR)",
  "Core Network Switch Rack SW-01",
  "Perimeter CCTV Optical Node 08",
  "Water Booster Pump P-03",
  "Server Room Precision AC Unit PAC-01",
  "Other / Unlisted Commercial Asset",
];

export function NewServiceRequest() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();

  const routeState = (location.state as { assetName?: string; category?: string; assetId?: string } | null) || null;
  const preselectedAssetParam = (searchParams.get("asset") || routeState?.assetName || "").trim();
  const preselectedCategoryParam = (searchParams.get("category") || routeState?.category || "").trim();
  const preselectedAssetIdParam = (searchParams.get("assetId") || routeState?.assetId || "").trim();

  const resolvedPreselectedCategory: ServiceCategory = CANONICAL_SERVICE_CATEGORIES.includes(
    preselectedCategoryParam as ServiceCategory
  )
    ? (preselectedCategoryParam as ServiceCategory)
    : "Electrical and power systems";

  // Active requests state for Single Active Request Rule
  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  const [assetOptions, setAssetOptions] = useState<string[]>(() =>
    preselectedAssetParam && !CUSTOMER_ASSETS.includes(preselectedAssetParam)
      ? [preselectedAssetParam, ...CUSTOMER_ASSETS]
      : CUSTOMER_ASSETS
  );
  const [assetIdByName, setAssetIdByName] = useState<Record<string, string>>(() =>
    preselectedAssetParam && preselectedAssetIdParam
      ? { [preselectedAssetParam]: preselectedAssetIdParam }
      : {}
  );

  useEffect(() => {
    let mounted = true;
    const fetchRequests = () => {
      customerService
        .getRequests(user?.id)
        .then((res) => {
          if (mounted) {
            setRequests(res.data);
          }
        })
        .catch(() => {});
    };

    fetchRequests();
    customerService
      .getAssets(user?.id)
      .then((res) => {
        if (!mounted || !Array.isArray(res.data) || res.data.length === 0) return;
        const idMap: Record<string, string> = {};
        const names = res.data.map((a) => {
          idMap[a.name] = a.id;
          return a.name;
        });
        if (preselectedAssetParam && !names.includes(preselectedAssetParam)) {
          names.unshift(preselectedAssetParam);
        }
        if (preselectedAssetParam && preselectedAssetIdParam && !idMap[preselectedAssetParam]) {
          idMap[preselectedAssetParam] = preselectedAssetIdParam;
        }
        setAssetIdByName(idMap);
        setAssetOptions(Array.from(new Set([...names, "Other / Unlisted Commercial Asset"])));
      })
      .catch(() => {});

    const unsubscribe = operationalStore.subscribe(fetchRequests);
    return () => {
      mounted = false;
      unsubscribe();
    };
  }, [user?.id, preselectedAssetParam, preselectedAssetIdParam]);

  const workOrders = operationalStore.getWorkOrders();
  const activeRequest = requests.find((r) => {
    if (r.status === "CANCELLED" || r.status === "RESOLVED") return false;
    if (r.status === "CONVERTED" || r.workOrderId) {
      const wo = workOrders.find((w) => w.id === r.workOrderId || w.requestId === r.id);
      return wo ? wo.status !== "COMPLETED" && wo.status !== "CANCELLED" : false;
    }
    return true;
  });
  const hasActiveRequest = Boolean(activeRequest);

  // Subscription Allowance state - automatically inherits customer's active live plan
  const localSubscription = customerService.getSubscription(user?.id);
  const [liveSub, setLiveSub] = useState<ReturnType<typeof customerService.getSubscription> | null>(null);
  const [subLoaded, setSubLoaded] = useState(false);

  useEffect(() => {
    let mounted = true;
    customerService
      .fetchLiveSubscription()
      .then((sub) => {
        if (mounted) {
          setLiveSub(sub);
          setSubLoaded(true);
        }
      })
      .catch(() => {
        if (mounted) {
          setLiveSub(null);
          setSubLoaded(true);
        }
      });
    return () => {
      mounted = false;
    };
  }, [user?.id]);

  const subscription = liveSub ?? localSubscription;
  const activePlan = liveSub?.planId ?? (subLoaded ? localSubscription.planId : localSubscription.planId);
  const isPayAsYouGo = Boolean(subscription.isPayAsYouGo || activePlan === "8hr");
  const planInfo = activePlan ? APPROVED_COVERAGE_PLANS[activePlan] : null;

  // Form states
  const [selectedZone, setSelectedZone] = useState<string>(
    () => extractZoneFromAddress(user?.company) || LIVE_AVAILABILITY_ZONES[0]
  );
  const [facilityAddressDetail, setFacilityAddressDetail] = useState<string>(
    () => user?.company?.trim() || ""
  );
  const [selectedCategory, setSelectedCategory] = useState<ServiceCategory>(resolvedPreselectedCategory);
  const [selectedAsset, setSelectedAsset] = useState<string>(
    preselectedAssetParam || CUSTOMER_ASSETS[0]
  );
  const [problemTitle, setProblemTitle] = useState("");
  const [problemDescription, setProblemDescription] = useState("");
  const [priority, setPriority] = useState<PriorityLevel>("URGENT");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedSuccess, setSubmittedSuccess] = useState(false);
  const [createdRequestId, setCreatedRequestId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [requestAsQuotation, setRequestAsQuotation] = useState(false);

  useEffect(() => {
    if (preselectedCategoryParam && CANONICAL_SERVICE_CATEGORIES.includes(preselectedCategoryParam as ServiceCategory)) {
      setSelectedCategory(preselectedCategoryParam as ServiceCategory);
    }
    if (preselectedAssetParam) {
      setSelectedAsset(preselectedAssetParam);
      setAssetOptions((prev) =>
        prev.includes(preselectedAssetParam) ? prev : [preselectedAssetParam, ...prev]
      );
    }
  }, [preselectedCategoryParam, preselectedAssetParam]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (hasActiveRequest) {
      setErrorMessage("Cannot submit while an active service request is in progress.");
      return;
    }

    if (!subscription.hasActiveSubscription || !activePlan) {
      setErrorMessage(
        "An active subscription is required to submit a commercial service request. Please choose a coverage plan to proceed."
      );
      return;
    }

    if (!isPayAsYouGo && subscription.needsConfiguration && !requestAsQuotation) {
      setErrorMessage(
        "Your enterprise account uses a negotiated visit allowance awaiting confirmation. Please select 'Request Additional Service Pack' to submit as a quotation, or contact your account manager."
      );
      return;
    }

    if (!isPayAsYouGo && subscription.isExhausted && !requestAsQuotation) {
      setErrorMessage(
        `Monthly service visit allowance exhausted (${subscription.includedVisits} of ${subscription.includedVisits} used). Please select 'Request Additional Service Pack' to submit as a quotation.`
      );
      return;
    }

    if (!problemTitle.trim()) {
      setErrorMessage("Please enter a descriptive problem title.");
      return;
    }
    if (problemTitle.trim().length < 3) {
      setErrorMessage("Problem summary must be at least 3 characters.");
      return;
    }
    if (!problemDescription.trim()) {
      setErrorMessage("Please describe the facility problem symptoms and location.");
      return;
    }
    if (problemDescription.trim().length < 5) {
      setErrorMessage("Problem description must be at least 5 characters.");
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const baseAddress = facilityAddressDetail.trim();
      const facilityAddress = baseAddress
        ? baseAddress.toLowerCase().includes(selectedZone.toLowerCase())
          ? baseAddress
          : `${baseAddress}, ${selectedZone}`
        : `${selectedZone}, Dhaka`;
      const resolvedAssetId = assetIdByName[selectedAsset] || preselectedAssetIdParam || undefined;
      const res = await customerService.createRequest(
        {
          category: selectedCategory,
          assetName: selectedAsset,
          assetId: resolvedAssetId,
          problemTitle: problemTitle.trim(),
          problemDescription: problemDescription.trim(),
          priority,
          zone: selectedZone,
          facilityAddress,
          preferredDateTime: undefined,
          coveragePlan: activePlan,
          isAdditionalPaidQuotation: requestAsQuotation,
        },
        {
          id: user?.id,
          name: user?.name,
          address: facilityAddress,
          coveragePlan: activePlan,
        }
      );

      setCreatedRequestId(res.data.id);
      setIsSubmitting(false);
      setSubmittedSuccess(true);

      setTimeout(() => {
        navigate("/customer");
      }, 2000);
    } catch (err: any) {
      setIsSubmitting(false);
      setErrorMessage(err.message || "Failed to submit service request. Please check inputs and retry.");
    }
  };

  const slaSummary =
    activePlan === "8hr"
      ? "Plan A · Pay-As-You-Go (Pay-Per-Job · ৳350 inspection + Flat-Rate)"
      : activePlan === "247-standard"
      ? "Plan B · Office Care AMC (08:00–17:00 · 10% off tasks)"
      : activePlan === "247-priority"
      ? "Plan C · 24/7 Priority (30–40m Arrival SLA)"
      : activePlan === "custom"
      ? `${liveSub?.planName || subscription.planName} · Custom SLA`
      : "Standard Coverage";

  return (
    <Layout title="New Service Request">
      <div className="max-w-4xl mx-auto pb-24">
        {submittedSuccess ? (
          <div className="p-8 rounded-xl border border-emerald-300 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 text-center space-y-4 animate-fade-in shadow-sm">
            <div className="w-16 h-16 rounded-2xl bg-[#10b981] text-zinc-950 font-extrabold text-2xl mx-auto flex items-center justify-center">
              ✓
            </div>
            <h2 className="font-heading font-bold text-2xl text-zinc-950 dark:text-zinc-50">
              Service Request Logged Successfully
            </h2>
            <div className="flex items-center justify-center gap-2 flex-wrap">
              <span className="inline-block px-4 py-1.5 rounded-full font-mono font-bold text-sm bg-emerald-100 text-emerald-800 border border-emerald-300 dark:bg-[#10b981]/20 dark:text-[#10b981] dark:border-[#10b981]/30">
                Assigned Tracking ID: {createdRequestId || "SR-NEW"}
              </span>
              <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold bg-white text-slate-800 border border-slate-300 dark:bg-zinc-900 dark:text-zinc-200 dark:border-white/10">
                <MapPinIcon size={12} className="text-emerald-600 dark:text-emerald-400" />
                {selectedZone}
              </span>
            </div>
            <p className="text-sm text-zinc-700 dark:text-zinc-400 max-w-md mx-auto">
              Routed to active dispatcher queue under{" "}
              <strong className="text-zinc-950 dark:text-zinc-100 font-semibold">
                {planInfo ? planInfo.name : "Active Coverage"}
              </strong>.{" "}
              {planInfo?.isGuaranteedSla
                ? `Guaranteed ${planInfo.physicalArrivalSlaMinutes}-minute arrival SLA is active.`
                : "Scheduled under active facility coverage."}
            </p>
            <div className="pt-2 text-xs font-semibold text-emerald-700 dark:text-[#10b981]">
              Redirecting to request tracker…
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="p-6 sm:p-8 rounded-xl border border-slate-300 border-l-4 border-l-emerald-500 shadow-md bg-white dark:border-white/5 dark:border-l-white/5 dark:bg-zinc-900 dark:shadow-none space-y-7"
          >
            {errorMessage && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 dark:bg-rose-500/10 dark:border-rose-500/20 dark:text-rose-400 text-xs flex items-center justify-between">
                <span>{errorMessage}</span>
                <button
                  type="button"
                  onClick={() => setErrorMessage(null)}
                  className="font-bold underline hover:no-underline"
                >
                  Dismiss
                </button>
              </div>
            )}

            {/* Subscription Service-Credit Policy Banner */}
            {!isPayAsYouGo && subscription.needsConfiguration && (
              <div className="p-4 rounded-xl border border-slate-300/80 dark:border-zinc-700/60 bg-slate-100 dark:bg-zinc-950/60 text-xs space-y-2">
                <div className="flex items-start gap-2 text-slate-900 dark:text-zinc-200 font-bold">
                  <AlertTriangleIcon size={16} className="text-[#9d1d66] dark:text-[#b8287a] shrink-0 mt-0.5" />
                  <span>Negotiated Visit Allowance Awaiting Confirmation</span>
                </div>
                <p className="text-slate-700 dark:text-zinc-400">
                  Your commercial plan uses a negotiated visit allowance that is awaiting confirmation. Included usage cannot be calculated until your negotiated allowance is configured. Standard submissions are held, but you can proceed immediately by submitting an additional on-demand service quotation pack.
                </p>
                <div className="pt-1">
                  {requestAsQuotation ? (
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 dark:bg-[#10b981]/20 dark:text-[#10b981] dark:border-[#10b981]/40">
                      <span>✓ Additional Service Pack Quotation Mode Active</span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setRequestAsQuotation(true)}
                      className="px-3.5 py-1.5 rounded-xl font-bold text-xs bg-emerald-600 hover:bg-emerald-700 text-white dark:bg-[#10b981] dark:hover:bg-[#059669] dark:text-zinc-950 transition-all shadow-sm"
                    >
                      Request Additional Service Pack (Quotation Mode)
                    </button>
                  )}
                </div>
              </div>
            )}

            {!isPayAsYouGo && subscription.isExhausted && !subscription.needsConfiguration && (
              <div className="p-4 rounded-xl border border-[#b8287a]/30 bg-[#b8287a]/10 dark:border-[#b8287a]/40 dark:bg-[#b8287a]/10 text-xs space-y-2">
                <div className="flex items-start gap-2 text-[#9d1d66] dark:text-[#f472b6] font-bold">
                  <AlertTriangleIcon size={16} className="text-[#9d1d66] dark:text-[#b8287a] shrink-0 mt-0.5" />
                  <span>Monthly Service Visit Allowance Exhausted ({subscription.includedVisits} of {subscription.includedVisits} Used)</span>
                </div>
                <p className="text-slate-800 dark:text-zinc-300">
                  Standard included service requests are locked for the remainder of this cycle (resets {subscription.billingCycleResetDate}).
                  You can proceed by submitting an additional on-demand service quotation pack.
                </p>
                <div className="pt-1">
                  {requestAsQuotation ? (
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 dark:bg-[#10b981]/20 dark:text-[#10b981] dark:border-[#10b981]/40">
                      <span>✓ Additional Service Pack Quotation Mode Active</span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setRequestAsQuotation(true)}
                      className="px-3.5 py-1.5 rounded-xl font-bold text-xs bg-[#b8287a] hover:bg-[#991b65] text-white transition-all shadow-sm"
                    >
                      Request Additional Service Pack (Quotation Mode)
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* 1. Service Zone / Area Selection */}
            <div className="space-y-2.5">
              <label htmlFor="service-zone-select" className="block text-xs font-semibold text-slate-900 dark:text-zinc-300">
                1. Service Zone / Area <span className="text-rose-500">*</span>
              </label>
              <div className="flex flex-wrap items-center gap-2">
                {LIVE_AVAILABILITY_ZONES.map((zoneName) => {
                  const isActive = selectedZone === zoneName;
                  return (
                    <button
                      key={zoneName}
                      type="button"
                      onClick={() => setSelectedZone(zoneName)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-all ${
                        isActive
                          ? "border-2 border-emerald-500 bg-emerald-50 text-emerald-950 ring-1 ring-emerald-500 shadow-xs dark:bg-[#10b981]/15 dark:text-emerald-300"
                          : "border-slate-300 bg-slate-100/80 text-slate-800 hover:bg-slate-200/70 hover:border-slate-400 dark:border-white/10 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:border-white/20"
                      }`}
                    >
                      <MapPinIcon size={13} className={isActive ? "text-emerald-600 dark:text-emerald-400" : "text-slate-500 dark:text-zinc-400"} />
                      <span>{zoneName}</span>
                    </button>
                  );
                })}
                <select
                  id="service-zone-select"
                  value={selectedZone}
                  onChange={(e) => setSelectedZone(e.target.value)}
                  aria-label="Select service zone or hub"
                  className="flex-1 min-w-[190px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-white/10 bg-slate-100/70 dark:bg-zinc-950 text-slate-950 dark:text-zinc-50 text-xs font-medium shadow-xs focus:bg-white focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20 outline-none transition-colors"
                >
                  {SERVICE_ZONES.map((z) => (
                    <option key={z.id} value={z.name} className="bg-white dark:bg-zinc-900 text-slate-900 dark:text-zinc-100">
                      {z.name} ({z.corridor})
                    </option>
                  ))}
                </select>
              </div>
              <input
                id="facility-address-detail"
                type="text"
                value={facilityAddressDetail}
                onChange={(e) => setFacilityAddressDetail(e.target.value)}
                placeholder={`Optional building / road detail in ${selectedZone} (e.g. Block C, Road 4)`}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-white/10 bg-slate-100/70 dark:bg-zinc-950 text-slate-950 dark:text-zinc-50 text-xs placeholder:text-slate-500 dark:placeholder:text-zinc-500 shadow-xs focus:bg-white focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20 outline-none transition-colors"
              />
            </div>

            {/* 2. Canonical Service Trade Selection */}
            <div className="space-y-2.5 border-t border-slate-200 dark:border-white/5 pt-6">
              <label className="block text-xs font-semibold text-slate-900 dark:text-zinc-300">
                2. Service Trade <span className="text-rose-500">*</span>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {CANONICAL_SERVICE_CATEGORIES.map((cat) => {
                  const isSelected = selectedCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={`p-3.5 rounded-xl border text-left text-xs font-medium transition-all flex items-start gap-2.5 ${
                        isSelected
                          ? "border-2 border-emerald-500 bg-emerald-50 text-emerald-950 shadow-sm font-semibold ring-1 ring-emerald-500 dark:bg-[#10b981]/10 dark:text-zinc-50"
                          : "border border-slate-300 bg-slate-100/80 text-slate-800 shadow-xs hover:bg-slate-200/70 hover:border-slate-400 hover:text-slate-950 dark:border-white/5 dark:bg-zinc-950 dark:text-zinc-400 dark:hover:border-white/10 dark:hover:text-zinc-200"
                      }`}
                    >
                      <WrenchIcon size={14} className="text-[#10b981] shrink-0 mt-0.5" />
                      <span>{cat}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3. Facility Asset Selector */}
            <div className="space-y-2 border-t border-slate-200 dark:border-white/5 pt-6">
              <label htmlFor="asset-select" className="block text-xs font-semibold text-slate-900 dark:text-zinc-300">
                3. Facility Asset <span className="text-rose-500">*</span>
              </label>
              <select
                id="asset-select"
                value={selectedAsset}
                onChange={(e) => setSelectedAsset(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-white/10 bg-slate-100/70 dark:bg-zinc-950 text-slate-950 dark:text-zinc-50 text-xs sm:text-sm shadow-xs focus:bg-white focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20 outline-none transition-colors"
              >
                {assetOptions.map((asset) => (
                  <option key={asset} value={asset} className="bg-white dark:bg-zinc-900 text-slate-900 dark:text-zinc-100">
                    {asset}
                  </option>
                ))}
              </select>
            </div>

            {/* 4. Problem Summary & Description */}
            <div className="space-y-4 border-t border-slate-200 dark:border-white/5 pt-6">
              <div className="space-y-1.5">
                <label htmlFor="problem-title" className="block text-xs font-semibold text-slate-900 dark:text-zinc-300">
                  4. Problem Summary <span className="text-rose-500">*</span>
                </label>
                <input
                  id="problem-title"
                  type="text"
                  required
                  placeholder="e.g. Overheating Transformer & Severe Voltage Fluctuation…"
                  value={problemTitle}
                  onChange={(e) => setProblemTitle(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-white/10 bg-slate-100/70 dark:bg-zinc-950 text-slate-950 dark:text-zinc-50 text-xs sm:text-sm placeholder:text-slate-500 dark:placeholder:text-zinc-500 shadow-xs focus:bg-white focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20 outline-none transition-colors"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="problem-desc" className="block text-xs font-semibold text-slate-900 dark:text-zinc-300">
                  Description & Symptoms <span className="text-rose-500">*</span>
                </label>
                <textarea
                  id="problem-desc"
                  rows={4}
                  required
                  placeholder="Describe visible alarms, temperatures, tripping breakers, or operational impact on your facility…"
                  value={problemDescription}
                  onChange={(e) => setProblemDescription(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-white/10 bg-slate-100/70 dark:bg-zinc-950 text-slate-950 dark:text-zinc-50 text-xs sm:text-sm placeholder:text-slate-500 dark:placeholder:text-zinc-500 shadow-xs focus:bg-white focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20 outline-none leading-relaxed transition-colors"
                />
              </div>
            </div>

            {/* 5. Urgency Level */}
            <div className="space-y-2.5 border-t border-slate-200 dark:border-white/5 pt-6">
              <label className="block text-xs font-semibold text-slate-900 dark:text-zinc-300">
                5. Urgency Level <span className="text-rose-500">*</span>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                {[
                  { level: "URGENT", label: "Urgent", sub: "Critical outage / halted", color: "border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-500/10 text-rose-800 dark:text-rose-300 ring-1 ring-rose-500" },
                  { level: "HIGH", label: "High", sub: "Impending shutdown risk", color: "border-[#b8287a]/30 dark:border-[#b8287a]/40 bg-[#b8287a]/10 dark:bg-[#b8287a]/10 text-[#8a1858] dark:text-[#f472b6] ring-1 ring-[#b8287a]" },
                  { level: "MEDIUM", label: "Medium", sub: "Operational disruption", color: "border-cyan-300 dark:border-cyan-500/40 bg-cyan-50 dark:bg-cyan-500/10 text-cyan-800 dark:text-cyan-300 ring-1 ring-cyan-500" },
                  { level: "LOW", label: "Low", sub: "Routine check / non-urgent", color: "border-slate-300 dark:border-zinc-700 bg-slate-100 dark:bg-zinc-800/40 text-slate-800 dark:text-zinc-300 ring-1 ring-slate-400 dark:ring-zinc-500" },
                ].map(({ level, label, sub, color }) => {
                  const isChecked = priority === level;
                  return (
                    <label
                      key={level}
                      className={`p-3.5 rounded-xl border cursor-pointer transition-all flex flex-col justify-between ${
                        isChecked
                          ? `${color} font-bold shadow-sm`
                          : "border border-slate-300 bg-slate-100/80 text-slate-800 hover:bg-slate-200/70 hover:border-slate-400 hover:text-slate-950 dark:border-white/5 dark:bg-zinc-950 dark:text-zinc-400 dark:hover:border-white/10 dark:hover:text-zinc-300 shadow-xs"
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-xs font-bold">{label}</span>
                        <input
                          type="radio"
                          name="priority"
                          value={level}
                          checked={isChecked}
                          onChange={() => setPriority(level as PriorityLevel)}
                          className="accent-[#10b981]"
                        />
                      </div>
                      <span className="text-[11px] text-slate-600 dark:opacity-80">{sub}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Form Actions: Compact 1-line Plan SLA Summary + Submit */}
            <div className="pt-4 border-t border-slate-200 dark:border-white/5 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-2 text-xs text-slate-700 dark:text-zinc-400">
                <ShieldCheckIcon size={15} className="text-[#10b981] shrink-0" />
                <span className="font-semibold text-slate-950 dark:text-zinc-300">{slaSummary}</span>
              </div>

              <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
                <Link
                  to="/customer"
                  className="px-4 py-2.5 rounded-xl text-xs font-semibold border border-slate-300 dark:border-white/10 bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-950 shadow-xs dark:bg-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100 dark:hover:bg-zinc-800 transition-all"
                >
                  Cancel
                </Link>
                <button
                  type="submit"
                  disabled={
                    isSubmitting ||
                    (!isPayAsYouGo && (subscription.isExhausted || subscription.needsConfiguration) && !requestAsQuotation)
                  }
                  className="px-5 py-2.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white dark:bg-[#10b981] dark:text-zinc-950 dark:hover:bg-[#34d399] transition-all shadow-sm flex items-center gap-1.5 disabled:opacity-50"
                >
                  <span>
                    {isSubmitting
                      ? "Dispatching…"
                      : !isPayAsYouGo && (subscription.isExhausted || subscription.needsConfiguration) && !requestAsQuotation
                      ? subscription.needsConfiguration
                        ? "Allowance Unconfigured"
                        : "Allowance Exhausted"
                      : requestAsQuotation
                      ? "Submit Quotation Request"
                      : "Submit Service Request"}
                  </span>
                  <ArrowRightIcon size={14} />
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </Layout>
  );
}
