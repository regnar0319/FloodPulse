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
import { API_DATA_SHAPES, ApiRequestError, fetchApiData, fetchApiEnvelope } from "@/lib/api-client";
import type { LocalitySummary, PredictionResponse } from "@/lib/api-types";
import { isTimestampStale } from "@/lib/data-freshness";
import { capitalize, formatIstDateTime } from "@/lib/format";
import { localityHref, resolveLocality } from "@/lib/locality-selection";
import { useFreshnessClock } from "@/lib/use-freshness-clock";
import { EmptyPanel, ErrorPanel, LoadingGrid, PageHeader, RiskBadge } from "./ui-primitives";

export function PredictionView({ simulated }: { simulated: boolean }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedLocality = searchParams.get("locality");

  const [localities, setLocalities] = useState<LocalitySummary[]>([]);
  const [localitiesLoading, setLocalitiesLoading] = useState(true);
  const [localitiesError, setLocalitiesError] = useState<string | null>(null);
  const [data, setData] = useState<PredictionResponse | null>(null);
  const [generatedAt, setGeneratedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestIdRef = useRef(0);
  const now = useFreshnessClock();

  const loadLocalities = useCallback(async (signal?: AbortSignal) => {
    setLocalitiesLoading(true);
    setLocalitiesError(null);
    try {
      setLocalities(
        await fetchApiData<LocalitySummary[]>(
          "/api/localities",
          { signal },
          API_DATA_SHAPES.localities,
        ),
      );
    } catch (err) {
      if (!signal?.aborted) {
        setLocalitiesError(err instanceof Error ? err.message : "Failed to load localities.");
      }
    } finally {
      if (!signal?.aborted) {
        setLocalitiesLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadLocalities(controller.signal);
    return () => controller.abort();
  }, [loadLocalities]);

  const selectedLocality =
    resolveLocality(localities, requestedLocality) ??
    (localitiesError &&
    requestedLocality &&
    (data?.locality.id === requestedLocality || data?.locality.slug === requestedLocality)
      ? data.locality
      : null);
  const predictionLocalityId =
    resolveLocality(localities, requestedLocality)?.id ??
    (localitiesError ? requestedLocality : null);

  useEffect(() => {
    const locality = resolveLocality(localities, requestedLocality);
    if (requestedLocality && locality && requestedLocality !== locality.id) {
      router.replace(localityHref("/prediction", searchParams.toString(), locality.id), {
        scroll: false,
      });
    }
  }, [localities, requestedLocality, router, searchParams]);

  const loadPrediction = useCallback(async (localityId: string, signal?: AbortSignal) => {
    const requestId = ++requestIdRef.current;
    setLoading(true);
    setError(null);
    setData(null);
    setGeneratedAt(null);
    try {
      const response = await fetchApiEnvelope<PredictionResponse>(
        `/api/predictions/${encodeURIComponent(localityId)}`,
        { signal },
        API_DATA_SHAPES.prediction,
      );
      if (requestId === requestIdRef.current) {
        setData(response.data);
        setGeneratedAt(response.meta.generatedAt);
      }
    } catch (err) {
      if (signal?.aborted || requestId !== requestIdRef.current) {
        return;
      }
      setError(
        err instanceof ApiRequestError && err.status === 404
          ? `Locality "${localityId}" was not found.`
          : err instanceof Error
            ? err.message
            : "Failed to load prediction.",
      );
    } finally {
      if (!signal?.aborted && requestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!predictionLocalityId) return;
    const controller = new AbortController();
    void loadPrediction(predictionLocalityId, controller.signal);
    return () => controller.abort();
  }, [predictionLocalityId, loadPrediction]);

  function handleSelectLocality(nextId: string) {
    router.replace(localityHref("/prediction", searchParams.toString(), nextId), { scroll: false });
  }

  const selectorLocalities =
    localities.length > 0
      ? localities
      : data
        ? [data.locality, ...data.vulnerableLocalities.filter((loc) => loc.id !== data.locality.id)]
        : [];
  const selectedOption = resolveLocality(selectorLocalities, requestedLocality);

  const headerRight = (
    <div className="flex flex-wrap items-center gap-2">
      <label className="sr-only" htmlFor="prediction-locality-select">
        Select locality
      </label>
      <select
        id="prediction-locality-select"
        value={selectedOption?.id ?? ""}
        disabled={localitiesLoading || selectorLocalities.length === 0}
        onChange={(e) => handleSelectLocality(e.target.value)}
        className="rounded-lg border border-[#2a3e58] bg-[#121d2d] px-3 py-1.5 text-xs font-medium text-[#eaf1f8] outline-none focus:border-[#52dfcc]/60"
      >
        {selectorLocalities.map((loc) => (
          <option key={loc.id} value={loc.id}>
            {loc.name} ({loc.wardCode})
          </option>
        ))}
      </select>
      {simulated ? (
        <span className="rounded-md border border-[#52dfcc]/35 bg-[#52dfcc]/10 px-3 py-1.5 text-[10px] font-semibold tracking-[0.12em] text-[#52dfcc] uppercase">
          Simulation mode
        </span>
      ) : null}
      <span className="rounded-md border border-[#ffbe66]/35 bg-[#ffbe66]/10 px-3 py-1.5 text-[10px] font-semibold tracking-[0.12em] text-[#ffbe66] uppercase">
        Illustrative model
      </span>
    </div>
  );

  if (localitiesError && !requestedLocality) {
    return (
      <div className="space-y-6">
        <PageHeader
          sectionNumber="04"
          title="Flood prediction"
          subtitle="Compare hyperlocal waterlogging risk and see what drives the estimate."
          rightSlot={headerRight}
        />
        <ErrorPanel message={localitiesError} onRetry={() => void loadLocalities()} />
      </div>
    );
  }

  if (!localitiesLoading && !localitiesError && localities.length === 0) {
    return (
      <div className="space-y-6">
        <PageHeader
          sectionNumber="04"
          title="Flood prediction"
          subtitle="Compare hyperlocal waterlogging risk and see what drives the estimate."
          rightSlot={headerRight}
        />
        <EmptyPanel
          title="No localities available"
          description="Prediction details need at least one locality from the API."
        />
      </div>
    );
  }

  if (
    localitiesLoading ||
    loading ||
    (!error &&
      data !== null &&
      selectedLocality !== null &&
      data.locality.id !== selectedLocality.id)
  ) {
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

  if (loading) {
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

  if (error || !data || !selectedLocality || data.locality.id !== selectedLocality.id) {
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
          onRetry={() => void loadPrediction(predictionLocalityId ?? selectedLocality?.id ?? "")}
        />
      </div>
    );
  }

  const loc = data.locality;
  const estimateLabel = data.probability !== null ? `${data.probability}%` : "Unavailable";
  const severityLabel = data.severity ? capitalize(data.severity) : "Unavailable";
  const localityDataIsStale = now !== null && isTimestampStale(loc.updatedAt, now);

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
          <p className="mt-3 text-xs text-[#8fa1b8]">{loc.name} · illustrative index</p>
          <p className="mt-1 text-[10px] text-[#8fa1b8]">
            Estimate generated {formatIstDateTime(generatedAt)}
          </p>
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
          <p className="text-xs text-[#8fa1b8]">
            Values stored for this locality; no inferred weighting.
          </p>

          {Object.keys(data.factors).length === 0 ? (
            <p className="mt-4 rounded-lg border border-[#1e2d42] bg-[#0e1726] p-3 text-xs text-[#8fa1b8]">
              No prediction factors were returned for {loc.name}.
            </p>
          ) : (
            <dl className="mt-5 space-y-3">
              {Object.entries(data.factors).map(([key, value]) => (
                <div
                  key={key}
                  className="flex items-start justify-between gap-4 border-b border-[#1e2d42]/70 pb-2 text-xs"
                >
                  <dt className="font-medium text-[#eaf1f8]">
                    {capitalize(key.replaceAll("_", " "))}
                  </dt>
                  <dd className="text-right text-[#8fa1b8]">{String(value)}</dd>
                </div>
              ))}
            </dl>
          )}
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
                          href={localityHref("/prediction", searchParams.toString(), item.id)}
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

          <div className="fs-panel flex flex-col gap-3 p-4 text-xs text-[#8fa1b8]">
            <div>
              <p className="font-medium text-[#c6d4e5]">
                Locality data updated {formatIstDateTime(loc.updatedAt)}
              </p>
              <p className={localityDataIsStale ? "mt-1 text-[#ffbe66]" : "mt-1"}>
                {localityDataIsStale
                  ? "Stale data: this record is older than 2 hours."
                  : "Record age is within the 2-hour freshness window."}
              </p>
            </div>
            <div className="flex items-start gap-2.5">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#78baff]" aria-hidden="true" />
              <p>
                Illustrative prototype outputs, not a validated public safety forecast. Do not use
                for emergency dispatch decisions without field verification.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
