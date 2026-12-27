import { getDbPool } from "./pool";
import type { PoolClient } from "pg";
import { ILLUSTRATIVE_RISK_CURVE } from "./prediction-curve";
import type {
  AlertDispatchStatus,
  AlertDto,
  AlertStatus,
  CitizenReportDto,
  CorridorStatus,
  CreateAlertRequest,
  CreateReportRequest,
  DrainageNodeDto,
  DrainageStatus,
  HistoricalComparisonDto,
  LocalityStatus,
  LocalitySummary,
  MapLayerName,
  MapLayersResponse,
  OperationalAuditEventDto,
  OverviewResponse,
  PredictionResponse,
  ReportStatus,
  ResourceDto,
  ResourceStatus,
  ResourceType,
  ResolveAlertResult,
  ResponseCorridorDto,
  RiskLevel,
  RoutesResponse,
  SeverityLevel,
  VerifyReportResult,
  WaterLevelSensorDto,
  WeatherKind,
  WeatherReadingDto,
  WeatherResponse,
} from "./types";

interface LocalityRow {
  id: string;
  ward_id: string;
  ward_code: string;
  ward_name: string;
  slug: string;
  name: string;
  lat: number;
  lng: number;
  elevation_m: number;
  flood_history_years: number;
  flood_history_total_years: number;
  drainage_status: DrainageStatus;
  risk_score: number;
  risk_level: RiskLevel;
  probability: number;
  severity: SeverityLevel;
  rain_mm_hr: number;
  water_level_m: number;
  factors: Record<string, number | string> | null;
  current_status: LocalityStatus;
  updated_at: Date | string;
}

interface WeatherRow {
  id: string;
  observed_at: Date | string;
  rain_mm_hr: number;
  temperature_c: number;
  humidity_pct: number;
  wind_kmh: number;
  wind_direction: string;
  kind: WeatherKind;
  source: string;
}

interface ReportRow {
  id: string;
  code: string;
  locality_id: string;
  locality_name: string;
  report_type: string;
  severity: SeverityLevel;
  description: string;
  photo_ref: string | null;
  status: ReportStatus;
  reporter_label: string | null;
  reported_at: Date | string;
  reviewed_at: Date | string | null;
}

interface AlertRow {
  id: string;
  code: string;
  locality_id: string;
  locality_name: string;
  severity: SeverityLevel;
  target_wards: string[];
  title: string;
  situation: string;
  precautions: string[];
  status: AlertStatus;
  dispatch_status: AlertDispatchStatus;
  issued_at: Date | string;
  resolved_at: Date | string | null;
}

interface DrainageRow {
  id: string;
  code: string;
  locality_id: string;
  locality_name: string;
  name: string;
  status: DrainageStatus;
  capacity_load_pct: number;
  is_blocked: boolean;
  has_silt: boolean;
  last_seen: Date | string;
}

interface SensorRow {
  id: string;
  code: string;
  locality_id: string;
  locality_name: string;
  drainage_node_id: string | null;
  name: string;
  depth_m: number;
  capacity_load_pct: number;
  is_blocked: boolean;
  has_silt: boolean;
  last_seen: Date | string;
}

interface CorridorRow {
  id: string;
  code: string;
  name: string;
  origin: string;
  destination: string;
  via: string;
  status: CorridorStatus;
  distance_km: number;
  path: Array<[number, number]>;
  notes: string | null;
  updated_at: Date | string;
}

interface ResourceRow {
  id: string;
  code: string;
  ward_id: string;
  locality_id: string;
  locality_name: string;
  name: string;
  resource_type: ResourceType;
  lat: number;
  lng: number;
  status: ResourceStatus;
  capacity: number | null;
  notes: string | null;
  updated_at: Date | string;
}

interface HistoricalRow {
  id: string;
  locality_id: string;
  year: number;
  value: number;
  label: string;
  is_illustrative: boolean;
  notes: string | null;
  created_at: Date | string;
}

interface OperationalAuditRow {
  id: string;
  entity_type: "report" | "alert";
  entity_code: string;
  locality_name: string | null;
  event_type: "created" | "status_changed";
  previous_status: string | null;
  new_status: string;
  changed_at: Date | string;
}

type OperationalAuditEventInput = Pick<
  OperationalAuditEventDto,
  "entityType" | "entityCode" | "eventType" | "previousStatus" | "newStatus"
> & { entityId: string };

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

async function insertOperationalAuditEvent(
  client: PoolClient,
  event: OperationalAuditEventInput,
): Promise<void> {
  await client.query(
    `insert into operational_audit_log (
       entity_type, entity_id, entity_code, event_type, previous_status, new_status
     )
     values ($1, $2, $3, $4, $5, $6)`,
    [
      event.entityType,
      event.entityId,
      event.entityCode,
      event.eventType,
      event.previousStatus,
      event.newStatus,
    ],
  );
}

function mapLocality(row: LocalityRow): LocalitySummary {
  return {
    id: row.id,
    wardId: row.ward_id,
    wardCode: row.ward_code,
    wardName: row.ward_name,
    slug: row.slug,
    name: row.name,
    lat: Number(row.lat),
    lng: Number(row.lng),
    elevationM: Number(row.elevation_m),
    floodHistoryYears: Number(row.flood_history_years),
    floodHistoryTotalYears: Number(row.flood_history_total_years),
    drainageStatus: row.drainage_status,
    riskScore: Number(row.risk_score),
    riskLevel: row.risk_level,
    probability: Number(row.probability),
    severity: row.severity,
    rainMmHr: Number(row.rain_mm_hr),
    waterLevelM: Number(row.water_level_m),
    factors: row.factors ?? {},
    currentStatus: row.current_status,
    updatedAt: toIso(row.updated_at),
  };
}

function mapWeather(row: WeatherRow): WeatherReadingDto {
  return {
    id: row.id,
    observedAt: toIso(row.observed_at),
    rainMmHr: Number(row.rain_mm_hr),
    temperatureC: Number(row.temperature_c),
    humidityPct: Number(row.humidity_pct),
    windKmh: Number(row.wind_kmh),
    windDirection: row.wind_direction,
    kind: row.kind,
    source: row.source,
  };
}

function mapReport(row: ReportRow): CitizenReportDto {
  return {
    id: row.id,
    code: row.code,
    localityId: row.locality_id,
    localityName: row.locality_name,
    reportType: row.report_type,
    severity: row.severity,
    description: row.description,
    photoRef: row.photo_ref,
    status: row.status,
    reporterLabel: row.reporter_label,
    reportedAt: toIso(row.reported_at),
    reviewedAt: row.reviewed_at ? toIso(row.reviewed_at) : null,
  };
}

function mapAlert(row: AlertRow): AlertDto {
  return {
    id: row.id,
    code: row.code,
    localityId: row.locality_id,
    localityName: row.locality_name,
    severity: row.severity,
    targetWards: row.target_wards ?? [],
    title: row.title,
    situation: row.situation,
    precautions: row.precautions ?? [],
    status: row.status,
    dispatchStatus: row.dispatch_status,
    issuedAt: toIso(row.issued_at),
    resolvedAt: row.resolved_at ? toIso(row.resolved_at) : null,
  };
}

function mapDrainage(row: DrainageRow): DrainageNodeDto {
  return {
    id: row.id,
    code: row.code,
    localityId: row.locality_id,
    localityName: row.locality_name,
    name: row.name,
    status: row.status,
    capacityLoadPct: Number(row.capacity_load_pct),
    isBlocked: row.is_blocked,
    hasSilt: row.has_silt,
    lastSeen: toIso(row.last_seen),
  };
}

function mapSensor(row: SensorRow): WaterLevelSensorDto {
  return {
    id: row.id,
    code: row.code,
    localityId: row.locality_id,
    localityName: row.locality_name,
    drainageNodeId: row.drainage_node_id,
    name: row.name,
    depthM: Number(row.depth_m),
    capacityLoadPct: Number(row.capacity_load_pct),
    isBlocked: row.is_blocked,
    hasSilt: row.has_silt,
    lastSeen: toIso(row.last_seen),
  };
}

function mapCorridor(row: CorridorRow): ResponseCorridorDto {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    origin: row.origin,
    destination: row.destination,
    via: row.via,
    status: row.status,
    distanceKm: Number(row.distance_km),
    path: Array.isArray(row.path) ? row.path : [],
    notes: row.notes,
    updatedAt: toIso(row.updated_at),
  };
}

function mapResource(row: ResourceRow): ResourceDto {
  return {
    id: row.id,
    code: row.code,
    wardId: row.ward_id,
    localityId: row.locality_id,
    localityName: row.locality_name,
    name: row.name,
    resourceType: row.resource_type,
    lat: Number(row.lat),
    lng: Number(row.lng),
    status: row.status,
    capacity: row.capacity === null ? null : Number(row.capacity),
    notes: row.notes,
    updatedAt: toIso(row.updated_at),
  };
}

function mapHistorical(row: HistoricalRow): HistoricalComparisonDto {
  return {
    id: row.id,
    localityId: row.locality_id,
    year: Number(row.year),
    value: Number(row.value),
    label: row.label,
    isIllustrative: row.is_illustrative,
    notes: row.notes,
    createdAt: toIso(row.created_at),
  };
}

const LOCALITY_SELECT = `
  select
    l.id, l.ward_id, w.code as ward_code, w.name as ward_name,
    l.slug, l.name, l.lat, l.lng, l.elevation_m,
    l.flood_history_years, l.flood_history_total_years,
    l.drainage_status, l.risk_score, l.risk_level, l.probability,
    l.severity, l.rain_mm_hr, l.water_level_m, l.factors,
    l.current_status, l.updated_at
  from localities l
  join wards w on w.id = l.ward_id
`;

export async function findLocalityByIdOrSlug(idOrSlug: string): Promise<LocalitySummary | null> {
  const pool = getDbPool();
  const res = await pool.query<LocalityRow>(
    `${LOCALITY_SELECT} where l.id = $1 or l.slug = $1 limit 1`,
    [idOrSlug],
  );
  const row = res.rows[0];
  return row ? mapLocality(row) : null;
}

export async function searchLocalities(query?: string): Promise<LocalitySummary[]> {
  const pool = getDbPool();
  const trimmed = query?.trim() ?? "";

  if (!trimmed) {
    const res = await pool.query<LocalityRow>(
      `${LOCALITY_SELECT} order by l.risk_score desc, l.name asc`,
    );
    return res.rows.map(mapLocality);
  }

  const pattern = `%${trimmed}%`;
  const res = await pool.query<LocalityRow>(
    `${LOCALITY_SELECT}
     where l.name ilike $1
        or l.slug ilike $1
        or w.code ilike $1
        or w.name ilike $1
     order by l.risk_score desc, l.name asc`,
    [pattern],
  );
  return res.rows.map(mapLocality);
}

const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

export async function getWeatherData(): Promise<WeatherResponse> {
  const pool = getDbPool();
  const res = await pool.query<WeatherRow>(
    `select id, observed_at, rain_mm_hr, temperature_c, humidity_pct,
            wind_kmh, wind_direction, kind, source
     from weather_readings
     order by observed_at asc`,
  );

  const all = res.rows.map(mapWeather);
  const observed = all.filter((r) => r.kind === "observed");
  const forecast = all.filter((r) => r.kind === "forecast");
  const current = observed.at(-1) ?? null;
  const windowEndMs = current ? Date.parse(current.observedAt) : Number.NaN;
  const windowStartMs = windowEndMs - TWENTY_FOUR_HOURS_MS;
  const calculated24hRainMm = observed
    .filter((r) => {
      const t = Date.parse(r.observedAt);
      return t >= windowStartMs && t <= windowEndMs;
    })
    .reduce((sum, r) => sum + r.rainMmHr, 0);

  return {
    current,
    calculated24hRainMm,
    observed,
    forecast,
  };
}

export async function getShellTimestamp(): Promise<string | null> {
  const pool = getDbPool();
  const res = await pool.query<{ ts: Date | string | null }>(
    `select coalesce(
       (select updated_at from localities order by risk_score desc, name asc limit 1),
       (select observed_at from weather_readings where kind = 'observed' order by observed_at desc limit 1)
     ) as ts`,
  );
  const ts = res.rows[0]?.ts;
  return ts ? toIso(ts) : null;
}

export async function getOverviewData(): Promise<OverviewResponse> {
  const pool = getDbPool();

  const [zoneCounts, reportCounts, weather, activeAlertsRes, watchlistRes] = await Promise.all([
    pool.query<{ total: string; high_risk: string; wards: string }>(
      `select
         count(*)::text as total,
         count(*) filter (where risk_level = 'high')::text as high_risk,
         count(distinct ward_id)::text as wards
       from localities`,
    ),
    pool.query<{ total: string; pending: string }>(
      `select
         count(*)::text as total,
         count(*) filter (where status = 'pending')::text as pending
       from citizen_reports`,
    ),
    getWeatherData(),
    pool.query<AlertRow>(
      `select a.id, a.code, a.locality_id, l.name as locality_name,
              a.severity, a.target_wards, a.title, a.situation, a.precautions,
              a.status, a.dispatch_status, a.issued_at, a.resolved_at
       from alerts a
       join localities l on l.id = a.locality_id
       where a.status = 'active'
       order by a.issued_at desc`,
    ),
    pool.query<LocalityRow>(`${LOCALITY_SELECT} order by l.risk_score desc, l.name asc limit 3`),
  ]);

  const z = zoneCounts.rows[0];
  const r = reportCounts.rows[0];

  return {
    totalZones: Number(z?.total ?? 0),
    highRiskCount: Number(z?.high_risk ?? 0),
    wardCount: Number(z?.wards ?? 0),
    totalReports: Number(r?.total ?? 0),
    pendingReports: Number(r?.pending ?? 0),
    currentRainMmHr: weather.current?.rainMmHr ?? 0,
    calculated24hRainMm: weather.calculated24hRainMm,
    rainfallTrend: [...weather.observed, ...weather.forecast],
    activeAlerts: activeAlertsRes.rows.map(mapAlert),
    watchlist: watchlistRes.rows.map(mapLocality),
    latestWeather: weather.current,
  };
}

export async function getMapLayers(options: {
  riskLevels?: RiskLevel[];
  layers?: MapLayerName[];
}): Promise<MapLayersResponse> {
  const pool = getDbPool();
  const activeLayers = new Set<MapLayerName>(
    options.layers && options.layers.length > 0
      ? options.layers
      : ["markers", "heatmap", "incidents", "drainage", "sensors", "corridors"],
  );
  const riskLevels =
    options.riskLevels && options.riskLevels.length > 0 ? options.riskLevels : null;

  const needLocalities = activeLayers.has("markers") || activeLayers.has("heatmap");

  const [localitiesRes, incidentsRes, drainageRes, sensorsRes, corridorsRes] = await Promise.all([
    needLocalities
      ? riskLevels
        ? pool.query<LocalityRow>(
            `${LOCALITY_SELECT} where l.risk_level = any($1::text[]) order by l.risk_score desc, l.name asc`,
            [riskLevels],
          )
        : pool.query<LocalityRow>(`${LOCALITY_SELECT} order by l.risk_score desc, l.name asc`)
      : Promise.resolve(null),
    activeLayers.has("incidents")
      ? riskLevels
        ? pool.query<ReportRow>(
            `select r.id, r.code, r.locality_id, l.name as locality_name,
                    r.report_type, r.severity, r.description, r.photo_ref,
                    r.status, r.reporter_label, r.reported_at, r.reviewed_at
             from citizen_reports r
             join localities l on l.id = r.locality_id
             where l.risk_level = any($1::text[])
             order by r.reported_at desc`,
            [riskLevels],
          )
        : pool.query<ReportRow>(
            `select r.id, r.code, r.locality_id, l.name as locality_name,
                    r.report_type, r.severity, r.description, r.photo_ref,
                    r.status, r.reporter_label, r.reported_at, r.reviewed_at
             from citizen_reports r
             join localities l on l.id = r.locality_id
             order by r.reported_at desc`,
          )
      : Promise.resolve(null),
    activeLayers.has("drainage")
      ? riskLevels
        ? pool.query<DrainageRow>(
            `select d.id, d.code, d.locality_id, l.name as locality_name,
                    d.name, d.status, d.capacity_load_pct, d.is_blocked,
                    d.has_silt, d.last_seen
             from drainage_nodes d
             join localities l on l.id = d.locality_id
             where l.risk_level = any($1::text[])
             order by d.capacity_load_pct desc, d.code asc`,
            [riskLevels],
          )
        : pool.query<DrainageRow>(
            `select d.id, d.code, d.locality_id, l.name as locality_name,
                    d.name, d.status, d.capacity_load_pct, d.is_blocked,
                    d.has_silt, d.last_seen
             from drainage_nodes d
             join localities l on l.id = d.locality_id
             order by d.capacity_load_pct desc, d.code asc`,
          )
      : Promise.resolve(null),
    activeLayers.has("sensors")
      ? riskLevels
        ? pool.query<SensorRow>(
            `select s.id, s.code, s.locality_id, l.name as locality_name,
                    s.drainage_node_id, s.name, s.depth_m, s.capacity_load_pct,
                    s.is_blocked, s.has_silt, s.last_seen
             from water_level_sensors s
             join localities l on l.id = s.locality_id
             where l.risk_level = any($1::text[])
             order by s.depth_m desc, s.code asc`,
            [riskLevels],
          )
        : pool.query<SensorRow>(
            `select s.id, s.code, s.locality_id, l.name as locality_name,
                    s.drainage_node_id, s.name, s.depth_m, s.capacity_load_pct,
                    s.is_blocked, s.has_silt, s.last_seen
             from water_level_sensors s
             join localities l on l.id = s.locality_id
             order by s.depth_m desc, s.code asc`,
          )
      : Promise.resolve(null),
    activeLayers.has("corridors")
      ? pool.query<CorridorRow>(
          `select id, code, name, origin, destination, via, status,
                  distance_km, path, notes, updated_at
           from response_corridors
           order by code asc`,
        )
      : Promise.resolve(null),
  ]);

  const localities = localitiesRes ? localitiesRes.rows.map(mapLocality) : [];

  return {
    markers: activeLayers.has("markers") ? localities : [],
    heatmap: activeLayers.has("heatmap")
      ? localities.map((l) => ({
          localityId: l.id,
          name: l.name,
          lat: l.lat,
          lng: l.lng,
          weight: Number((l.riskScore / 100).toFixed(2)),
          riskLevel: l.riskLevel,
        }))
      : [],
    incidents: incidentsRes ? incidentsRes.rows.map(mapReport) : [],
    drainage: drainageRes ? drainageRes.rows.map(mapDrainage) : [],
    sensors: sensorsRes ? sensorsRes.rows.map(mapSensor) : [],
    corridors: corridorsRes ? corridorsRes.rows.map(mapCorridor) : [],
  };
}

export async function getPredictionForLocality(
  localityIdOrSlug: string,
): Promise<PredictionResponse | null> {
  const locality = await findLocalityByIdOrSlug(localityIdOrSlug);
  if (!locality) {
    return null;
  }

  const pool = getDbPool();
  const [histRes, vulnerableRes] = await Promise.all([
    pool.query<HistoricalRow>(
      `select id, locality_id, year, value, label, is_illustrative, notes, created_at
       from historical_comparisons
       where locality_id = $1
       order by year asc`,
      [locality.id],
    ),
    pool.query<LocalityRow>(`${LOCALITY_SELECT} order by l.risk_score desc, l.name asc limit 6`),
  ]);

  return {
    locality,
    probability: locality.probability ?? null,
    severity: locality.severity ?? null,
    factors: locality.factors ?? {},
    historicalComparison: histRes.rows.map(mapHistorical),
    curvePoints: ILLUSTRATIVE_RISK_CURVE,
    vulnerableLocalities: vulnerableRes.rows.map(mapLocality),
  };
}

export async function listReports(status?: ReportStatus): Promise<CitizenReportDto[]> {
  const pool = getDbPool();
  const res = status
    ? await pool.query<ReportRow>(
        `select r.id, r.code, r.locality_id, l.name as locality_name,
                r.report_type, r.severity, r.description, r.photo_ref,
                r.status, r.reporter_label, r.reported_at, r.reviewed_at
         from citizen_reports r
         join localities l on l.id = r.locality_id
         where r.status = $1
         order by r.reported_at desc`,
        [status],
      )
    : await pool.query<ReportRow>(
        `select r.id, r.code, r.locality_id, l.name as locality_name,
                r.report_type, r.severity, r.description, r.photo_ref,
                r.status, r.reporter_label, r.reported_at, r.reviewed_at
         from citizen_reports r
         join localities l on l.id = r.locality_id
         order by r.reported_at desc`,
      );
  return res.rows.map(mapReport);
}

export async function createReport(input: CreateReportRequest): Promise<CitizenReportDto | null> {
  const locality = await findLocalityByIdOrSlug(input.localityId);
  if (!locality) {
    return null;
  }

  const pool = getDbPool();
  const client = await pool.connect();
  try {
    await client.query("begin");
    const seqRes = await client.query<{ next_num: string }>(
      "select nextval('citizen_report_code_seq')::text as next_num",
    );
    const num = Number(seqRes.rows[0]?.next_num);
    const code = `FS-${String(num).padStart(3, "0")}`;
    const id = `rep-${code.toLowerCase()}`;

    const insertRes = await client.query<Omit<ReportRow, "locality_name">>(
      `insert into citizen_reports (
         id, code, locality_id, report_type, severity, description,
         photo_ref, status, reporter_label, reported_at, reviewed_at
       )
       values ($1, $2, $3, $4, $5, $6, $7, 'pending', $8, now(), null)
       returning id, code, locality_id, report_type, severity, description,
                 photo_ref, status, reporter_label, reported_at, reviewed_at`,
      [
        id,
        code,
        locality.id,
        input.reportType,
        input.severity,
        input.description,
        input.photoRef ?? null,
        input.reporterLabel ?? "Citizen",
      ],
    );
    await insertOperationalAuditEvent(client, {
      entityType: "report",
      entityId: id,
      entityCode: code,
      eventType: "created",
      previousStatus: null,
      newStatus: "pending",
    });
    await client.query("commit");

    const row = insertRes.rows[0];
    if (!row) {
      throw new Error("Failed to insert citizen report.");
    }
    return mapReport({ ...row, locality_name: locality.name });
  } catch (err) {
    await client.query("rollback");
    throw err;
  } finally {
    client.release();
  }
}

export async function verifyReport(
  idOrCode: string,
  nextStatus: "verified" | "rejected",
): Promise<VerifyReportResult> {
  const pool = getDbPool();
  const client = await pool.connect();
  try {
    await client.query("begin");
    const updated = await client.query<ReportRow>(
      `update citizen_reports r
       set status = $2, reviewed_at = now()
       from localities l
       where l.id = r.locality_id
         and (r.id = $1 or upper(r.code) = upper($1))
         and r.status = 'pending'
       returning r.id, r.code, r.locality_id, l.name as locality_name,
                 r.report_type, r.severity, r.description, r.photo_ref,
                 r.status, r.reporter_label, r.reported_at, r.reviewed_at`,
      [idOrCode, nextStatus],
    );

    const row = updated.rows[0];
    if (row) {
      await insertOperationalAuditEvent(client, {
        entityType: "report",
        entityId: row.id,
        entityCode: row.code,
        eventType: "status_changed",
        previousStatus: "pending",
        newStatus: nextStatus,
      });
      await client.query("commit");
      return { outcome: "ok", report: mapReport(row) };
    }

    const existing = await client.query<{ status: ReportStatus }>(
      "select status from citizen_reports where id = $1 or upper(code) = upper($1) limit 1",
      [idOrCode],
    );
    const found = existing.rows[0];
    await client.query("commit");
    if (!found) {
      return { outcome: "not_found" };
    }

    return { outcome: "conflict", currentStatus: found.status };
  } catch (err) {
    await client.query("rollback");
    throw err;
  } finally {
    client.release();
  }
}

export async function listAlerts(status?: AlertStatus): Promise<AlertDto[]> {
  const pool = getDbPool();
  const res = status
    ? await pool.query<AlertRow>(
        `select a.id, a.code, a.locality_id, l.name as locality_name,
                a.severity, a.target_wards, a.title, a.situation, a.precautions,
                a.status, a.dispatch_status, a.issued_at, a.resolved_at
         from alerts a
         join localities l on l.id = a.locality_id
         where a.status = $1
         order by a.issued_at desc`,
        [status],
      )
    : await pool.query<AlertRow>(
        `select a.id, a.code, a.locality_id, l.name as locality_name,
                a.severity, a.target_wards, a.title, a.situation, a.precautions,
                a.status, a.dispatch_status, a.issued_at, a.resolved_at
         from alerts a
         join localities l on l.id = a.locality_id
         order by a.issued_at desc`,
      );
  return res.rows.map(mapAlert);
}

export async function createSimulatedAlert(input: CreateAlertRequest): Promise<AlertDto | null> {
  const locality = await findLocalityByIdOrSlug(input.localityId);
  if (!locality) {
    return null;
  }

  const pool = getDbPool();
  const client = await pool.connect();
  try {
    await client.query("begin");
    const seqRes = await client.query<{ next_num: string }>(
      "select nextval('alert_code_seq')::text as next_num",
    );
    const num = Number(seqRes.rows[0]?.next_num);
    const code = `FS-A${String(num).padStart(2, "0")}`;
    const id = `alert-${code.toLowerCase()}`;

    const insertRes = await client.query<Omit<AlertRow, "locality_name">>(
      `insert into alerts (
         id, code, locality_id, severity, target_wards, title,
         situation, precautions, status, dispatch_status, issued_at, resolved_at
       )
       values ($1, $2, $3, $4, $5, $6, $7, $8, 'active', 'simulated', now(), null)
       returning id, code, locality_id, severity, target_wards, title,
                 situation, precautions, status, dispatch_status, issued_at, resolved_at`,
      [
        id,
        code,
        locality.id,
        input.severity,
        input.targetWards,
        input.title,
        input.situation,
        input.precautions ?? [],
      ],
    );
    await insertOperationalAuditEvent(client, {
      entityType: "alert",
      entityId: id,
      entityCode: code,
      eventType: "created",
      previousStatus: null,
      newStatus: "active",
    });
    await client.query("commit");

    const row = insertRes.rows[0];
    if (!row) {
      throw new Error("Failed to insert alert.");
    }
    return mapAlert({ ...row, locality_name: locality.name });
  } catch (err) {
    await client.query("rollback");
    throw err;
  } finally {
    client.release();
  }
}

export async function resolveSimulatedAlert(idOrCode: string): Promise<ResolveAlertResult> {
  const pool = getDbPool();
  const client = await pool.connect();
  try {
    await client.query("begin");
    const updated = await client.query<AlertRow>(
      `update alerts a
       set status = 'resolved', resolved_at = now()
       from localities l
       where l.id = a.locality_id
         and (a.id = $1 or upper(a.code) = upper($1))
         and a.status = 'active'
       returning a.id, a.code, a.locality_id, l.name as locality_name,
                 a.severity, a.target_wards, a.title, a.situation, a.precautions,
                 a.status, a.dispatch_status, a.issued_at, a.resolved_at`,
      [idOrCode],
    );

    const row = updated.rows[0];
    if (row) {
      await insertOperationalAuditEvent(client, {
        entityType: "alert",
        entityId: row.id,
        entityCode: row.code,
        eventType: "status_changed",
        previousStatus: "active",
        newStatus: "resolved",
      });
      await client.query("commit");
      return { outcome: "ok", alert: mapAlert(row) };
    }

    const existing = await client.query<{ status: AlertStatus }>(
      "select status from alerts where id = $1 or upper(code) = upper($1) limit 1",
      [idOrCode],
    );
    const found = existing.rows[0];
    await client.query("commit");
    if (!found) {
      return { outcome: "not_found" };
    }
    return { outcome: "conflict", currentStatus: found.status };
  } catch (err) {
    await client.query("rollback");
    throw err;
  } finally {
    client.release();
  }
}

export async function listOperationalAuditEvents(): Promise<OperationalAuditEventDto[]> {
  const pool = getDbPool();
  const res = await pool.query<OperationalAuditRow>(
    `select e.id::text, e.entity_type, e.entity_code, e.event_type,
            e.previous_status, e.new_status, e.changed_at,
            coalesce(lr.name, la.name) as locality_name
     from operational_audit_log e
     left join citizen_reports r on e.entity_type = 'report' and r.id = e.entity_id
     left join alerts a on e.entity_type = 'alert' and a.id = e.entity_id
     left join localities lr on lr.id = r.locality_id
     left join localities la on la.id = a.locality_id
     order by e.changed_at desc, e.id desc
     limit 50`,
  );
  return res.rows.map((row) => ({
    id: row.id,
    entityType: row.entity_type,
    entityCode: row.entity_code,
    localityName: row.locality_name,
    eventType: row.event_type,
    previousStatus: row.previous_status,
    newStatus: row.new_status,
    changedAt: toIso(row.changed_at),
  }));
}

export async function getRoutesForLocality(
  localityIdOrSlug: string,
): Promise<RoutesResponse | null> {
  const locality = await findLocalityByIdOrSlug(localityIdOrSlug);
  if (!locality) {
    return null;
  }

  const pool = getDbPool();
  const [corridorsRes, resourcesRes, corridorResourcesRes, activeAlertRes] = await Promise.all([
    pool.query<CorridorRow>(
      `select id, code, name, origin, destination, via, status,
              distance_km, path, notes, updated_at
       from response_corridors
       where origin ilike $1 or destination ilike $1 or via ilike $1 or name ilike $2
       order by code asc`,
      [locality.name, `%${locality.name}%`],
    ),
    pool.query<ResourceRow>(
      `select res.id, res.code, res.ward_id, res.locality_id, l.name as locality_name,
              res.name, res.resource_type, res.lat, res.lng, res.status,
              res.capacity, res.notes, res.updated_at
       from resources res
       join localities l on l.id = res.locality_id
       where res.locality_id = $1
       order by res.code asc`,
      [locality.id],
    ),
    pool.query<ResourceRow>(
      `select res.id, res.code, res.ward_id, res.locality_id, l.name as locality_name,
              res.name, res.resource_type, res.lat, res.lng, res.status,
              res.capacity, res.notes, res.updated_at
       from resources res
       join localities l on l.id = res.locality_id
       order by res.code asc`,
    ),
    pool.query<AlertRow>(
      `select a.id, a.code, a.locality_id, l.name as locality_name,
              a.severity, a.target_wards, a.title, a.situation, a.precautions,
              a.status, a.dispatch_status, a.issued_at, a.resolved_at
       from alerts a
       join localities l on l.id = a.locality_id
       where a.locality_id = $1 and a.status = 'active'
       order by a.issued_at desc
       limit 1`,
      [locality.id],
    ),
  ]);

  const corridors = corridorsRes.rows.map(mapCorridor);
  const allResources = corridorResourcesRes.rows.map(mapResource);
  const corridorLocalityNames = new Set(
    corridors.flatMap((c) => [
      c.origin.toLowerCase(),
      c.destination.toLowerCase(),
      c.via.toLowerCase(),
    ]),
  );
  const corridorResources =
    corridors.length > 0
      ? allResources.filter(
          (res) =>
            res.localityId === locality.id ||
            corridorLocalityNames.has(res.localityName.toLowerCase()),
        )
      : resourcesRes.rows.map(mapResource);

  return {
    locality,
    corridors,
    resources: resourcesRes.rows.map(mapResource),
    corridorResources,
    activeAlert: activeAlertRes.rows[0] ? mapAlert(activeAlertRes.rows[0]) : null,
  };
}
