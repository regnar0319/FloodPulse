"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, ArrowRight, CloudRain, Droplets, LayoutGrid } from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { API_DATA_SHAPES, fetchApiData } from "@/lib/api-client";
import type { MapLayersResponse, OverviewResponse } from "@/lib/api-types";
import { isTimestampStale } from "@/lib/data-freshness";
import { formatIstDateTime, formatIstTime, getRainfallBand, padTwo } from "@/lib/format";
import { localityHref } from "@/lib/locality-selection";
import { useFreshnessClock } from "@/lib/use-freshness-clock";
import { EmptyPanel, ErrorPanel, LoadingGrid, PageHeader, RiskBadge } from "./ui-primitives";

const MumbaiLeafletMap = dynamic(() => import("./mumbai-leaflet-map"), {
  ssr: false,
  loading: () => (
    <div className="h-[340px] w-full animate-pulse rounded-xl border border-[#1e2d42] bg-[#0e1726]" />
  ),
});

export function OverviewView({ simulated }: { simulated: boolean }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const currentSearch = searchParams.toString();
  const requestedLocalityId = searchParams.get("locality");
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [mapData, setMapData] = useState<MapLayersResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mapError, setMapError] = useState<string | null>(null);
  const now = useFreshnessClock();
  const requestControllerRef = useRef<AbortController | null>(null);

  const loadData = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    setMapError(null);
    try {
      const [overviewResult, mapResult] = await Promise.allSettled([
        fetchApiData<OverviewResponse>("/api/overview", { signal }, API_DATA_SHAPES.overview),
        fetchApiData<MapLayersResponse>(
          "/api/map/layers?layers=markers,heatmap",
          { signal },
          API_DATA_SHAPES.mapLayers,
        ),
      ]);
      if (signal?.aborted) return;

      if (overviewResult.status === "fulfilled") {
        setOverview(overviewResult.value);
      } else {
        setOverview(null);
        setError(
          overviewResult.reason instanceof Error
            ? overviewResult.reason.message
            : "Failed to load overview.",
        );
      }

      if (mapResult.status === "fulfilled") {
        setMapData(mapResult.value);
      } else {
        setMapData(null);
        setMapError(
          mapResult.reason instanceof Error
            ? mapResult.reason.message
            : "Failed to load map layers.",
        );
      }
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    requestControllerRef.current = controller;
    void loadData(controller.signal);
    return () => {
      requestControllerRef.current?.abort();
      requestControllerRef.current = null;
    };
  }, [loadData]);

  function retryData() {
    requestControllerRef.current?.abort();
    const controller = new AbortController();
    requestControllerRef.current = controller;
    void loadData(controller.signal);
  }

  const headerRight = simulated ? (
    <span className="rounded-md border border-[#52dfcc]/35 bg-[#52dfcc]/10 px-3 py-1 text-[10px] font-semibold tracking-[0.12em] text-[#52dfcc] uppercase">
      Simulated snapshot
    </span>
  ) : null;

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader
          sectionNumber="01"
          title="Operations overview"
          subtitle="Citywide view: monitor rainfall, waterlogging and flood risk across Mumbai."
          rightSlot={headerRight}
        />
        <LoadingGrid cards={4} />
      </div>
    );
  }

  if (error || !overview) {
    return (
      <div className="space-y-6">
        <PageHeader
          sectionNumber="01"
          title="Operations overview"
          subtitle="Citywide view: monitor rainfall, waterlogging and flood risk across Mumbai."
          rightSlot={headerRight}
        />
        <ErrorPanel message={error ?? "No overview data available."} onRetry={retryData} />
      </div>
    );
  }

  const observedChartData = overview.rainfallTrend
    .filter((row) => row.kind === "observed")
    .map((row) => ({
      time: formatIstTime(row.observedAt),
      rainMmHr: row.rainMmHr,
    }));
  const observedRows = overview.rainfallTrend.filter((row) => row.kind === "observed");
  const observedTimeRange =
    observedRows.length === 0
      ? "No observed readings"
      : observedRows.length === 1
        ? `${formatIstTime(observedRows[0]?.observedAt)} IST`
        : `${formatIstTime(observedRows[0]?.observedAt)}–${formatIstTime(observedRows[observedRows.length - 1]?.observedAt)} IST`;

  const currentBand = overview.latestWeather
    ? getRainfallBand(overview.latestWeather.rainMmHr)
    : null;
  const weatherIsStale =
    now !== null &&
    overview.latestWeather !== null &&
    isTimestampStale(overview.latestWeather.observedAt, now);
  const topAlerts = overview.activeAlerts.slice(0, 3);
  const selectedLocality =
    mapData?.markers.find(
      (locality) => locality.id === requestedLocalityId || locality.slug === requestedLocalityId,
    ) ?? null;

  function preserveSearch(href: string): string {
    return currentSearch ? `${href}?${currentSearch}` : href;
  }

  return (
    <div className="space-y-5">
      <PageHeader
        sectionNumber="01"
        title="Operations overview"
        subtitle="Citywide view: monitor rainfall, waterlogging and flood risk across Mumbai."
        rightSlot={headerRight}
      />

      {/* Four KPI cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="fs-panel p-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-[#8fa1b8]">Total monitored zones</p>
              <p className="mt-2 text-3xl font-semibold tracking-tight text-[#eaf1f8]">
                {overview.totalZones}
              </p>
            </div>
            <div className="rounded-lg border border-[#52dfcc]/25 bg-[#52dfcc]/10 p-2 text-[#52dfcc]">
              <LayoutGrid className="h-4 w-4" aria-hidden="true" />
            </div>
          </div>
          <p className="mt-3 text-xs font-medium text-[#52dfcc]">
            Across {overview.wardCount} municipal wards
          </p>
        </div>

        <div className="fs-panel p-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-[#8fa1b8]">High-risk zones</p>
              <p className="mt-2 text-3xl font-semibold tracking-tight text-[#eaf1f8]">
                {padTwo(overview.highRiskCount)}
              </p>
            </div>
            <div className="rounded-lg border border-[#ff7d89]/25 bg-[#ff7d89]/10 p-2 text-[#ff7d89]">
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            </div>
          </div>
          <p className="mt-3 text-xs font-medium text-[#ff7d89]">
            {overview.watchlist.length} priority localities
          </p>
        </div>

        <div className="fs-panel p-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-[#8fa1b8]">Waterlogging reports</p>
              <p className="mt-2 text-3xl font-semibold tracking-tight text-[#eaf1f8]">
                {overview.totalReports}
              </p>
            </div>
            <div className="rounded-lg border border-[#ffbe66]/25 bg-[#ffbe66]/10 p-2 text-[#ffbe66]">
              <Droplets className="h-4 w-4" aria-hidden="true" />
            </div>
          </div>
          <p className="mt-3 text-xs font-medium text-[#ffbe66]">
            {overview.pendingReports} awaiting verification
          </p>
        </div>

        <div className="fs-panel p-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-[#8fa1b8]">Latest rainfall intensity</p>
              <p className="mt-2 text-3xl font-semibold tracking-tight text-[#eaf1f8]">
                {overview.latestWeather ? (
                  <>
                    {overview.latestWeather.rainMmHr}
                    <span className="ml-1.5 text-sm font-normal text-[#8fa1b8]">mm/hr</span>
                  </>
                ) : (
                  "Unavailable"
                )}
              </p>
            </div>
            <div className="rounded-lg border border-[#78baff]/25 bg-[#78baff]/10 p-2 text-[#78baff]">
              <CloudRain className="h-4 w-4" aria-hidden="true" />
            </div>
          </div>
          <p className="mt-3 text-xs font-medium text-[#78baff]">
            {currentBand
              ? `${currentBand.description} · citywide observation`
              : "No current citywide observation"}
          </p>
          {overview.latestWeather ? (
            <p className="mt-1 text-[10px] text-[#8fa1b8]">
              {formatIstDateTime(overview.latestWeather.observedAt)} · source:{" "}
              {overview.latestWeather.source}
              {weatherIsStale ? " · stale (>2 hours)" : ""}
            </p>
          ) : null}
        </div>
      </section>

      {/* Map + Chart / Alerts */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="fs-panel flex min-w-0 flex-col p-4 sm:p-5 lg:col-span-8">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#eaf1f8]">Flood risk map</h2>
              <p className="text-xs text-[#8fa1b8]">
                {selectedLocality?.name ?? "Mumbai metropolitan area"} · Locality risk markers
              </p>
            </div>
            <Link
              href={preserveSearch("/map")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2a3e58] bg-[#162336] px-3 py-1.5 text-xs font-medium text-[#eaf1f8] transition hover:border-[#52dfcc]/60 hover:text-[#52dfcc]"
            >
              Open risk map
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          {mapError ? (
            <ErrorPanel message={mapError} onRetry={retryData} />
          ) : mapData && mapData.markers.length > 0 ? (
            <MumbaiLeafletMap
              markers={mapData.markers}
              heatmap={mapData.heatmap}
              selectedLocalityId={selectedLocality?.id ?? null}
              showHeatmap
              compact
              heightClass="h-[340px]"
              onSelectLocality={(loc) => router.push(localityHref("/map", currentSearch, loc.id))}
            />
          ) : (
            <EmptyPanel
              title="No map markers"
              description={
                overview.totalZones === 0
                  ? "No monitored localities are currently available."
                  : "No localities returned from the map layers endpoint."
              }
            />
          )}

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#8fa1b8]">
            <div className="flex items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#ff7d89]" />
                High
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#ffbe66]" />
                Moderate
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#6fe0a5]" />
                Low
              </span>
            </div>
            <span>Select a locality for details{simulated ? " · Data simulated" : ""}</span>
          </div>
        </div>

        <div className="flex flex-col gap-4 lg:col-span-4">
          {/* Rainfall analytics */}
          <div className="fs-panel flex flex-col p-5">
            <div className="mb-3 flex items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-[#eaf1f8]">Rainfall analytics</h2>
                <p className="text-xs text-[#8fa1b8]">Observed intensity · {observedTimeRange}</p>
              </div>
              <span className="rounded-md border border-[#52dfcc]/30 bg-[#52dfcc]/10 px-2 py-1 text-[11px] font-medium text-[#52dfcc] whitespace-nowrap">
                {overview.calculated24hRainMm} mm / 24 h
              </span>
            </div>

            {observedChartData.length === 0 ? (
              <EmptyPanel
                title="No rainfall readings"
                description="Observed rainfall rows are not available."
              />
            ) : (
              <div className="h-[155px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={observedChartData}
                    margin={{ top: 8, right: 8, left: -24, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="fsRainFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#52dfcc" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#52dfcc" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke="#1e2d42" vertical={false} />
                    <XAxis
                      dataKey="time"
                      tick={{ fill: "#8fa1b8", fontSize: 10 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: "#8fa1b8", fontSize: 10 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#0c1420",
                        border: "1px solid #2a3e58",
                        borderRadius: "8px",
                        fontSize: "12px",
                        color: "#eaf1f8",
                      }}
                      formatter={(val) => [`${val ?? 0} mm/hr`, "Rainfall"]}
                    />
                    <Area
                      type="monotone"
                      dataKey="rainMmHr"
                      stroke="#52dfcc"
                      strokeWidth={2}
                      fill="url(#fsRainFill)"
                      dot={{ r: 3, fill: "#52dfcc", strokeWidth: 0 }}
                      activeDot={{ r: 5, fill: "#52dfcc" }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* Active alerts */}
          <div className="fs-panel flex flex-1 flex-col p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-[#eaf1f8]">Active alerts</h2>
                <p className="text-xs text-[#8fa1b8]">Latest warnings</p>
              </div>
              <Link
                href={preserveSearch("/alerts")}
                className="inline-flex items-center gap-1 rounded-lg border border-[#2a3e58] bg-[#162336] px-2.5 py-1 text-xs font-medium text-[#eaf1f8] transition hover:border-[#52dfcc]/60 hover:text-[#52dfcc]"
              >
                View alerts
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </Link>
            </div>

            {topAlerts.length === 0 ? (
              <p className="py-4 text-xs text-[#8fa1b8]">No active alerts at this time.</p>
            ) : (
              <ul className="space-y-2">
                {topAlerts.map((alert) => (
                  <li key={alert.id}>
                    <Link
                      href={preserveSearch("/alerts")}
                      className="flex items-center justify-between gap-2 rounded-lg border border-[#1e2d42] bg-[#0e1726] px-3 py-2.5 transition hover:border-[#2a3e58]"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                            alert.severity === "high" || alert.severity === "critical"
                              ? "bg-[#ff7d89]"
                              : alert.severity === "moderate"
                                ? "bg-[#ffbe66]"
                                : "bg-[#6fe0a5]"
                          }`}
                        />
                        <span className="truncate text-xs font-medium text-[#eaf1f8]">
                          {alert.localityName} · {alert.code}
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="text-[11px] text-[#8fa1b8]">
                          {formatIstTime(alert.issuedAt)} IST
                        </span>
                        <RiskBadge level={alert.severity} compact />
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      {/* High-risk watchlist */}
      <section className="fs-panel p-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-[#eaf1f8]">High-risk locations</h2>
          <span className="text-[10px] font-semibold tracking-[0.12em] text-[#ff7d89] uppercase">
            {overview.watchlist.length} priority localities
          </span>
        </div>

        {overview.watchlist.length === 0 ? (
          <EmptyPanel
            title={
              overview.totalZones === 0
                ? "No localities available"
                : overview.highRiskCount === 0
                  ? "No high-risk localities"
                  : "Watchlist unavailable"
            }
            description={
              overview.totalZones === 0
                ? "No monitored locality data is available from the overview API."
                : overview.highRiskCount === 0
                  ? "All monitored zones are currently below the high-risk threshold."
                  : `${overview.highRiskCount} high-risk zones were reported, but no watchlist rows were returned.`
            }
          />
        ) : (
          <>
            <ul className="space-y-2 md:hidden">
              {overview.watchlist.map((loc) => (
                <li key={loc.id} className="rounded-lg border border-[#1e2d42] bg-[#0e1726] p-3">
                  <div className="flex items-start justify-between gap-3">
                    <Link
                      href={localityHref("/map", currentSearch, loc.id)}
                      className="min-w-0 truncate text-sm font-medium text-[#eaf1f8] underline-offset-4 hover:text-[#52dfcc] hover:underline"
                    >
                      {loc.name}
                    </Link>
                    <RiskBadge level={loc.riskLevel} />
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-[#8fa1b8]">
                    <span>Rainfall: {loc.rainMmHr} mm/hr</span>
                    <span>Water level: {loc.waterLevelM.toFixed(2)} m</span>
                    <span className="col-span-2">Risk score: {loc.riskScore} / 100</span>
                  </div>
                </li>
              ))}
            </ul>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[600px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#1e2d42] text-[11px] font-medium text-[#8fa1b8]">
                    <th className="py-2.5 pr-4">Locality</th>
                    <th className="py-2.5 pr-4">Rainfall intensity</th>
                    <th className="py-2.5 pr-4">Water level</th>
                    <th className="py-2.5 pr-4">Risk score</th>
                    <th className="py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1e2d42]/70">
                  {overview.watchlist.map((loc) => (
                    <tr key={loc.id} className="transition hover:bg-[#162336]/60">
                      <td className="py-3 pr-4 font-medium text-[#eaf1f8]">
                        <Link
                          href={localityHref("/map", currentSearch, loc.id)}
                          className="rounded-sm underline-offset-4 transition hover:text-[#52dfcc] hover:underline focus-visible:ring-2 focus-visible:ring-[#52dfcc]/70 focus-visible:outline-none"
                        >
                          {loc.name}
                        </Link>
                      </td>
                      <td className="py-3 pr-4 text-[#c6d4e5]">{loc.rainMmHr} mm/hr</td>
                      <td className="py-3 pr-4 text-[#c6d4e5]">{loc.waterLevelM.toFixed(2)} m</td>
                      <td
                        className={`py-3 pr-4 font-medium ${
                          loc.riskLevel === "high"
                            ? "text-[#ff7d89]"
                            : loc.riskLevel === "moderate"
                              ? "text-[#ffbe66]"
                              : "text-[#6fe0a5]"
                        }`}
                      >
                        {loc.riskScore} / 100
                      </td>
                      <td className="py-3">
                        <RiskBadge level={loc.riskLevel} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
