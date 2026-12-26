"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, Droplets, Info, LayoutGrid } from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ApiResponseEnvelope, LocalitySummary, PredictionResponse } from "@/lib/api-types";
import { capitalize } from "@/lib/format";
import { EmptyPanel, ErrorPanel, LoadingGrid, PageHeader, RiskBadge } from "./ui-primitives";

function clampPct(value: number): number {
  return Math.max(8, Math.min(100, Math.round(value)));
}

export function PredictionView({ simulated }: { simulated: boolean }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedLocality = searchParams.get("locality") ?? "dadar";

  const [localities, setLocalities] = useState<LocalitySummary[]>([]);
  const [selectedId, setSelectedId] = useState<string>(requestedLocality);
  const [data, setData] = useState<PredictionResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const reqIdRef = useRef(0);

  useEffect(() => {
    if (requestedLocality) {
      setSelectedId(requestedLocality);
    }
  }, [requestedLocality]);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/localities", { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((json: ApiResponseEnvelope<LocalitySummary[]> | null) => {
        if (json?.data) {
          setLocalities(json.data);
        }
      })
      .catch(() => {
        // Non-fatal: selector falls back to vulnerable list if available.
      });
    return () => controller.abort();
  }, []);

  const loadPrediction = useCallback(async (localityId: string) => {
    const requestId = ++reqIdRef.current;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/predictions/${encodeURIComponent(localityId)}`);
      if (res.status === 404) {
        throw new Error(`Locality "${localityId}" was not found.`);
      }
      if (!res.ok) {
        throw new Error("Could not load prediction details.");
      }
      const json = (await res.json()) as ApiResponseEnvelope<PredictionResponse>;
      if (requestId === reqIdRef.current) {
        setData(json.data);
      }
    } catch (err) {
      if (requestId === reqIdRef.current) {
        setError(err instanceof Error ? err.message : "Failed to load prediction.");
      }
    } finally {
      if (requestId === reqIdRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadPrediction(selectedId);
  }, [selectedId, loadPrediction]);

  function handleSelectLocality(nextId: string) {
    setSelectedId(nextId);
    router.replace(`/prediction?locality=${encodeURIComponent(nextId)}`, { scroll: false });
  }

  const fallbackOptionsMap = new Map<string, LocalitySummary>();
  if (data) {
    fallbackOptionsMap.set(data.locality.id, data.locality);
    for (const item of data.vulnerableLocalities) {
      if (!fallbackOptionsMap.has(item.id)) {
        fallbackOptionsMap.set(item.id, item);
      }
    }
  }
  const selectorOptions =
    localities.length > 0 ? localities : Array.from(fallbackOptionsMap.values());
  const selectedOptionValue =
    selectorOptions.find((loc) => loc.id === selectedId || loc.slug === selectedId)?.id ??
    selectedId;

  const headerRight = (
    <div className="flex flex-wrap items-center gap-2">
      <label className="sr-only" htmlFor="prediction-locality-select">
        Select locality
      </label>
      <select
        id="prediction-locality-select"
        value={selectedOptionValue}
        onChange={(e) => handleSelectLocality(e.target.value)}
        className="rounded-lg border border-[#2a3e58] bg-[#121d2d] px-3 py-1.5 text-xs font-medium text-[#eaf1f8] outline-none focus:border-[#52dfcc]/60"
      >
        {selectorOptions.map((loc) => (
          <option key={loc.id} value={loc.id}>
            {loc.name} ({loc.wardCode})
          </option>
        ))}
      </select>
      {simulated ? (
        <span className="rounded-md border border-[#52dfcc]/35 bg-[#52dfcc]/10 px-3 py-1.5 text-[10px] font-semibold tracking-[0.12em] text-[#52dfcc] uppercase">
          Illustrative model
        </span>
      ) : null}
    </div>
  );

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <PageHeader
          sectionNumber="04"
          title="Flood prediction"
          subtitle="Compare hyperlocal waterlogging risk and see what drives the estimate."
          rightSlot={headerRight}
        />
        <LoadingGrid cards={3} />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="space-y-6">
        <PageHeader
          sectionNumber="04"
          title="Flood prediction"
          subtitle="Compare hyperlocal waterlogging risk and see what drives the estimate."
          rightSlot={headerRight}
        />
        <ErrorPanel
          message={error ?? "No prediction data available."}
          onRetry={() => void loadPrediction(selectedId)}
        />
      </div>
    );
  }

  const loc = data.locality;
  const estimateLabel = data.probability !== null ? `${data.probability}%` : "Unavailable";
  const severityLabel = data.severity ? capitalize(data.severity) : "Unavailable";

  const drainageInfluence =
    loc.drainageStatus === "critical"
      ? 95
      : loc.drainageStatus === "blocked"
        ? 85
        : loc.drainageStatus === "constrained"
          ? 65
          : 25;

  const factorBars = [
    {
      label: "Rainfall intensity",
      valueText: `${loc.rainMmHr} mm/hr`,
      pct: clampPct(loc.rainMmHr),
      color: "#ff7d89",
    },
    {
      label: "Ground elevation",
      valueText: `${loc.elevationM} m above MSL`,
      pct: clampPct(100 - loc.elevationM * 4),
      color: "#ffbe66",
    },
    {
      label: "Drainage capacity",
      valueText: capitalize(loc.drainageStatus),
      pct: drainageInfluence,
      color: "#ffbe66",
    },
    {
      label: "Historical flooding",
      valueText: `${loc.floodHistoryYears} of ${loc.floodHistoryTotalYears} monsoons`,
      pct: clampPct((loc.floodHistoryYears / Math.max(1, loc.floodHistoryTotalYears)) * 100),
      color: "#78baff",
    },
    {
      label: "Water-level reading",
      valueText: `${loc.waterLevelM.toFixed(2)} m`,
      pct: clampPct((loc.waterLevelM / 0.6) * 100),
      color: "#52dfcc",
    },
  ];

  const scenarioPoint = data.probability !== null ? { x: loc.rainMmHr, y: data.probability } : null;

  return (
    <div className="space-y-5">
      <PageHeader
        sectionNumber="04"
        title="Flood prediction"
        subtitle="Compare hyperlocal waterlogging risk and see what drives the estimate."
        rightSlot={headerRight}
      />

      {/* Three summary cards */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="fs-panel p-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-[#8fa1b8]">
                Waterlogging estimate (illustrative)
              </p>
              <p className="mt-2 text-3xl font-semibold text-[#ff7d89]">{estimateLabel}</p>
            </div>
            <div className="rounded-lg border border-[#ff7d89]/25 bg-[#ff7d89]/10 p-2 text-[#ff7d89]">
              <Droplets className="h-4 w-4" aria-hidden="true" />
            </div>
          </div>
          <p className="mt-3 text-xs text-[#8fa1b8]">{loc.name} · next 2 hours</p>
        </div>

        <div className="fs-panel p-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-[#8fa1b8]">Predicted severity</p>
              <p className="mt-2 text-3xl font-semibold text-[#ff7d89]">{severityLabel}</p>
            </div>
            <div className="rounded-lg border border-[#ff7d89]/25 bg-[#ff7d89]/10 p-2 text-[#ff7d89]">
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            </div>
          </div>
          <p className="mt-3 text-xs text-[#8fa1b8]">
            {loc.name} · {capitalize(loc.currentStatus)}
          </p>
        </div>

        <div className="fs-panel p-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-[#8fa1b8]">Risk classification</p>
              <p
                className={`mt-2 text-3xl font-semibold ${
                  loc.riskLevel === "high"
                    ? "text-[#ff7d89]"
                    : loc.riskLevel === "moderate"
                      ? "text-[#ffbe66]"
                      : "text-[#6fe0a5]"
                }`}
              >
                {capitalize(loc.riskLevel)}
              </p>
            </div>
            <div className="rounded-lg border border-[#ffbe66]/25 bg-[#ffbe66]/10 p-2 text-[#ffbe66]">
              <LayoutGrid className="h-4 w-4" aria-hidden="true" />
            </div>
          </div>
          <p className="mt-3 text-xs text-[#8fa1b8]">
            {loc.name} · {loc.riskScore}/100 risk score
          </p>
        </div>
      </section>

      {/* Curve + Factors */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="fs-panel flex flex-col p-5 lg:col-span-8">
          <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#eaf1f8]">
                Rainfall vs. waterlogging risk
              </h2>
              <p className="text-xs text-[#8fa1b8]">
                Illustrative relationship · rainfall intensity vs. estimated index
              </p>
            </div>
            <span className="rounded-md border border-[#ff7d89]/35 bg-[#ff7d89]/10 px-2.5 py-1 text-[10px] font-semibold tracking-[0.1em] text-[#ff7d89] uppercase">
              {loc.name} scenario
            </span>
          </div>

          {data.curvePoints.length === 0 ? (
            <EmptyPanel
              title="No curve points"
              description="Illustrative curve data is not available."
            />
          ) : (
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={data.curvePoints}
                  margin={{ top: 16, right: 20, left: -16, bottom: 8 }}
                >
                  <defs>
                    <linearGradient id="fsPredFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#52dfcc" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#52dfcc" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#1e2d42" vertical={false} />
                  <XAxis
                    type="number"
                    dataKey="rainfallMmHr"
                    domain={[0, 100]}
                    tick={{ fill: "#8fa1b8", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    unit=" mm/h"
                  />
                  <YAxis
                    domain={[0, 100]}
                    tick={{ fill: "#8fa1b8", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    unit="%"
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0c1420",
                      border: "1px solid #2a3e58",
                      borderRadius: "8px",
                      fontSize: "12px",
                      color: "#eaf1f8",
                    }}
                    formatter={(val) => [`${val ?? 0}%`, "Estimated index (illustrative)"]}
                    labelFormatter={(label) => `${label} mm/hr`}
                  />
                  <Area
                    type="monotone"
                    dataKey="estimatedRiskPct"
                    stroke="#52dfcc"
                    strokeWidth={2.5}
                    fill="url(#fsPredFill)"
                  />
                  {scenarioPoint ? (
                    <ReferenceDot
                      x={scenarioPoint.x}
                      y={scenarioPoint.y}
                      r={6}
                      fill="#ff7d89"
                      stroke="#0c1420"
                      strokeWidth={2}
                    />
                  ) : null}
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
          {scenarioPoint ? (
            <p className="mt-2 text-xs text-[#8fa1b8]">
              Highlighted scenario:{" "}
              <span className="font-medium text-[#ff7d89]">
                {scenarioPoint.x} mm/hr · {scenarioPoint.y}% (illustrative)
              </span>
            </p>
          ) : null}
        </div>

        <div className="fs-panel p-5 lg:col-span-4">
          <h2 className="text-base font-semibold text-[#eaf1f8]">
            What drives {loc.name}&apos;s risk
          </h2>
          <p className="text-xs text-[#8fa1b8]">Illustrative contributors · relative influence</p>

          <ul className="mt-5 space-y-4">
            {factorBars.map((factor) => (
              <li key={factor.label}>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#eaf1f8]">{factor.label}</span>
                  <span className="text-[#8fa1b8]">{factor.valueText}</span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#1e2d42]">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${factor.pct}%`, backgroundColor: factor.color }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Vulnerable localities + Historical comparison */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="fs-panel p-5 lg:col-span-8">
          <h2 className="text-base font-semibold text-[#eaf1f8]">Most vulnerable localities</h2>
          <p className="text-xs text-[#8fa1b8]">Ranked by risk score</p>

          {data.vulnerableLocalities.length === 0 ? (
            <EmptyPanel
              title="No localities"
              description="No vulnerable localities returned from the API."
            />
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[540px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#1e2d42] text-[11px] font-medium text-[#8fa1b8]">
                    <th className="py-2.5 pr-4">Locality</th>
                    <th className="py-2.5 pr-4">Rainfall</th>
                    <th className="py-2.5 pr-4">Estimate</th>
                    <th className="py-2.5 pr-4">Risk score</th>
                    <th className="py-2.5">Risk class</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1e2d42]/70">
                  {data.vulnerableLocalities.map((item) => (
                    <tr
                      key={item.id}
                      className={`transition hover:bg-[#162336]/60 ${
                        item.id === loc.id ? "bg-[#52dfcc]/6" : ""
                      }`}
                    >
                      <td className="py-3 pr-4 font-medium text-[#eaf1f8]">
                        <Link
                          href={`/prediction?locality=${encodeURIComponent(item.id)}`}
                          className="rounded-sm hover:text-[#52dfcc] hover:underline focus-visible:ring-2 focus-visible:ring-[#52dfcc]/70 focus-visible:outline-none"
                        >
                          {item.name}
                        </Link>
                      </td>
                      <td className="py-3 pr-4 text-[#c6d4e5]">{item.rainMmHr} mm/hr</td>
                      <td className="py-3 pr-4 font-medium text-[#52dfcc]">{item.probability}%</td>
                      <td className="py-3 pr-4 font-medium text-[#eaf1f8]">
                        {item.riskScore} / 100
                      </td>
                      <td className="py-3">
                        <RiskBadge level={item.riskLevel} compact />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-4 lg:col-span-4">
          <div className="fs-panel p-5">
            <h2 className="text-base font-semibold text-[#eaf1f8]">Historical flood comparison</h2>
            <p className="text-xs text-[#8fa1b8]">Illustrative {loc.name} monsoon events</p>

            {data.historicalComparison.length === 0 ? (
              <p className="mt-4 rounded-lg border border-[#1e2d42] bg-[#0e1726] p-3 text-xs text-[#8fa1b8]">
                No illustrative historical comparison records for {loc.name}.
              </p>
            ) : (
              <div className="mt-4 grid grid-cols-3 gap-3">
                {data.historicalComparison.map((row, idx) => (
                  <div
                    key={row.id}
                    className="rounded-lg border border-[#1e2d42] bg-[#0e1726] p-3 text-center"
                  >
                    <p className="text-[11px] text-[#8fa1b8]">{row.year}</p>
                    <p
                      className={`mt-1 text-xl font-semibold ${
                        idx === data.historicalComparison.length - 1
                          ? "text-[#ff7d89]"
                          : "text-[#eaf1f8]"
                      }`}
                    >
                      {row.value}%
                    </p>
                    <p className="mt-0.5 text-[9px] font-medium tracking-[0.06em] text-[#647892] uppercase">
                      {row.label}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="fs-panel flex items-start gap-2.5 p-4 text-xs text-[#8fa1b8]">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#78baff]" aria-hidden="true" />
            <p>
              Illustrative prototype outputs, not a validated public safety forecast. Do not use for
              emergency dispatch decisions without field verification.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
