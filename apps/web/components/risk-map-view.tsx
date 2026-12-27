"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { API_DATA_SHAPES, fetchApiData } from "@/lib/api-client";
import type {
  LocalitySummary,
  MapLayersResponse,
  PredictionResponse,
  RiskLevel,
} from "@/lib/api-types";
import { isTimestampStale } from "@/lib/data-freshness";
import { capitalize, formatIstDateTime } from "@/lib/format";
import { localityHref, resolveLocality } from "@/lib/locality-selection";
import { useFreshnessClock } from "@/lib/use-freshness-clock";
import { EmptyPanel, ErrorPanel, LoadingGrid, PageHeader, RiskBadge } from "./ui-primitives";

const MumbaiLeafletMap = dynamic(() => import("./mumbai-leaflet-map"), {
  ssr: false,
  loading: () => (
    <div className="h-[520px] w-full animate-pulse rounded-xl border border-[#1e2d42] bg-[#0e1726]" />
  ),
});

type RiskFilter = "all" | RiskLevel;

export function RiskMapView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const currentSearch = searchParams.toString();
  const requestedLocality = searchParams.get("locality");

  const [riskFilter, setRiskFilter] = useState<RiskFilter>("all");
  const [showHeatmap, setShowHeatmap] = useState(true);
  const [showIncidents, setShowIncidents] = useState(true);
  const [showDrainage, setShowDrainage] = useState(false);
  const [showSensors, setShowSensors] = useState(false);

  const [data, setData] = useState<MapLayersResponse | null>(null);
  const [localities, setLocalities] = useState<LocalitySummary[]>([]);
  const [localitiesError, setLocalitiesError] = useState<string | null>(null);
  const [prediction, setPrediction] = useState<PredictionResponse | null>(null);
  const [predictionError, setPredictionError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const layersRequestIdRef = useRef(0);
  const now = useFreshnessClock();

  useEffect(() => {
    const controller = new AbortController();
    fetchApiData<LocalitySummary[]>(
      "/api/localities",
      { signal: controller.signal },
      API_DATA_SHAPES.localities,
    )
      .then(setLocalities)
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          setLocalitiesError(
            err instanceof Error ? err.message : "Failed to load the locality list.",
          );
        }
      });
    return () => controller.abort();
  }, []);

  const loadLayers = useCallback(
    async (signal?: AbortSignal) => {
      const requestId = ++layersRequestIdRef.current;
      setLoading(true);
      setError(null);
      try {
        const qs = new URLSearchParams();
        if (riskFilter !== "all") {
          qs.set("risk", riskFilter);
        }
        qs.set("layers", "markers,heatmap,incidents,drainage,sensors,corridors");
        const mapData = await fetchApiData<MapLayersResponse>(
          `/api/map/layers?${qs.toString()}`,
          { signal },
          API_DATA_SHAPES.mapLayers,
        );
        if (requestId === layersRequestIdRef.current) {
          setData(mapData);
        }
      } catch (err) {
        if (!signal?.aborted && requestId === layersRequestIdRef.current) {
          setError(err instanceof Error ? err.message : "Failed to load map data.");
        }
      } finally {
        if (!signal?.aborted && requestId === layersRequestIdRef.current) {
          setLoading(false);
        }
      }
    },
    [riskFilter],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadLayers(controller.signal);
    return () => controller.abort();
  }, [loadLayers]);

  const localityOptions = localities.length > 0 ? localities : (data?.markers ?? []);
  const selectedLocality = resolveLocality(localityOptions, requestedLocality);

  useEffect(() => {
    if (requestedLocality && selectedLocality && requestedLocality !== selectedLocality.id) {
      router.replace(localityHref("/map", currentSearch, selectedLocality.id), {
        scroll: false,
      });
    }
  }, [currentSearch, requestedLocality, router, selectedLocality]);

  useEffect(() => {
    if (!selectedLocality) {
      setPrediction(null);
      setPredictionError(null);
      return;
    }
    const controller = new AbortController();
    setPrediction(null);
    setPredictionError(null);
    fetchApiData<PredictionResponse>(
      `/api/predictions/${encodeURIComponent(selectedLocality.id)}`,
      { signal: controller.signal },
      API_DATA_SHAPES.prediction,
    )
      .then(setPrediction)
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          setPredictionError(
            err instanceof Error ? err.message : "Prediction details are unavailable.",
          );
        }
      });
    return () => controller.abort();
  }, [selectedLocality]);

  function handleSelectLocality(loc: LocalitySummary) {
    router.replace(localityHref("/map", currentSearch, loc.id), { scroll: false });
  }

  const matchingPredictionLocality =
    prediction &&
    selectedLocality &&
    (prediction.locality.id === selectedLocality.id ||
      prediction.locality.slug === selectedLocality.slug)
      ? prediction.locality
      : null;

  const localityDetails = matchingPredictionLocality ?? selectedLocality;
  const localityDataIsStale =
    localityDetails !== null && now !== null && isTimestampStale(localityDetails.updatedAt, now);

  const filterOptions: Array<{ key: RiskFilter; label: string }> = [
    { key: "all", label: "All" },
    { key: "high", label: "High" },
    { key: "moderate", label: "Moderate" },
    { key: "low", label: "Low" },
  ];

  const toggles = [
    {
      label: "Flood-risk heatmap",
      dotClass: "bg-[#ff7d89]",
      checked: showHeatmap,
      onChange: () => setShowHeatmap((v) => !v),
    },
    {
      label: "Waterlogging incidents",
      dotClass: "bg-[#ffbe66]",
      checked: showIncidents,
      onChange: () => setShowIncidents((v) => !v),
    },
    {
      label: "Drainage infrastructure",
      dotClass: "bg-[#78baff]",
      checked: showDrainage,
      onChange: () => setShowDrainage((v) => !v),
    },
    {
      label: "Water-level sensors",
      dotClass: "bg-[#52dfcc]",
      checked: showSensors,
      onChange: () => setShowSensors((v) => !v),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        sectionNumber="02"
        title="Flood risk map"
        subtitle="Explore flood exposure, drainage and sensor coverage across Mumbai."
      />

      {loading && !data ? (
        <LoadingGrid cards={3} />
      ) : error ? (
        <ErrorPanel message={error} onRetry={() => void loadLayers()} />
      ) : !data ? (
        <EmptyPanel title="No map data" description="The map layers endpoint returned no data." />
      ) : (
        <>
          {localitiesError ? (
            <p
              role="alert"
              className="rounded-lg border border-[#ffbe66]/40 bg-[#ffbe66]/10 px-3 py-2 text-xs text-[#ffbe66]"
            >
              The full locality list could not be loaded. Selection is limited to currently visible
              map results: {localitiesError}
            </p>
          ) : null}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Map panel */}
            <div className="fs-panel flex flex-col p-4 lg:col-span-8">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-semibold text-[#eaf1f8]">Mumbai flood exposure</h2>
                  <span className="text-[11px] text-[#8fa1b8]">
                    ({data.markers.length} localities)
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="mr-1 text-[10px] font-semibold tracking-[0.1em] text-[#647892] uppercase">
                    Risk filter
                  </span>
                  {filterOptions.map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setRiskFilter(opt.key)}
                      aria-pressed={riskFilter === opt.key}
                      className={`rounded-md border px-2.5 py-1 text-xs font-medium transition ${
                        riskFilter === opt.key
                          ? "border-[#52dfcc]/60 bg-[#52dfcc] text-[#0c1420]"
                          : "border-[#2a3e58] bg-[#162336] text-[#c6d4e5] hover:border-[#52dfcc]/40"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {data.markers.length === 0 ? (
                <EmptyPanel
                  title="No matching localities"
                  description="Try switching the risk filter back to All."
                />
              ) : (
                <MumbaiLeafletMap
                  markers={data.markers}
                  heatmap={data.heatmap}
                  incidents={data.incidents}
                  drainage={data.drainage}
                  sensors={data.sensors}
                  selectedLocalityId={selectedLocality?.id ?? null}
                  onSelectLocality={handleSelectLocality}
                  showHeatmap={showHeatmap}
                  showIncidents={showIncidents}
                  showDrainage={showDrainage}
                  showSensors={showSensors}
                  heightClass="h-[520px]"
                />
              )}
            </div>

            {/* Right controls & selected locality panel */}
            <div className="flex flex-col gap-4 lg:col-span-4">
              <div className="fs-panel p-4">
                <h2 className="text-sm font-semibold text-[#eaf1f8]">Map layers</h2>
                <p className="text-xs text-[#8fa1b8]">Turn overlays on or off</p>

                <ul className="mt-3 space-y-2">
                  {toggles.map((toggle) => (
                    <li key={toggle.label}>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={toggle.checked}
                        onClick={toggle.onChange}
                        className="flex w-full items-center justify-between rounded-lg border border-[#1e2d42] bg-[#0e1726] px-3 py-2 text-left transition hover:border-[#2a3e58]"
                      >
                        <span className="flex items-center gap-2 text-xs font-medium text-[#eaf1f8]">
                          <span className={`h-2 w-2 rounded-full ${toggle.dotClass}`} />
                          {toggle.label}
                        </span>
                        <span
                          className={`relative h-5 w-9 rounded-full transition ${
                            toggle.checked ? "bg-[#52dfcc]" : "bg-[#24344c]"
                          }`}
                        >
                          <span
                            className={`absolute top-0.5 h-4 w-4 rounded-full bg-[#0c1420] transition ${
                              toggle.checked ? "left-4.5" : "left-0.5"
                            }`}
                          />
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>

              {localityDetails ? (
                <div className="fs-panel flex flex-1 flex-col p-4">
                  <p className="text-[11px] font-medium text-[#8fa1b8]">Selected locality</p>
                  <p className="text-[11px] text-[#647892]">{localityDetails.wardName}</p>

                  <div className="mt-2 flex items-center justify-between gap-2">
                    <h2 className="text-xl font-semibold text-[#eaf1f8]">
                      {localityDetails.name}, Mumbai
                    </h2>
                    <RiskBadge level={localityDetails.riskLevel} />
                  </div>

                  <div className="mt-3 flex items-center justify-between rounded-lg border border-[#ff7d89]/30 bg-[#ff7d89]/8 px-3 py-2.5">
                    <div>
                      <p className="text-[11px] text-[#c6d4e5]">
                        Waterlogging probability · estimate (illustrative)
                      </p>
                      <p className="mt-0.5 text-2xl font-semibold text-[#ff7d89]">
                        {prediction?.locality.id === localityDetails.id &&
                        prediction.probability !== null
                          ? `${prediction.probability}%`
                          : `${localityDetails.probability}%`}
                      </p>
                    </div>
                    <span className="text-[10px] font-semibold tracking-[0.1em] text-[#ffbe66] uppercase">
                      Illustrative
                    </span>
                  </div>
                  {predictionError ? (
                    <p role="status" className="mt-2 text-[11px] text-[#ffbe66]">
                      Prediction details unavailable: {predictionError}
                    </p>
                  ) : null}
                  <p className="mt-2 text-[10px] text-[#8fa1b8]">
                    Locality record updated {formatIstDateTime(localityDetails.updatedAt)}
                    {localityDataIsStale ? (
                      <span className="text-[#ffbe66]"> · stale (over 2 hours)</span>
                    ) : null}
                  </p>

                  <dl className="mt-4 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between border-b border-[#1e2d42]/70 pb-2">
                      <dt className="text-[#8fa1b8]">Stored rainfall intensity</dt>
                      <dd className="font-medium text-[#eaf1f8]">
                        {localityDetails.rainMmHr} mm/hr
                      </dd>
                    </div>
                    <div className="flex items-center justify-between border-b border-[#1e2d42]/70 pb-2">
                      <dt className="text-[#8fa1b8]">Ground elevation</dt>
                      <dd className="font-medium text-[#eaf1f8]">
                        {localityDetails.elevationM} m above MSL
                      </dd>
                    </div>
                    <div className="flex items-center justify-between border-b border-[#1e2d42]/70 pb-2">
                      <dt className="text-[#8fa1b8]">Drainage capacity</dt>
                      <dd className="font-medium text-[#eaf1f8]">
                        {capitalize(localityDetails.drainageStatus)}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between border-b border-[#1e2d42]/70 pb-2">
                      <dt className="text-[#8fa1b8]">Flooded in past monsoons</dt>
                      <dd className="font-medium text-[#eaf1f8]">
                        {localityDetails.floodHistoryYears} of{" "}
                        {localityDetails.floodHistoryTotalYears}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between pb-1">
                      <dt className="text-[#8fa1b8]">Stored water level</dt>
                      <dd className="font-medium text-[#eaf1f8]">
                        {localityDetails.waterLevelM.toFixed(2)} m
                      </dd>
                    </div>
                  </dl>

                  <Link
                    href={localityHref("/prediction", searchParams.toString(), localityDetails.id)}
                    className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#2a3e58] bg-[#162336] px-3 py-2 text-xs font-medium text-[#eaf1f8] transition hover:border-[#52dfcc]/60 hover:text-[#52dfcc]"
                  >
                    Open prediction analysis
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              ) : null}

              <div className="fs-panel p-4">
                <p className="text-[10px] font-semibold tracking-[0.12em] text-[#8fa1b8] uppercase">
                  Locality risk legend
                </p>
                <div className="mt-2.5 flex flex-wrap items-center gap-4 text-xs text-[#c6d4e5]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#ff7d89]" />
                    High risk (70–100)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#ffbe66]" />
                    Moderate (40–69)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#6fe0a5]" />
                    Low (0–39)
                  </span>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
