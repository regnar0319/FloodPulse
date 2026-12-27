"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import { Building2, Crosshair, ShieldAlert } from "lucide-react";
import { API_DATA_SHAPES, ApiRequestError, fetchApiData } from "@/lib/api-client";
import type { LocalitySummary, RoutesResponse } from "@/lib/api-types";
import { capitalize, padTwo } from "@/lib/format";
import { localityHref, resolveLocality } from "@/lib/locality-selection";
import { EmptyPanel, ErrorPanel, LoadingGrid, PageHeader } from "./ui-primitives";

const MumbaiLeafletMap = dynamic(() => import("./mumbai-leaflet-map"), {
  ssr: false,
  loading: () => (
    <div className="h-[520px] w-full animate-pulse rounded-xl border border-[#1e2d42] bg-[#0e1726]" />
  ),
});

function corridorBadgeClass(status: "safe" | "caution" | "blocked"): string {
  if (status === "safe") {
    return "border-[#6fe0a5]/40 bg-[#6fe0a5]/12 text-[#6fe0a5]";
  }
  if (status === "caution") {
    return "border-[#ffbe66]/40 bg-[#ffbe66]/12 text-[#ffbe66]";
  }
  return "border-[#ff7d89]/40 bg-[#ff7d89]/12 text-[#ff7d89]";
}

export function ResponseView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedLocality = searchParams.get("locality");

  const [localities, setLocalities] = useState<LocalitySummary[]>([]);
  const [localitiesLoading, setLocalitiesLoading] = useState(true);
  const [localitiesError, setLocalitiesError] = useState<string | null>(null);
  const [data, setData] = useState<RoutesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestIdRef = useRef(0);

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

  const listedLocality = resolveLocality(localities, requestedLocality);
  const routeLocalityId = listedLocality?.id ?? (localitiesError ? requestedLocality : null);
  const selectedLocality =
    listedLocality ??
    (localitiesError &&
    requestedLocality &&
    (data?.locality.id === requestedLocality || data?.locality.slug === requestedLocality)
      ? data.locality
      : null);

  useEffect(() => {
    if (requestedLocality && listedLocality && requestedLocality !== listedLocality.id) {
      router.replace(localityHref("/response", searchParams.toString(), listedLocality.id), {
        scroll: false,
      });
    }
  }, [listedLocality, requestedLocality, router, searchParams]);

  const loadRoutes = useCallback(async (localityId: string, signal?: AbortSignal) => {
    const requestId = ++requestIdRef.current;
    setLoading(true);
    setError(null);
    try {
      const routes = await fetchApiData<RoutesResponse>(
        `/api/routes/${encodeURIComponent(localityId)}`,
        { signal },
        API_DATA_SHAPES.routes,
      );
      if (requestId === requestIdRef.current) {
        setData(routes);
      }
    } catch (err) {
      if (!signal?.aborted && requestId === requestIdRef.current) {
        setError(
          err instanceof ApiRequestError && err.status === 404
            ? `Locality "${localityId}" was not found.`
            : err instanceof Error
              ? err.message
              : "Failed to load response routes.",
        );
      }
    } finally {
      if (!signal?.aborted && requestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!routeLocalityId) return;
    const controller = new AbortController();
    setData(null);
    void loadRoutes(routeLocalityId, controller.signal);
    return () => controller.abort();
  }, [routeLocalityId, loadRoutes]);

  function handleSelectLocality(nextId: string) {
    router.replace(localityHref("/response", searchParams.toString(), nextId), { scroll: false });
  }

  const selectorLocalities = localities.length > 0 ? localities : data ? [data.locality] : [];
  const selectedOption = resolveLocality(selectorLocalities, requestedLocality);
  const headerRight = (
    <div className="flex flex-wrap items-center gap-2">
      <label className="sr-only" htmlFor="response-locality-select">
        Select locality
      </label>
      <select
        id="response-locality-select"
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
    </div>
  );

  if (localitiesError && !requestedLocality) {
    return (
      <div className="space-y-6">
        <PageHeader
          sectionNumber="07"
          title="Response & routes"
          subtitle="Review affected roads, alternate corridors and nearby response resources."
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
          sectionNumber="07"
          title="Response & routes"
          subtitle="Review affected roads, alternate corridors and nearby response resources."
          rightSlot={headerRight}
        />
        <EmptyPanel
          title="No localities available"
          description="Response routes need at least one locality from the API."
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
          sectionNumber="07"
          title="Response & routes"
          subtitle="Review affected roads, alternate corridors and nearby response resources."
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
          sectionNumber="07"
          title="Response & routes"
          subtitle="Review affected roads, alternate corridors and nearby response resources."
          rightSlot={headerRight}
        />
        <ErrorPanel
          message={error ?? "No response route data available."}
          onRetry={() => void loadRoutes(routeLocalityId ?? selectedLocality?.id ?? "")}
        />
      </div>
    );
  }

  const precautions = data.activeAlert?.precautions ?? [];
  const displayedResources =
    data.corridorResources.length > 0 ? data.corridorResources : data.resources;

  return (
    <div className="space-y-5">
      <PageHeader
        sectionNumber="07"
        title="Response & routes"
        subtitle="Review affected roads, alternate corridors and nearby response resources."
        rightSlot={headerRight}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Map */}
        <section className="fs-panel flex flex-col p-4 lg:col-span-8">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#eaf1f8]">
              {data.locality.name} response corridor
            </h2>
            <span className="rounded-md border border-[#ffbe66]/40 bg-[#ffbe66]/10 px-2.5 py-1 text-[10px] font-semibold tracking-[0.08em] text-[#ffbe66] uppercase">
              Illustrative routing, not navigation advice
            </span>
          </div>

          <MumbaiLeafletMap
            markers={[data.locality]}
            corridors={data.corridors}
            resources={displayedResources}
            selectedLocalityId={data.locality.id}
            showHeatmap={false}
            showCorridors
            showResources
            heightClass="h-[520px]"
          />

          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-[11px] text-[#c6d4e5]">
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-5 bg-[#6fe0a5]" />
                Safe (solid)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-5 border-t-2 border-dashed border-[#ffbe66]" />
                Caution (dashed)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-5 border-t-2 border-dashed border-[#ff7d89]" />
                Blocked (dashed)
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[#8fa1b8]">
              <span>+ Hospital</span>
              <span>S Shelter</span>
              <span>T Staging</span>
            </div>
          </div>
        </section>

        {/* Right rail */}
        <div className="flex flex-col gap-4 lg:col-span-4">
          <section className="fs-panel p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#eaf1f8]">Response recommendation</h2>
              {data.activeAlert ? (
                <span className="rounded border border-[#ff7d89]/40 bg-[#ff7d89]/12 px-2 py-0.5 text-[10px] font-semibold text-[#ff7d89] uppercase">
                  {data.activeAlert.code}
                </span>
              ) : null}
            </div>
            <p className="mt-0.5 text-xs text-[#8fa1b8]">
              Affected area · {data.locality.name}, Mumbai
            </p>

            {precautions.length === 0 ? (
              <div className="mt-4">
                <EmptyPanel
                  title="No active alert recommendations"
                  description={`There is no active alert with precautions for ${data.locality.name}.`}
                />
              </div>
            ) : (
              <ol className="mt-4 space-y-2">
                {precautions.map((item, idx) => (
                  <li
                    key={item}
                    className="flex items-start gap-2.5 rounded-lg border border-[#1e2d42] bg-[#0e1726] px-3 py-2.5 text-xs text-[#c6d4e5]"
                  >
                    <span className="font-semibold text-[#52dfcc]">{padTwo(idx + 1)}</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ol>
            )}
            <p className="mt-3 text-[11px] text-[#8fa1b8]">
              Exercise guidance only. Confirm conditions locally.
            </p>
          </section>

          <section className="fs-panel p-5">
            <h2 className="text-sm font-semibold text-[#eaf1f8]">Route comparison</h2>
            <p className="text-xs text-[#8fa1b8]">Illustrative routing, not navigation advice</p>

            {data.corridors.length === 0 ? (
              <p className="mt-3 rounded-lg border border-[#1e2d42] bg-[#0e1726] p-3 text-xs text-[#8fa1b8]">
                No corridors linked to {data.locality.name}.
              </p>
            ) : (
              <ul className="mt-3 space-y-2">
                {data.corridors.map((corridor) => (
                  <li
                    key={corridor.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[#1e2d42] bg-[#0e1726] px-3 py-2.5 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${
                          corridor.status === "safe"
                            ? "bg-[#6fe0a5]"
                            : corridor.status === "caution"
                              ? "bg-[#ffbe66]"
                              : "bg-[#ff7d89]"
                        }`}
                      />
                      <span className="truncate font-medium text-[#eaf1f8]">{corridor.name}</span>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="text-[#8fa1b8]">{corridor.distanceKm} km</span>
                      <span
                        className={`rounded border px-2 py-0.5 text-[10px] font-medium ${corridorBadgeClass(corridor.status)}`}
                      >
                        {capitalize(corridor.status)}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="fs-panel p-5">
            <h2 className="text-sm font-semibold text-[#eaf1f8]">Nearby resources</h2>
            <p className="text-xs text-[#8fa1b8]">
              Simulated availability · verify before dispatch
            </p>

            {displayedResources.length === 0 ? (
              <p className="mt-3 rounded-lg border border-[#1e2d42] bg-[#0e1726] p-3 text-xs text-[#8fa1b8]">
                No resources linked to {data.locality.name}.
              </p>
            ) : (
              <ul className="mt-3 space-y-2">
                {displayedResources.map((res) => (
                  <li
                    key={res.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[#1e2d42] bg-[#0e1726] px-3 py-2.5 text-xs"
                  >
                    <span className="flex min-w-0 items-center gap-2 font-medium text-[#eaf1f8]">
                      {res.resourceType === "hospital" ? (
                        <Building2
                          className="h-3.5 w-3.5 shrink-0 text-[#78baff]"
                          aria-hidden="true"
                        />
                      ) : res.resourceType === "shelter" ? (
                        <ShieldAlert
                          className="h-3.5 w-3.5 shrink-0 text-[#6fe0a5]"
                          aria-hidden="true"
                        />
                      ) : (
                        <Crosshair
                          className="h-3.5 w-3.5 shrink-0 text-[#52dfcc]"
                          aria-hidden="true"
                        />
                      )}
                      <span className="truncate">{res.name}</span>
                    </span>
                    <span className="shrink-0 text-[11px] font-medium text-[#52dfcc]">
                      {capitalize(res.resourceType)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
