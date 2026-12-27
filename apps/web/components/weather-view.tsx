"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, ArrowRight, CloudRain, Droplets, Info, Thermometer } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { API_DATA_SHAPES, fetchApiData } from "@/lib/api-client";
import type { WeatherReadingDto, WeatherResponse } from "@/lib/api-types";
import { isTimestampStale } from "@/lib/data-freshness";
import { formatIstDateTime, formatIstTime, getRainfallBand, RAINFALL_BANDS } from "@/lib/format";
import { useFreshnessClock } from "@/lib/use-freshness-clock";
import { EmptyPanel, ErrorPanel, LoadingGrid, PageHeader } from "./ui-primitives";

export function WeatherView({ simulated }: { simulated: boolean }) {
  const searchParams = useSearchParams();
  const currentSearch = searchParams.toString();
  const [data, setData] = useState<WeatherResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const now = useFreshnessClock();

  const loadWeather = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      setData(
        await fetchApiData<WeatherResponse>("/api/weather", { signal }, API_DATA_SHAPES.weather),
      );
    } catch (err) {
      if (!signal?.aborted) {
        setError(err instanceof Error ? err.message : "Failed to load weather data.");
      }
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadWeather(controller.signal);
    return () => controller.abort();
  }, [loadWeather]);

  const headerRight = simulated ? (
    <span className="rounded-md border border-[#52dfcc]/35 bg-[#52dfcc]/10 px-3 py-1 text-[10px] font-semibold tracking-[0.12em] text-[#52dfcc] uppercase">
      Simulation mode
    </span>
  ) : null;

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader
          sectionNumber="03"
          title="Weather monitoring"
          subtitle="Track rainfall intensity and the next six hours of precipitation."
          rightSlot={headerRight}
        />
        <LoadingGrid cards={4} />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="space-y-6">
        <PageHeader
          sectionNumber="03"
          title="Weather monitoring"
          subtitle="Track rainfall intensity and the next six hours of precipitation."
          rightSlot={headerRight}
        />
        <ErrorPanel
          message={error ?? "No weather data available."}
          onRetry={() => void loadWeather()}
        />
      </div>
    );
  }

  const current = data.current;
  const currentBand = current ? getRainfallBand(current.rainMmHr) : null;
  const latestObserved = data.observed.at(-1) ?? null;
  const currentIsStale =
    now !== null && current !== null && isTimestampStale(current.observedAt, now);
  const timeRange = (rows: WeatherReadingDto[]) => {
    if (rows.length === 0) {
      return "No readings";
    }
    const first = rows[0];
    const last = rows[rows.length - 1];
    if (!first || !last) {
      return "No readings";
    }
    return first === last
      ? `${formatIstTime(first.observedAt)} IST`
      : `${formatIstTime(first.observedAt)}–${formatIstTime(last.observedAt)} IST`;
  };

  const chartData = [...data.observed, ...data.forecast].map((row) => ({
    time: formatIstTime(row.observedAt),
    rainMmHr: row.rainMmHr,
    kind: row.kind,
  }));

  const dividerTime =
    data.observed.length > 0
      ? formatIstTime(data.observed[data.observed.length - 1]?.observedAt)
      : null;

  const peakForecast = data.forecast.reduce(
    (best, row) => (!best || row.rainMmHr > best.rainMmHr ? row : best),
    data.forecast[0] ?? null,
  );

  return (
    <div className="space-y-5">
      <PageHeader
        sectionNumber="03"
        title="Weather monitoring"
        subtitle="Track rainfall intensity and the next six hours of precipitation."
        rightSlot={headerRight}
      />

      {/* Four metric cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="fs-panel p-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-[#8fa1b8]">Latest observed rainfall</p>
              <p className="mt-2 text-3xl font-semibold tracking-tight text-[#eaf1f8]">
                {current ? `${current.rainMmHr} mm/hr` : "Unavailable"}
              </p>
            </div>
            <div className="rounded-lg border border-[#52dfcc]/25 bg-[#52dfcc]/10 p-2 text-[#52dfcc]">
              <CloudRain className="h-4 w-4" aria-hidden="true" />
            </div>
          </div>
          <p className="mt-3 text-xs font-medium text-[#52dfcc]">
            {current && currentBand
              ? `${currentBand.label} · ${formatIstTime(current.observedAt)} IST`
              : "No current reading"}
          </p>
          {current ? (
            <p className="mt-1 text-[10px] text-[#8fa1b8]">Source: {current.source}</p>
          ) : null}
        </div>

        <div className="fs-panel p-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-[#8fa1b8]">24-hour accumulation</p>
              <p className="mt-2 text-3xl font-semibold tracking-tight text-[#eaf1f8]">
                {data.observed.length > 0 ? `${data.calculated24hRainMm} mm` : "Unavailable"}
              </p>
            </div>
            <div className="rounded-lg border border-[#78baff]/25 bg-[#78baff]/10 p-2 text-[#78baff]">
              <Droplets className="h-4 w-4" aria-hidden="true" />
            </div>
          </div>
          <p className="mt-3 text-xs font-medium text-[#78baff]">
            {latestObserved
              ? `Observed rows through ${formatIstDateTime(latestObserved.observedAt)} · Mumbai`
              : "No observed rainfall rows · Mumbai"}
          </p>
        </div>

        <div className="fs-panel p-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-[#8fa1b8]">Air temperature</p>
              <p className="mt-2 text-3xl font-semibold tracking-tight text-[#eaf1f8]">
                {current ? `${current.temperatureC} °C` : "—"}
              </p>
            </div>
            <div className="rounded-lg border border-[#6fe0a5]/25 bg-[#6fe0a5]/10 p-2 text-[#6fe0a5]">
              <Thermometer className="h-4 w-4" aria-hidden="true" />
            </div>
          </div>
          <p className="mt-3 text-xs font-medium text-[#6fe0a5]">
            Humidity {current ? `${current.humidityPct}%` : "—"}
          </p>
        </div>

        <div className="fs-panel p-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-[#8fa1b8]">Weather conditions</p>
              <p className="mt-2 text-3xl font-semibold tracking-tight text-[#eaf1f8]">
                {currentBand ? `${currentBand.label} rain` : "Unavailable"}
              </p>
            </div>
            <div className="rounded-lg border border-[#ffbe66]/25 bg-[#ffbe66]/10 p-2 text-[#ffbe66]">
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            </div>
          </div>
          <p className="mt-3 text-xs font-medium text-[#ffbe66]">
            {current
              ? `${current.windDirection} wind · ${current.windKmh} km/h`
              : "Wind unavailable"}
          </p>
        </div>
      </section>

      {currentIsStale ? (
        <div
          role="status"
          className="rounded-lg border border-[#ffbe66]/40 bg-[#ffbe66]/8 px-4 py-3 text-xs text-[#ffbe66]"
        >
          The latest observation is stale (older than 2 hours). Last captured at{" "}
          {formatIstDateTime(current?.observedAt)}. Source: {current?.source}.
        </div>
      ) : null}

      {/* Hourly precipitation chart + Next 6 hours */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="fs-panel flex flex-col p-5 lg:col-span-8">
          <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#eaf1f8]">Hourly precipitation</h2>
              <p className="text-xs text-[#8fa1b8]">
                Observed ({timeRange(data.observed)}) and forecast ({timeRange(data.forecast)}) ·
                mm/hr
              </p>
            </div>
            <div className="flex items-center gap-4 text-[11px] text-[#c6d4e5]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#52dfcc]" />
                Observed
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#466387]" />
                Forecast
              </span>
            </div>
          </div>

          {chartData.length === 0 ? (
            <EmptyPanel
              title="No hourly readings"
              description="No observed or forecast weather records were returned."
            />
          ) : (
            <div className="h-[280px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 12, right: 12, left: -20, bottom: 0 }}>
                  <CartesianGrid stroke="#1e2d42" vertical={false} />
                  <XAxis
                    dataKey="time"
                    tick={{ fill: "#8fa1b8", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: "#8fa1b8", fontSize: 11 }}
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
                    formatter={(val, _name, item) => [
                      `${val ?? 0} mm/hr`,
                      item.payload?.kind === "observed" ? "Observed" : "Forecast",
                    ]}
                  />
                  {dividerTime ? (
                    <ReferenceLine x={dividerTime} stroke="#647892" strokeDasharray="4 4" />
                  ) : null}
                  <Bar dataKey="rainMmHr" radius={[5, 5, 0, 0]} maxBarSize={32}>
                    {chartData.map((entry, index) => (
                      <Cell
                        key={`${entry.time}-${index}`}
                        fill={entry.kind === "observed" ? "#52dfcc" : "#466387"}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="fs-panel flex flex-col p-5 lg:col-span-4">
          <h2 className="text-base font-semibold text-[#eaf1f8]">Next six hours</h2>
          <p className="text-xs text-[#8fa1b8]">Forecast · {timeRange(data.forecast)}</p>

          {data.forecast.length === 0 ? (
            <EmptyPanel
              title="No forecast data"
              description="Forecast readings are currently unavailable."
            />
          ) : (
            <ul className="mt-4 space-y-2">
              {data.forecast.map((row) => {
                const band = getRainfallBand(row.rainMmHr);
                const badgeClass =
                  band.key === "extreme"
                    ? "border-[#ff7d89]/40 bg-[#ff7d89]/12 text-[#ff7d89]"
                    : band.key === "heavy"
                      ? "border-[#ffbe66]/40 bg-[#ffbe66]/12 text-[#ffbe66]"
                      : band.key === "moderate"
                        ? "border-[#78baff]/40 bg-[#78baff]/12 text-[#78baff]"
                        : "border-[#6fe0a5]/40 bg-[#6fe0a5]/12 text-[#6fe0a5]";
                return (
                  <li
                    key={row.id}
                    className="flex items-center justify-between rounded-lg border border-[#1e2d42] bg-[#0e1726] px-3 py-2.5 text-xs"
                  >
                    <div className="flex items-center gap-3">
                      <CloudRain className="h-3.5 w-3.5 text-[#78baff]" aria-hidden="true" />
                      <span className="font-medium text-[#c6d4e5]">
                        {formatIstTime(row.observedAt)}
                      </span>
                      <span className="font-semibold text-[#eaf1f8]">{row.rainMmHr} mm/hr</span>
                    </div>
                    <span
                      className={`rounded border px-2 py-0.5 text-[10px] font-medium ${badgeClass}`}
                    >
                      {band.label}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      {/* Intensity bands + Takeaway */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="fs-panel p-5 lg:col-span-8">
          <h2 className="text-base font-semibold text-[#eaf1f8]">
            Rainfall intensity classification
          </h2>
          <p className="text-xs text-[#8fa1b8]">Illustrative hourly bands for this exercise</p>

          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {RAINFALL_BANDS.map((band) => {
              const isCurrent = currentBand !== null && band.key === currentBand.key;
              return (
                <div
                  key={band.key}
                  className={`rounded-xl border p-3.5 ${
                    isCurrent
                      ? "border-[#ffbe66]/60 bg-[#ffbe66]/8"
                      : "border-[#1e2d42] bg-[#0e1726]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="h-0.5 w-5 rounded-full"
                      style={{ backgroundColor: band.accentVar }}
                    />
                    {isCurrent ? (
                      <span className="rounded bg-[#ffbe66]/20 px-1.5 py-0.5 text-[9px] font-semibold tracking-[0.08em] text-[#ffbe66] uppercase">
                        Now
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-2.5 text-sm font-semibold text-[#eaf1f8]">{band.label}</p>
                  <p className="mt-0.5 text-xs text-[#8fa1b8]">{band.rangeLabel}</p>
                </div>
              );
            })}
          </div>
          <p className="mt-3 text-xs font-medium text-[#ffbe66]">
            {current && currentBand
              ? `Current reading: ${current.rainMmHr} mm/hr · ${currentBand.description}`
              : "Current reading: Unavailable"}
          </p>
        </div>

        <div className="fs-panel flex flex-col justify-between p-5 lg:col-span-4">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-[#eaf1f8]">
              <Info className="h-4 w-4 text-[#78baff]" aria-hidden="true" />
              <h2>Monitoring takeaway</h2>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-[#c6d4e5]">
              {peakForecast
                ? `The forecast peaks at ${peakForecast.rainMmHr} mm/hr at ${formatIstTime(peakForecast.observedAt)} IST (${getRainfallBand(peakForecast.rainMmHr).label.toLowerCase()} band) before easing. Compare rainfall exposure with locality-level flood risk.`
                : "Forecast data is unavailable to compute a peak rainfall window."}
            </p>
          </div>
          <Link
            href={currentSearch ? `/map?${currentSearch}` : "/map"}
            className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#52dfcc] px-4 py-2.5 text-xs font-semibold text-[#0c1420] transition hover:bg-[#6ae8d7]"
          >
            Review the flood risk map
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </section>
    </div>
  );
}
