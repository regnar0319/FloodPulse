import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "pg";
import {
  ALERTS,
  CITIZEN_REPORTS,
  DRAINAGE_NODES,
  HISTORICAL_COMPARISONS,
  LOCALITIES,
  RESOURCES,
  RESPONSE_CORRIDORS,
  WARDS,
  WATER_LEVEL_SENSORS,
  WEATHER_READINGS,
} from "../seed/data.ts";
import { getDatabaseUrl, loadLocalEnv } from "./env.ts";

const __filename = fileURLToPath(import.meta.url);

export const SEEDED_TABLES = [
  "wards",
  "localities",
  "historical_comparisons",
  "weather_readings",
  "drainage_nodes",
  "water_level_sensors",
  "citizen_reports",
  "alerts",
  "response_corridors",
  "resources",
  "operational_audit_log",
] as const;

export async function runSeed(existingClient?: Client): Promise<Record<string, number>> {
  loadLocalEnv();
  const ownsClient = !existingClient;
  const client = existingClient ?? new Client({ connectionString: getDatabaseUrl() });

  if (ownsClient) {
    await client.connect();
  }

  const ownsTransaction = !existingClient;

  try {
    if (ownsTransaction) {
      await client.query("begin");
    }
    try {
      for (const w of WARDS) {
        await client.query(
          `insert into wards (id, code, name, zone, created_at)
           values ($1, $2, $3, $4, $5)
           on conflict (id) do update set
             code = excluded.code,
             name = excluded.name,
             zone = excluded.zone,
             created_at = excluded.created_at`,
          [w.id, w.code, w.name, w.zone, w.createdAt],
        );
      }

      for (const l of LOCALITIES) {
        await client.query(
          `insert into localities (
             id, ward_id, slug, name, lat, lng, elevation_m,
             flood_history_years, flood_history_total_years, drainage_status,
             risk_score, risk_level, probability, severity,
             rain_mm_hr, water_level_m, factors, current_status, updated_at
           )
           values (
             $1, $2, $3, $4, $5, $6, $7,
             $8, $9, $10,
             $11, $12, $13, $14,
             $15, $16, $17::jsonb, $18, $19
           )
           on conflict (id) do update set
             ward_id = excluded.ward_id,
             slug = excluded.slug,
             name = excluded.name,
             lat = excluded.lat,
             lng = excluded.lng,
             elevation_m = excluded.elevation_m,
             flood_history_years = excluded.flood_history_years,
             flood_history_total_years = excluded.flood_history_total_years,
             drainage_status = excluded.drainage_status,
             risk_score = excluded.risk_score,
             risk_level = excluded.risk_level,
             probability = excluded.probability,
             severity = excluded.severity,
             rain_mm_hr = excluded.rain_mm_hr,
             water_level_m = excluded.water_level_m,
             factors = excluded.factors,
             current_status = excluded.current_status,
             updated_at = excluded.updated_at`,
          [
            l.id,
            l.wardId,
            l.slug,
            l.name,
            l.lat,
            l.lng,
            l.elevationM,
            l.floodHistoryYears,
            l.floodHistoryTotalYears,
            l.drainageStatus,
            l.riskScore,
            l.riskLevel,
            l.probability,
            l.severity,
            l.rainMmHr,
            l.waterLevelM,
            JSON.stringify(l.factors),
            l.currentStatus,
            l.updatedAt,
          ],
        );
      }

      for (const h of HISTORICAL_COMPARISONS) {
        await client.query(
          `insert into historical_comparisons (
             id, locality_id, year, value, label, is_illustrative, notes, created_at
           )
           values ($1, $2, $3, $4, $5, $6, $7, $8)
           on conflict (id) do update set
             locality_id = excluded.locality_id,
             year = excluded.year,
             value = excluded.value,
             label = excluded.label,
             is_illustrative = excluded.is_illustrative,
             notes = excluded.notes,
             created_at = excluded.created_at`,
          [h.id, h.localityId, h.year, h.value, h.label, h.isIllustrative, h.notes, h.createdAt],
        );
      }

      for (const wx of WEATHER_READINGS) {
        await client.query(
          `insert into weather_readings (
             id, observed_at, rain_mm_hr, temperature_c, humidity_pct,
             wind_kmh, wind_direction, kind, source, created_at
           )
           values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
           on conflict (id) do update set
             observed_at = excluded.observed_at,
             rain_mm_hr = excluded.rain_mm_hr,
             temperature_c = excluded.temperature_c,
             humidity_pct = excluded.humidity_pct,
             wind_kmh = excluded.wind_kmh,
             wind_direction = excluded.wind_direction,
             kind = excluded.kind,
             source = excluded.source,
             created_at = excluded.created_at`,
          [
            wx.id,
            wx.observedAt,
            wx.rainMmHr,
            wx.temperatureC,
            wx.humidityPct,
            wx.windKmh,
            wx.windDirection,
            wx.kind,
            wx.source,
            wx.createdAt,
          ],
        );
      }

      for (const n of DRAINAGE_NODES) {
        await client.query(
          `insert into drainage_nodes (
             id, code, locality_id, name, status, capacity_load_pct,
             is_blocked, has_silt, last_seen
           )
           values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
           on conflict (id) do update set
             code = excluded.code,
             locality_id = excluded.locality_id,
             name = excluded.name,
             status = excluded.status,
             capacity_load_pct = excluded.capacity_load_pct,
             is_blocked = excluded.is_blocked,
             has_silt = excluded.has_silt,
             last_seen = excluded.last_seen`,
          [
            n.id,
            n.code,
            n.localityId,
            n.name,
            n.status,
            n.capacityLoadPct,
            n.isBlocked,
            n.hasSilt,
            n.lastSeen,
          ],
        );
      }

      for (const s of WATER_LEVEL_SENSORS) {
        await client.query(
          `insert into water_level_sensors (
             id, code, locality_id, drainage_node_id, name, depth_m,
             capacity_load_pct, is_blocked, has_silt, last_seen
           )
           values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
           on conflict (id) do update set
             code = excluded.code,
             locality_id = excluded.locality_id,
             drainage_node_id = excluded.drainage_node_id,
             name = excluded.name,
             depth_m = excluded.depth_m,
             capacity_load_pct = excluded.capacity_load_pct,
             is_blocked = excluded.is_blocked,
             has_silt = excluded.has_silt,
             last_seen = excluded.last_seen`,
          [
            s.id,
            s.code,
            s.localityId,
            s.drainageNodeId,
            s.name,
            s.depthM,
            s.capacityLoadPct,
            s.isBlocked,
            s.hasSilt,
            s.lastSeen,
          ],
        );
      }

      for (const r of CITIZEN_REPORTS) {
        await client.query(
          `insert into citizen_reports (
             id, code, locality_id, report_type, severity, description,
             photo_ref, status, reporter_label, reported_at, reviewed_at
           )
           values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
           on conflict (id) do update set
             code = excluded.code,
             locality_id = excluded.locality_id,
             report_type = excluded.report_type,
             severity = excluded.severity,
             description = excluded.description,
             photo_ref = excluded.photo_ref,
             status = excluded.status,
             reporter_label = excluded.reporter_label,
             reported_at = excluded.reported_at,
             reviewed_at = excluded.reviewed_at`,
          [
            r.id,
            r.code,
            r.localityId,
            r.reportType,
            r.severity,
            r.description,
            r.photoRef,
            r.status,
            r.reporterLabel,
            r.reportedAt,
            r.reviewedAt,
          ],
        );
      }

      for (const a of ALERTS) {
        await client.query(
          `insert into alerts (
             id, code, locality_id, severity, target_wards, title,
             situation, precautions, status, dispatch_status, issued_at, resolved_at
           )
           values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
           on conflict (id) do update set
             code = excluded.code,
             locality_id = excluded.locality_id,
             severity = excluded.severity,
             target_wards = excluded.target_wards,
             title = excluded.title,
             situation = excluded.situation,
             precautions = excluded.precautions,
             status = excluded.status,
             dispatch_status = excluded.dispatch_status,
             issued_at = excluded.issued_at,
             resolved_at = excluded.resolved_at`,
          [
            a.id,
            a.code,
            a.localityId,
            a.severity,
            a.targetWards,
            a.title,
            a.situation,
            a.precautions,
            a.status,
            a.dispatchStatus,
            a.issuedAt,
            a.resolvedAt,
          ],
        );
      }

      for (const c of RESPONSE_CORRIDORS) {
        await client.query(
          `insert into response_corridors (
             id, code, name, origin, destination, via, status,
             distance_km, path, notes, updated_at
           )
           values ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11)
           on conflict (id) do update set
             code = excluded.code,
             name = excluded.name,
             origin = excluded.origin,
             destination = excluded.destination,
             via = excluded.via,
             status = excluded.status,
             distance_km = excluded.distance_km,
             path = excluded.path,
             notes = excluded.notes,
             updated_at = excluded.updated_at`,
          [
            c.id,
            c.code,
            c.name,
            c.origin,
            c.destination,
            c.via,
            c.status,
            c.distanceKm,
            JSON.stringify(c.path),
            c.notes,
            c.updatedAt,
          ],
        );
      }

      for (const res of RESOURCES) {
        await client.query(
          `insert into resources (
             id, code, ward_id, locality_id, name, resource_type,
             lat, lng, status, capacity, notes, updated_at
           )
           values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
           on conflict (id) do update set
             code = excluded.code,
             ward_id = excluded.ward_id,
             locality_id = excluded.locality_id,
             name = excluded.name,
             resource_type = excluded.resource_type,
             lat = excluded.lat,
             lng = excluded.lng,
             status = excluded.status,
             capacity = excluded.capacity,
             notes = excluded.notes,
             updated_at = excluded.updated_at`,
          [
            res.id,
            res.code,
            res.wardId,
            res.localityId,
            res.name,
            res.resourceType,
            res.lat,
            res.lng,
            res.status,
            res.capacity,
            res.notes,
            res.updatedAt,
          ],
        );
      }

      if (ownsTransaction) {
        await client.query("commit");
      }
    } catch (err) {
      if (ownsTransaction) {
        await client.query("rollback");
      }
      throw err;
    }

    const counts: Record<string, number> = {};
    for (const table of SEEDED_TABLES) {
      const r = await client.query<{ count: string }>(
        `select count(*)::text as count from ${table}`,
      );
      counts[table] = Number(r.rows[0]?.count ?? 0);
    }

    return counts;
  } finally {
    if (ownsClient) {
      await client.end();
    }
  }
}

const isDirectRun =
  process.argv[1] !== undefined && resolve(process.argv[1]) === resolve(__filename);

if (isDirectRun) {
  runSeed()
    .then((counts) => {
      console.log("db:seed complete:", JSON.stringify(counts));
    })
    .catch((err: unknown) => {
      console.error("db:seed failed:", err instanceof Error ? err.message : err);
      process.exitCode = 1;
    });
}
