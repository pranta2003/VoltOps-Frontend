// Automated Tests: Live Zone + Trade Technician Availability (Mirpur 1 & Mirpur 2)
// Verifies:
// 1. Canonical zone registry (Mirpur 1, Mirpur 2 + existing hubs) and extractZoneFromAddress boundary logic.
// 2. GET /api/technicians/availability contract, response normalization, and HTTP error discipline.
// 3. Deterministic offline fallback across all 7 canonical trades for Mirpur 1 & Mirpur 2 (2 Available, 1 Busy).
// 4. Assignment state transition (Available -> Busy with WO-...) and busy-technician assignment guard.
// 5. Customer NewServiceRequest zone selector & POST /api/requests zone payload contract.
// 6. ZoneTradeMatchPanel, LiveZoneAvailabilityBoard, and Dispatcher portal integration markers.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const readSrc = (relPath) => fs.readFileSync(path.join(ROOT, relPath), "utf8");

const CANONICAL_SERVICE_CATEGORIES = [
  "Electrical and power systems",
  "AC, HVAC, and cooling",
  "CCTV and security",
  "Internet, networking, and hardware",
  "IT and software support",
  "Plumbing and water systems",
  "Facility maintenance",
];

// Mirror of extractZoneFromAddress from src/config/operationalReach.ts
function extractZoneFromAddress(address, explicitZone) {
  const candidates = [explicitZone, address].filter(
    (v) => typeof v === "string" && v.trim().length > 0
  );

  for (const raw of candidates) {
    const trimmed = raw.trim();
    if (/mirpur[\s-]*1(?![\d])/i.test(trimmed)) return "Mirpur 1";
    if (/mirpur[\s-]*2(?![\d])/i.test(trimmed)) return "Mirpur 2";
    if (/(epz|depz|savar)/i.test(trimmed)) return "EPZ Industrial Core";
    if (/gazipur/i.test(trimmed)) return "Gazipur Industrial Zone";
    if (/tejgaon/i.test(trimmed)) return "Tejgaon Hub";
    if (/uttara/i.test(trimmed)) return "Uttara";
  }

  return explicitZone?.trim() || null;
}

// Deterministic offline pool mirroring src/services/mockDispatcherData.ts
function buildMirpurAvailabilityPool() {
  return ["Mirpur 1", "Mirpur 2"].flatMap((zone, zoneIdx) =>
    CANONICAL_SERVICE_CATEGORIES.flatMap((trade, tradeIdx) => {
      const slug = zoneIdx === 0 ? "m1" : "m2";
      const woNumber = 4100 + zoneIdx * 10 + tradeIdx + 1;
      return [0, 1, 2].map((slotIdx) => {
        const isBusy = slotIdx === 2;
        const id = `tech-${slug}-t${tradeIdx + 1}-${slotIdx + 1}`;
        return {
          id,
          userId: `user-${id}`,
          name: `Tech ${slug.toUpperCase()} ${tradeIdx + 1}-${slotIdx + 1}`,
          zone,
          trades: [trade],
          status: isBusy ? "ON_JOB" : "AVAILABLE",
          rating: Number((4.9 - slotIdx * 0.1).toFixed(1)),
          activeWorkOrder: isBusy
            ? {
                id: `wo-${slug}-${tradeIdx + 1}`,
                code: `WO-${woNumber}`,
                title: `Active ${trade} service`,
                location: `${zone}, Dhaka`,
                status: "ON_SITE",
              }
            : null,
        };
      });
    })
  );
}

// Harness mirroring dispatcherService.getTechnicianAvailability + assignTechnician
function createZoneAvailabilityHarness(apiClient) {
  const pool = buildMirpurAvailabilityPool();
  const workOrders = [
    {
      id: "WO-5001",
      zone: "Mirpur 1",
      facilityAddress: "Block C, Road 4, Mirpur 1, Dhaka",
      category: "CCTV and security",
      assetName: "NVR-01",
      problemSummary: "Camera feed offline",
      status: "UNASSIGNED",
    },
  ];

  function normalizeItem(raw) {
    const id = String(raw?.id ?? raw?.technicianId ?? "");
    const rawWo = raw?.activeWorkOrder;
    return {
      id,
      userId: raw?.userId ?? null,
      name: raw?.name ?? raw?.fullName ?? "Technician",
      zone: extractZoneFromAddress(raw?.zone ?? raw?.hub, raw?.zone) || raw?.zone || "Dhaka",
      trades: Array.isArray(raw?.trades) ? raw.trades : [],
      status: String(raw?.status ?? "AVAILABLE").toUpperCase(),
      rating: typeof raw?.rating === "number" ? raw.rating : null,
      activeWorkOrder:
        rawWo && typeof rawWo === "object"
          ? {
              id: String(rawWo.id ?? ""),
              code: String(rawWo.code ?? `WO-${String(rawWo.id ?? "").slice(-4)}`),
              title: rawWo.title ?? null,
              location: rawWo.location ?? null,
              status: rawWo.status ?? null,
            }
          : null,
    };
  }

  function normalizeResponse(payload, query) {
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
    if (payload.success === false) return null;
    const root =
      payload.data && typeof payload.data === "object" && !Array.isArray(payload.data)
        ? payload.data
        : payload;

    const hasBuckets =
      Array.isArray(root.available) || Array.isArray(root.busy) || Array.isArray(root.onLeave);
    if (!hasBuckets && !Array.isArray(root.technicians)) return null;

    let available = [];
    let busy = [];
    let onLeave = [];

    if (hasBuckets) {
      available = (root.available ?? []).map(normalizeItem);
      busy = (root.busy ?? []).map(normalizeItem);
      onLeave = (root.onLeave ?? []).map(normalizeItem);
    } else {
      for (const item of root.technicians.map(normalizeItem)) {
        if (["ON_LEAVE", "OFF_DUTY", "UNAVAILABLE", "BREAK"].includes(item.status)) {
          onLeave.push(item);
        } else if (["ON_JOB", "TRAVELLING", "BUSY"].includes(item.status) || item.activeWorkOrder) {
          busy.push(item);
        } else {
          available.push(item);
        }
      }
    }

    const availableCount = root.summary?.availableCount ?? available.length;
    const busyCount = root.summary?.busyCount ?? busy.length;
    const onLeaveCount = root.summary?.onLeaveCount ?? onLeave.length;
    const totalCount = root.summary?.totalCount ?? availableCount + busyCount + onLeaveCount;

    return {
      zone: root.zone ?? query?.zone ?? null,
      trade: root.trade ?? query?.trade ?? null,
      zones: Array.isArray(root.zones) ? root.zones : ["Mirpur 1", "Mirpur 2"],
      summary: { totalCount, availableCount, busyCount, onLeaveCount },
      recommendedTechnicianId: root.recommendedTechnicianId ?? available[0]?.id ?? null,
      available,
      busy,
      onLeave,
    };
  }

  return {
    workOrders,
    async getTechnicianAvailability(query = {}) {
      const cleanParams = {};
      if (query.zone && query.zone !== "ALL") cleanParams.zone = query.zone;
      if (query.trade && query.trade !== "ALL") cleanParams.trade = query.trade;

      try {
        const res = await apiClient.get("/technicians/availability", {
          params: Object.keys(cleanParams).length ? cleanParams : undefined,
        });
        const normalized = normalizeResponse(res.data, cleanParams);
        if (!normalized) throw new Error("Malformed availability response");
        return { success: true, data: normalized, isOffline: false };
      } catch (err) {
        const status = err?.response?.status;
        const msg = err?.response?.data?.message || err?.message || "";
        const isOfflineFallback =
          !err?.response ||
          err?.code === "ERR_NETWORK" ||
          (status === 404 && (msg === "Route not found" || msg.toLowerCase().includes("cannot get")));
        if (!isOfflineFallback) throw err;
      }

      const activeByTech = new Map();
      for (const wo of workOrders) {
        if (wo.assignedTechnicianId && wo.status !== "COMPLETED" && wo.status !== "CANCELLED") {
          activeByTech.set(wo.assignedTechnicianId, wo);
        }
      }

      const merged = pool.map((seed) => {
        const liveWo = activeByTech.get(seed.id);
        if (!liveWo) return seed;
        return {
          ...seed,
          status: liveWo.status === "TRAVELLING" ? "TRAVELLING" : "ON_JOB",
          activeWorkOrder: {
            id: liveWo.id,
            code: liveWo.id,
            title: liveWo.problemSummary,
            location: liveWo.facilityAddress,
            status: liveWo.status,
          },
        };
      });

      const filtered = merged.filter((item) => {
        if (cleanParams.zone && item.zone.toLowerCase() !== cleanParams.zone.toLowerCase()) {
          return false;
        }
        if (cleanParams.trade && !item.trades.includes(cleanParams.trade)) {
          return false;
        }
        return true;
      });

      const available = filtered.filter((i) => !i.activeWorkOrder && i.status === "AVAILABLE");
      const busy = filtered.filter((i) => Boolean(i.activeWorkOrder) || i.status === "ON_JOB" || i.status === "TRAVELLING");
      const onLeave = filtered.filter((i) => ["ON_LEAVE", "OFF_DUTY", "UNAVAILABLE"].includes(i.status));

      return {
        success: true,
        isOffline: true,
        data: {
          zone: cleanParams.zone ?? null,
          trade: cleanParams.trade ?? null,
          zones: ["Mirpur 1", "Mirpur 2"],
          summary: {
            totalCount: available.length + busy.length + onLeave.length,
            availableCount: available.length,
            busyCount: busy.length,
            onLeaveCount: onLeave.length,
          },
          recommendedTechnicianId: available[0]?.id ?? null,
          available,
          busy,
          onLeave,
        },
      };
    },

    assignLocal(workOrderId, technicianId) {
      const order = workOrders.find((w) => w.id === workOrderId);
      if (!order) throw new Error("Work order not found");
      const tech = pool.find((t) => t.id === technicianId);
      if (!tech) throw new Error("Technician not found");
      const existingActive = workOrders.find(
        (w) => w.assignedTechnicianId === tech.id && w.status !== "COMPLETED" && w.status !== "CANCELLED"
      );
      if (tech.activeWorkOrder || existingActive) {
        const err = new Error(`Technician ${tech.name} is currently busy`);
        err.code = "TECHNICIAN_BUSY";
        err.status = 409;
        throw err;
      }
      order.status = "ASSIGNED";
      order.assignedTechnicianId = tech.id;
      return order;
    },
  };
}

// ── 1. Operational Reach & Service Zones Registry ──────────────────────────

test("operationalReach.ts exports Mirpur 1 and Mirpur 2 alongside existing hubs", () => {
  const src = readSrc("src/config/operationalReach.ts");
  assert.match(src, /LIVE_AVAILABILITY_ZONES\s*=\s*\[\s*"Mirpur 1"\s*,\s*"Mirpur 2"\s*\]/);
  assert.match(src, /SERVICE_ZONES/);
  assert.match(src, /name:\s*"Mirpur 1"/);
  assert.match(src, /name:\s*"Mirpur 2"/);
  assert.match(src, /name:\s*"EPZ Industrial Core"/);
  assert.match(src, /name:\s*"Gazipur Industrial Zone"/);
  assert.match(src, /name:\s*"Tejgaon Hub"/);
  assert.match(src, /name:\s*"Uttara"/);
});

test("extractZoneFromAddress resolves Mirpur 1/2 & legacy hubs without colliding Mirpur 10", () => {
  assert.equal(extractZoneFromAddress("Block C, Road 4, Mirpur 1, Dhaka"), "Mirpur 1");
  assert.equal(extractZoneFromAddress("Section 2, Mirpur-2, Dhaka"), "Mirpur 2");
  assert.equal(extractZoneFromAddress("Mirpur 10 Circle, Dhaka"), null);
  assert.equal(extractZoneFromAddress("Plot 14, Sector 3, Savar DEPZ"), "EPZ Industrial Core");
  assert.equal(extractZoneFromAddress("Sarabo, Kashimpur, Gazipur"), "Gazipur Industrial Zone");
  assert.equal(extractZoneFromAddress("244 Tejgaon Industrial Area"), "Tejgaon Hub");
  assert.equal(extractZoneFromAddress("Sector 4, Uttara, Dhaka"), "Uttara");
  assert.equal(extractZoneFromAddress("Plot 14, Savar", "Mirpur 2"), "Mirpur 2");
});

// ── 2. Service Layer: GET /api/technicians/availability & Normalization ────

test("dispatcherService.ts calls GET /technicians/availability (not /dispatcher/availability)", () => {
  const src = readSrc("src/services/dispatcherService.ts");
  assert.match(src, /api\.get\(["']\/technicians\/availability["']/);
  assert.doesNotMatch(src, /api\.get\(["']\/dispatcher\/availability["']/);
  assert.match(src, /async getTechnicianAvailability\(/);
  assert.match(src, /normalizeTechnicianAvailabilityResponse/);
  assert.match(src, /MIRPUR_ZONE_AVAILABILITY_POOL/);
});

test("getTechnicianAvailability normalizes live backend contract with available, busy, onLeave, summary", async () => {
  let capturedUrl = null;
  let capturedParams = null;

  const mockApi = {
    async get(url, config) {
      capturedUrl = url;
      capturedParams = config?.params;
      return {
        data: {
          zone: "Mirpur 1",
          trade: "CCTV and security",
          zones: ["Mirpur 1", "Mirpur 2"],
          summary: { totalCount: 4, availableCount: 2, busyCount: 1, onLeaveCount: 1 },
          recommendedTechnicianId: "tech-live-1",
          available: [
            {
              id: "tech-live-1",
              userId: "u-1",
              name: "Mahmudul Hasan",
              zone: "Mirpur 1",
              trades: ["CCTV and security"],
              status: "AVAILABLE",
              rating: 4.9,
              activeWorkOrder: null,
            },
            {
              id: "tech-live-2",
              userId: "u-2",
              name: "Sakib Rahman",
              zone: "Mirpur 1",
              trades: ["CCTV and security"],
              status: "AVAILABLE",
              rating: 4.8,
              activeWorkOrder: null,
            },
          ],
          busy: [
            {
              id: "tech-live-3",
              userId: "u-3",
              name: "Tanvir Ahmed",
              zone: "Mirpur 1",
              trades: ["CCTV and security"],
              status: "ON_JOB",
              rating: 4.7,
              activeWorkOrder: {
                id: "wo-9001",
                code: "WO-4103",
                title: "NVR Outage",
                location: "Mirpur 1, Dhaka",
                status: "ON_SITE",
              },
            },
          ],
          onLeave: [
            {
              id: "tech-live-4",
              userId: "u-4",
              name: "Sajid Karim",
              zone: "Mirpur 1",
              trades: ["CCTV and security"],
              status: "ON_LEAVE",
              rating: 4.6,
              activeWorkOrder: null,
            },
          ],
        },
      };
    },
  };

  const harness = createZoneAvailabilityHarness(mockApi);
  const res = await harness.getTechnicianAvailability({
    zone: "Mirpur 1",
    trade: "CCTV and security",
  });

  assert.equal(capturedUrl, "/technicians/availability");
  assert.deepEqual(capturedParams, { zone: "Mirpur 1", trade: "CCTV and security" });
  assert.equal(res.isOffline, false);
  assert.equal(res.data.summary.availableCount, 2);
  assert.equal(res.data.summary.busyCount, 1);
  assert.equal(res.data.summary.onLeaveCount, 1);
  assert.equal(res.data.summary.totalCount, 4);
  assert.equal(res.data.recommendedTechnicianId, "tech-live-1");
  assert.equal(res.data.busy[0].activeWorkOrder.code, "WO-4103");
});

test("getTechnicianAvailability propagates 500/401 server errors instead of silent fallback", async () => {
  const failingApi = {
    async get() {
      const err = new Error("Internal Server Error");
      err.response = { status: 500, data: { message: "Database timeout" } };
      throw err;
    },
  };

  const harness = createZoneAvailabilityHarness(failingApi);
  await assert.rejects(
    () => harness.getTechnicianAvailability({ zone: "Mirpur 1", trade: "CCTV and security" }),
    /Internal Server Error/
  );
});

// ── 3. Deterministic Offline Fallback Matrix (Mirpur 1 & 2 × 7 Trades) ─────

test("offline fallback provides 2 Available and 1 Busy per trade across all 7 trades for Mirpur 1 & Mirpur 2", async () => {
  const offlineApi = {
    async get() {
      const err = new Error("Network Error");
      err.code = "ERR_NETWORK";
      throw err;
    },
  };

  const harness = createZoneAvailabilityHarness(offlineApi);

  for (const zone of ["Mirpur 1", "Mirpur 2"]) {
    const zoneWide = await harness.getTechnicianAvailability({ zone });
    assert.equal(zoneWide.isOffline, true);
    assert.equal(zoneWide.data.summary.availableCount, 14, `${zone} should have 14 available across 7 trades`);
    assert.equal(zoneWide.data.summary.busyCount, 7, `${zone} should have 7 busy across 7 trades`);
    assert.equal(zoneWide.data.summary.totalCount, 21, `${zone} should have 21 total technicians`);

    for (const trade of CANONICAL_SERVICE_CATEGORIES) {
      const cell = await harness.getTechnicianAvailability({ zone, trade });
      assert.equal(cell.data.available.length, 2, `${zone} · ${trade} must have 2 Available`);
      assert.equal(cell.data.busy.length, 1, `${zone} · ${trade} must have 1 Busy`);
      assert.equal(cell.data.summary.availableCount, 2);
      assert.equal(cell.data.summary.busyCount, 1);
      assert.match(cell.data.busy[0].activeWorkOrder.code, /^WO-\d+$/);
    }
  }
});

test("assigning an Available technician moves them to Busy with WO code and blocks assigning Busy techs", async () => {
  const offlineApi = {
    async get() {
      const err = new Error("Route not found");
      err.response = { status: 404, data: { message: "Route not found" } };
      throw err;
    },
  };

  const harness = createZoneAvailabilityHarness(offlineApi);
  const before = await harness.getTechnicianAvailability({
    zone: "Mirpur 1",
    trade: "CCTV and security",
  });
  assert.equal(before.data.available.length, 2);
  assert.equal(before.data.busy.length, 1);

  const busyTech = before.data.busy[0];
  assert.throws(
    () => harness.assignLocal("WO-5001", busyTech.id),
    (err) => err.code === "TECHNICIAN_BUSY" && err.status === 409
  );

  const availableTech = before.data.available[0];
  harness.assignLocal("WO-5001", availableTech.id);

  const after = await harness.getTechnicianAvailability({
    zone: "Mirpur 1",
    trade: "CCTV and security",
  });
  assert.equal(after.data.available.length, 1);
  assert.equal(after.data.busy.length, 2);
  const newlyBusy = after.data.busy.find((t) => t.id === availableTech.id);
  assert.ok(newlyBusy, "Assigned technician should appear in busy list");
  assert.equal(newlyBusy.activeWorkOrder.code, "WO-5001");
});

// ── 4. Customer Portal Zone Selector & POST /api/requests Payload ──────────

test("NewServiceRequest.tsx renders Service Zone selector with Mirpur 1/2 and sends zone", () => {
  const pageSrc = readSrc("src/pages/customer/NewServiceRequest.tsx");
  assert.match(pageSrc, /LIVE_AVAILABILITY_ZONES/);
  assert.match(pageSrc, /SERVICE_ZONES/);
  assert.match(pageSrc, /Service Zone \/ Area/);
  assert.match(pageSrc, /zone:\s*selectedZone/);

  const svcSrc = readSrc("src/services/customerService.ts");
  assert.match(svcSrc, /zone\?:\s*string/);
  assert.match(svcSrc, /apiPayload\.zone\s*=\s*resolvedZone/);
  assert.match(svcSrc, /api\.post\(["']\/requests["']/);
});

// ── 5. Minimal Dispatcher UI Components & Portal Integration ───────────────

test("ZoneTradeMatchPanel.tsx renders Available/Busy badges, WO code, and disabled busy button", () => {
  const panelSrc = readSrc("src/components/dispatcher/ZoneTradeMatchPanel.tsx");
  assert.match(panelSrc, /Available Now/);
  assert.match(panelSrc, /Currently Busy/);
  assert.match(panelSrc, /Available/);
  assert.match(panelSrc, /Busy · \$\{woCode\}/);
  assert.match(panelSrc, /disabled[\s\S]*aria-disabled="true"/);
  assert.doesNotMatch(panelSrc, /w-1\.5 h-1\.5 rounded-full/, "ZoneTradeMatchPanel must not render decorative status dots");
});

test("LiveZoneAvailabilityBoard.tsx supports Mirpur 1/2 toggle, 7-trade filter, and live refresh", () => {
  const boardSrc = readSrc("src/components/dispatcher/LiveZoneAvailabilityBoard.tsx");
  assert.match(boardSrc, /Live Zone Availability/);
  assert.match(boardSrc, /LIVE_AVAILABILITY_ZONES/);
  assert.match(boardSrc, /CANONICAL_SERVICE_CATEGORIES/);
  assert.match(boardSrc, /All 7 Trades/);
  assert.match(boardSrc, /dispatcherService\.getTechnicianAvailability/);
  assert.match(boardSrc, /ZoneTradeMatchPanel/);
  assert.doesNotMatch(boardSrc, /w-2 h-2 rounded-full/, "LiveZoneAvailabilityBoard heading must not render decorative dot");
  assert.doesNotMatch(boardSrc, /w-1\.5 h-1\.5 rounded-full/, "LiveZoneAvailabilityBoard pills must not render decorative dots");
});

test("Dispatcher portal pages integrate dedicated ZoneAvailability route, dashboard strip, ZoneTradeMatchPanel, and short refs", () => {
  const dashSrc = readSrc("src/pages/dispatcher/DispatcherDashboard.tsx");
  assert.doesNotMatch(dashSrc, /<LiveZoneAvailabilityBoard/, "Overview must not embed heavy 7-trade board");
  assert.match(dashSrc, /\/dispatcher\/availability/);
  assert.match(dashSrc, /Open Zone Board/);
  assert.match(dashSrc, /<ZoneTradeMatchPanel/);
  assert.match(dashSrc, /Mirpur 1/);
  assert.match(dashSrc, /Mirpur 2/);

  const zonePageSrc = readSrc("src/pages/dispatcher/ZoneAvailability.tsx");
  assert.match(zonePageSrc, /<LiveZoneAvailabilityBoard/);
  assert.match(zonePageSrc, /title="Zone Availability"/);

  const appSrc = readSrc("src/App.tsx");
  assert.match(appSrc, /path="\/dispatcher\/availability"/);
  assert.match(appSrc, /<ZoneAvailability/);

  const layoutSrc = readSrc("src/components/Layout.tsx");
  assert.match(layoutSrc, /label:\s*"Zone Availability"/);
  assert.match(layoutSrc, /path:\s*"\/dispatcher\/availability"/);

  const woSrc = readSrc("src/pages/dispatcher/WorkOrders.tsx");
  assert.match(woSrc, /<ZoneTradeMatchPanel/);
  assert.match(woSrc, /dispatcherService\.getTechnicianAvailability/);

  const srSrc = readSrc("src/pages/dispatcher/ServiceRequests.tsx");
  assert.match(srSrc, /<ZoneTradeMatchPanel/);
  assert.match(srSrc, /dispatcherService\.getTechnicianAvailability/);
  assert.match(srSrc, /formatShortRequestRef\(triageRequest\.id\)/);
  assert.match(srSrc, /Assign Technician/);
  assert.doesNotMatch(srSrc, /Triage breakdown:/);
  assert.doesNotMatch(srSrc, /Dispatcher intake & work order generation/);

  const svcSrc = readSrc("src/services/dispatcherService.ts");
  assert.match(svcSrc, /export function formatShortRequestRef\(/);

  const rosterSrc = readSrc("src/pages/dispatcher/TechnicianRoster.tsx");
  assert.match(rosterSrc, /"Mirpur 1"/);
  assert.match(rosterSrc, /"Mirpur 2"/);
});
