"use client";

import { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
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
import type { ApiResponseEnvelope, MapLayersResponse, OverviewResponse } from "@/lib/api-types";
import { formatIstTime, getRainfallBand, padTwo } from "@/lib/format";
import { EmptyPanel, ErrorPanel, LoadingGrid, PageHeader, RiskBadge } from "./ui-primitives";

const MumbaiLeafletMap = dynamic(() => import("./mumbai-leaflet-map"), {
  ssr: false,
  loading: () => (
    <div className="h-[340px] w-full animate-pulse rounded-xl border border-[#1e2d42] bg-[#0e1726]" />
  ),
});

export function OverviewView({ simulated }: { simulated: boolean }) {
  const router = useRouter();
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [mapData, setMapData] = useState<MapLayersResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ovRes, mapRes] = await Promise.all([
        fetch("/api/overview"),
        fetch("/api/map/layers?layers=markers,heatmap"),
      ]);
      if (!ovRes.ok || !mapRes.ok) {
        throw new Error("Could not fetch overview metrics from the server.");
      }
      const ovJson = (await ovRes.json()) as ApiResponseEnvelope<OverviewResponse>;
      const mapJson = (await mapRes.json()) as ApiResponseEnvelope<MapLayersResponse>;
      setOverview(ovJson.data);
      setMapData(mapJson.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load overview.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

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
          subtitle="Monitor rainfall, waterlogging and local flood risk across Mumbai."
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
          subtitle="Monitor rainfall, waterlogging and local flood risk across Mumbai."
          rightSlot={headerRight}
        />
        <ErrorPanel
          message={error ?? "No overview data available."}
          onRetry={() => void loadData()}
        />
      </div>
    );
  }

  const observedChartData = overview.rainfallTrend
    .filter((row) => row.kind === "observed")
    .map((row) => ({
      time: formatIstTime(row.observedAt),
      rainMmHr: row.rainMmHr,
    }));

  const currentBand = getRainfallBand(overview.currentRainMmHr);
  const topAlerts = overview.activeAlerts.slice(0, 3);

  return (
    <div className="space-y-5">
      <PageHeader
        sectionNumber="01"
        title="Operations overview"
        subtitle="Monitor rainfall, waterlogging and local flood risk across Mumbai."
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
              <p className="text-xs font-medium text-[#8fa1b8]">Rainfall intensity</p>
              <p className="mt-2 text-3xl font-semibold tracking-tight text-[#eaf1f8]">
                {overview.currentRainMmHr}
                <span className="ml-1.5 text-sm font-normal text-[#8fa1b8]">mm/hr</span>
              </p>
            </div>
            <div className="rounded-lg border border-[#78baff]/25 bg-[#78baff]/10 p-2 text-[#78baff]">
              <CloudRain className="h-4 w-4" aria-hidden="true" />
            </div>
          </div>
          <p className="mt-3 text-xs font-medium text-[#78baff]">
            {currentBand.description} · last hour
          </p>
        </div>
      </section>

      {/* Map + Chart / Alerts */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="fs-panel flex flex-col p-5 lg:col-span-8">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#eaf1f8]">Flood risk map</h2>
              <p className="text-xs text-[#8fa1b8]">
                Mumbai metropolitan area · Locality risk markers
              </p>
            </div>
            <Link
              href="/map"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2a3e58] bg-[#162336] px-3 py-1.5 text-xs font-medium text-[#eaf1f8] transition hover:border-[#52dfcc]/60 hover:text-[#52dfcc]"
            >
              Open risk map
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          {mapData && mapData.markers.length > 0 ? (
            <MumbaiLeafletMap
              markers={mapData.markers}
              heatmap={mapData.heatmap}
              showHeatmap
              compact
              heightClass="h-[340px]"
              onSelectLocality={(loc) => router.push(`/map?locality=${encodeURIComponent(loc.id)}`)}
            />
          ) : (
            <EmptyPanel
              title="No map markers"
              description="No localities returned from the map layers endpoint."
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
                <p className="text-xs text-[#8fa1b8]">Observed intensity · 04:00–09:00 IST</p>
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
                href="/alerts"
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
                      href="/alerts"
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
            Priority watchlist
          </span>
        </div>

        {overview.watchlist.length === 0 ? (
          <EmptyPanel
            title="No high-risk localities"
            description="All monitored zones are currently below high-risk threshold."
          />
        ) : (
          <div className="overflow-x-auto">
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
                        href={`/map?locality=${encodeURIComponent(loc.id)}`}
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
        )}
      </section>
    </div>
  );
}
