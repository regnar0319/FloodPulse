"use client";

import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import type {
  CitizenReportDto,
  DrainageNodeDto,
  HeatmapPoint,
  LocalitySummary,
  ResourceDto,
  ResponseCorridorDto,
  WaterLevelSensorDto,
} from "@/lib/api-types";
import { riskColorHex, riskLabel } from "@/lib/format";
import { getMapApiKey } from "@/lib/map-config";

const PERMANENT_LABELS_FULL = new Set([
  "Andheri",
  "Bandra",
  "Worli",
  "Dadar",
  "Sion",
  "Kurla",
  "Chembur",
  "Byculla",
]);

const PERMANENT_LABELS_COMPACT = new Set([
  "Bandra",
  "Worli",
  "Dadar",
  "Sion",
  "Kurla",
  "Chembur",
  "Byculla",
]);

export interface MumbaiLeafletMapProps {
  markers: LocalitySummary[];
  heatmap?: HeatmapPoint[];
  incidents?: CitizenReportDto[];
  drainage?: DrainageNodeDto[];
  sensors?: WaterLevelSensorDto[];
  corridors?: ResponseCorridorDto[];
  resources?: ResourceDto[];
  selectedLocalityId?: string | null;
  onSelectLocality?: (locality: LocalitySummary) => void;
  showHeatmap?: boolean;
  showIncidents?: boolean;
  showDrainage?: boolean;
  showSensors?: boolean;
  showCorridors?: boolean;
  showResources?: boolean;
  compact?: boolean;
  heightClass?: string;
}

export default function MumbaiLeafletMap({
  markers,
  heatmap = [],
  incidents = [],
  drainage = [],
  sensors = [],
  corridors = [],
  resources = [],
  selectedLocalityId = null,
  onSelectLocality,
  showHeatmap = true,
  showIncidents = false,
  showDrainage = false,
  showSensors = false,
  showCorridors = false,
  showResources = false,
  compact = false,
  heightClass = "h-[360px]",
}: MumbaiLeafletMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const [tileStatus, setTileStatus] = useState<"loading" | "fallback" | "unavailable">("loading");

  useEffect(() => {
    if (!containerRef.current || mapRef.current) {
      return;
    }

    const map = L.map(containerRef.current, {
      center: [19.048, 72.858],
      zoom: compact ? 12 : 12,
      zoomControl: false,
      attributionControl: true,
      scrollWheelZoom: !compact,
    });

    setTileStatus("loading");
    const apiKey = getMapApiKey();
    const keyQuery = apiKey ? `?key=${encodeURIComponent(apiKey)}` : "";
    const cartoLayer = L.tileLayer(
      `https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png${keyQuery}`,
      {
        attribution: "&copy; OpenStreetMap contributors &copy; CARTO",
        subdomains: "abcd",
        maxZoom: 19,
      },
    );
    let fallbackLayer: L.TileLayer | null = null;
    const handleCartoTileError = () => {
      if (fallbackLayer) return;
      map.removeLayer(cartoLayer);
      fallbackLayer = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 19,
      });
      fallbackLayer.on("tileerror", () => setTileStatus("unavailable"));
      fallbackLayer.on("tileload", () => setTileStatus("fallback"));
      fallbackLayer.addTo(map);
    };
    cartoLayer.on("tileerror", handleCartoTileError);
    cartoLayer.addTo(map);

    L.control.zoom({ position: "topright" }).addTo(map);
    if (!compact) {
      L.control.scale({ position: "bottomleft", imperial: false }).addTo(map);
    }

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      cartoLayer.off("tileerror", handleCartoTileError);
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, [compact]);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) {
      return;
    }

    group.clearLayers();

    const localityById = new Map<string, LocalitySummary>();
    for (const loc of markers) {
      localityById.set(loc.id, loc);
    }

    // 1. Heatmap soft radial circles
    if (showHeatmap && heatmap.length > 0) {
      for (const point of heatmap) {
        const color = riskColorHex(point.riskLevel);
        const radius = compact ? 700 + point.weight * 850 : 900 + point.weight * 1200;
        L.circle([point.lat, point.lng], {
          radius,
          stroke: false,
          fillColor: color,
          fillOpacity:
            point.riskLevel === "high" ? 0.19 : point.riskLevel === "moderate" ? 0.13 : 0.08,
          interactive: false,
        }).addTo(group);
      }
    }

    // 2. Waterlogging incident markers
    if (showIncidents && incidents.length > 0) {
      for (const report of incidents) {
        const loc = localityById.get(report.localityId);
        if (!loc) continue;
        const offsetLat = loc.lat + 0.0028;
        const offsetLng = loc.lng - 0.0032;
        const icon = L.divIcon({
          className: "",
          html: `<div style="width:20px;height:20px;border-radius:9999px;background:#261f14;border:1.5px solid #ffbe66;color:#ffbe66;display:flex;align-items:center;justify-content:center;font-size:11px;box-shadow:0 2px 10px rgba(0,0,0,0.45);" title="${report.code}">!</div>`,
          iconSize: [20, 20],
          iconAnchor: [10, 10],
        });
        L.marker([offsetLat, offsetLng], { icon })
          .bindTooltip(`${report.code} · ${report.localityName} (${report.status})`, {
            className: "fs-map-label",
            direction: "top",
          })
          .addTo(group);
      }
    }

    // 3. Drainage nodes
    if (showDrainage && drainage.length > 0) {
      for (const node of drainage) {
        const loc = localityById.get(node.localityId);
        if (!loc) continue;
        L.circleMarker([loc.lat - 0.003, loc.lng + 0.0034], {
          radius: 5,
          color: "#78baff",
          weight: 1.5,
          fillColor: "#162336",
          fillOpacity: 0.95,
        })
          .bindTooltip(`${node.code} · ${node.name} (${node.capacityLoadPct}% load)`, {
            className: "fs-map-label",
            direction: "top",
          })
          .addTo(group);
      }
    }

    // 4. Water-level sensors
    if (showSensors && sensors.length > 0) {
      for (const sensor of sensors) {
        const loc = localityById.get(sensor.localityId);
        if (!loc) continue;
        const icon = L.divIcon({
          className: "",
          html: `<div style="width:10px;height:10px;border-radius:2px;background:#52dfcc;border:1px solid #0c1420;box-shadow:0 0 8px rgba(82,223,204,0.6);"></div>`,
          iconSize: [10, 10],
          iconAnchor: [5, 5],
        });
        L.marker([loc.lat + 0.0032, loc.lng + 0.003], { icon })
          .bindTooltip(`${sensor.code} · ${sensor.depthM.toFixed(2)} m`, {
            className: "fs-map-label",
            direction: "top",
          })
          .addTo(group);
      }
    }

    // 4b. Response corridor polylines (safe solid green, caution dashed amber, blocked dashed red)
    if (showCorridors && corridors.length > 0) {
      for (const corridor of corridors) {
        if (!Array.isArray(corridor.path) || corridor.path.length < 2) continue;
        const color =
          corridor.status === "safe"
            ? "#6fe0a5"
            : corridor.status === "caution"
              ? "#ffbe66"
              : "#ff7d89";
        const dashArray = corridor.status === "safe" ? undefined : "8 7";
        L.polyline(corridor.path, {
          color,
          weight: 4,
          opacity: 0.92,
          dashArray,
        })
          .bindTooltip(`${corridor.name} · ${corridor.distanceKm} km (${corridor.status})`, {
            className: "fs-map-label",
            sticky: true,
          })
          .addTo(group);

        const originPt = corridor.path[0];
        if (originPt) {
          L.circleMarker(originPt, {
            radius: 5,
            color,
            weight: 2,
            fillColor: color,
            fillOpacity: 1,
          })
            .bindTooltip(corridor.origin, {
              permanent: true,
              direction: "left",
              offset: [-8, 0],
              className: "fs-map-label",
            })
            .addTo(group);
        }
      }
    }

    // 4c. Emergency resources (hospital, shelter, staging)
    if (showResources && resources.length > 0) {
      for (const res of resources) {
        const badge =
          res.resourceType === "hospital"
            ? { label: "+", color: "#78baff" }
            : res.resourceType === "shelter"
              ? { label: "S", color: "#6fe0a5" }
              : { label: "T", color: "#52dfcc" };
        const icon = L.divIcon({
          className: "",
          html: `<div style="width:22px;height:22px;border-radius:6px;background:#121d2d;border:1.5px solid ${badge.color};color:${badge.color};display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;box-shadow:0 2px 10px rgba(0,0,0,0.45);">${badge.label}</div>`,
          iconSize: [22, 22],
          iconAnchor: [11, 11],
        });
        L.marker([res.lat, res.lng], { icon })
          .bindTooltip(`${res.name} (${res.resourceType})`, {
            permanent: true,
            direction: "right",
            offset: [10, 0],
            className: "fs-map-label",
          })
          .addTo(group);
      }
    }

    // 5. Locality risk markers + labels
    const permanentSet = compact ? PERMANENT_LABELS_COMPACT : PERMANENT_LABELS_FULL;

    for (const loc of markers) {
      const color = riskColorHex(loc.riskLevel);
      const isSelected = loc.id === selectedLocalityId || loc.slug === selectedLocalityId;
      const radius = isSelected
        ? 9
        : loc.riskLevel === "high"
          ? 7
          : loc.riskLevel === "moderate"
            ? 6
            : 5;

      const marker = L.circleMarker([loc.lat, loc.lng], {
        radius,
        color: isSelected ? "#ffffff" : color,
        weight: isSelected ? 2.5 : 2,
        fillColor: color,
        fillOpacity: 0.92,
      }).addTo(group);

      const shouldShowPermanent = permanentSet.has(loc.name);
      marker.bindTooltip(
        shouldShowPermanent
          ? loc.name
          : `${loc.name} · ${riskLabel(loc.riskLevel)} (${loc.riskScore}/100)`,
        {
          permanent: shouldShowPermanent,
          direction: loc.name === "Bandra" || loc.name === "Worli" ? "left" : "right",
          offset: loc.name === "Bandra" || loc.name === "Worli" ? [-8, 0] : [8, 0],
          className: "fs-map-label",
        },
      );

      if (onSelectLocality) {
        marker.on("click", () => onSelectLocality(loc));
      }
    }
  }, [
    markers,
    heatmap,
    incidents,
    drainage,
    sensors,
    corridors,
    resources,
    selectedLocalityId,
    onSelectLocality,
    showHeatmap,
    showIncidents,
    showDrainage,
    showSensors,
    showCorridors,
    showResources,
    compact,
  ]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedLocalityId || compact) {
      return;
    }
    const target = markers.find(
      (m) => m.id === selectedLocalityId || m.slug === selectedLocalityId,
    );
    if (target) {
      map.flyTo([target.lat, target.lng], Math.max(map.getZoom(), 12), {
        duration: 0.5,
      });
    }
  }, [selectedLocalityId, markers, compact]);

  return (
    <div
      className={`relative w-full overflow-hidden rounded-xl border border-[#1e2d42] ${heightClass}`}
    >
      <div ref={containerRef} className="absolute inset-0" aria-label="Mumbai flood risk map" />
      {tileStatus === "fallback" || tileStatus === "unavailable" ? (
        <p
          role="status"
          className="absolute top-2 left-2 z-[1000] max-w-[calc(100%-4rem)] rounded-md border border-[#2a3e58] bg-[#0c1420]/90 px-2.5 py-1.5 text-[11px] text-[#c6d4e5]"
        >
          {tileStatus === "fallback"
            ? "CARTO tiles unavailable; using OpenStreetMap tiles."
            : "Map tiles unavailable; locality overlays remain available."}
        </p>
      ) : null}
    </div>
  );
}
