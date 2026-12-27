export type RiskLevel = "low" | "moderate" | "high";
export type SeverityLevel = "low" | "moderate" | "high" | "critical";
export type DrainageStatus = "clear" | "constrained" | "blocked" | "critical";
export type LocalityStatus = "normal" | "watch" | "waterlogged" | "flooded" | "evacuating";
export type WeatherKind = "observed" | "forecast";
export type ReportStatus = "pending" | "verified" | "rejected";
export type AlertStatus = "active" | "resolved";
export type AlertDispatchStatus = "simulated" | "draft" | "dispatched" | "superseded";
export type CorridorStatus = "safe" | "caution" | "blocked";
export type ResourceType = "hospital" | "shelter" | "staging";
export type ResourceStatus = "available" | "standby" | "deployed" | "full";
export type MapLayerName =
  "markers" | "heatmap" | "incidents" | "drainage" | "sensors" | "corridors";

export interface LocalitySummary {
  id: string;
  wardId: string;
  wardCode: string;
  wardName: string;
  slug: string;
  name: string;
  lat: number;
  lng: number;
  elevationM: number;
  floodHistoryYears: number;
  floodHistoryTotalYears: number;
  drainageStatus: DrainageStatus;
  riskScore: number;
  riskLevel: RiskLevel;
  probability: number;
  severity: SeverityLevel;
  rainMmHr: number;
  waterLevelM: number;
  factors: Record<string, number | string>;
  currentStatus: LocalityStatus;
  updatedAt: string;
}

export interface HistoricalComparisonDto {
  id: string;
  localityId: string;
  year: number;
  value: number;
  label: string;
  isIllustrative: boolean;
  notes: string | null;
  createdAt: string;
}

export interface WeatherReadingDto {
  id: string;
  observedAt: string;
  rainMmHr: number;
  temperatureC: number;
  humidityPct: number;
  windKmh: number;
  windDirection: string;
  kind: WeatherKind;
  source: string;
}

export interface DrainageNodeDto {
  id: string;
  code: string;
  localityId: string;
  localityName: string;
  name: string;
  status: DrainageStatus;
  capacityLoadPct: number;
  isBlocked: boolean;
  hasSilt: boolean;
  lastSeen: string;
}

export interface WaterLevelSensorDto {
  id: string;
  code: string;
  localityId: string;
  localityName: string;
  drainageNodeId: string | null;
  name: string;
  depthM: number;
  capacityLoadPct: number;
  isBlocked: boolean;
  hasSilt: boolean;
  lastSeen: string;
}

export interface CitizenReportDto {
  id: string;
  code: string;
  localityId: string;
  localityName: string;
  reportType: string;
  severity: SeverityLevel;
  description: string;
  photoRef: string | null;
  status: ReportStatus;
  reporterLabel: string | null;
  reportedAt: string;
  reviewedAt: string | null;
}

export interface AlertDto {
  id: string;
  code: string;
  localityId: string;
  localityName: string;
  severity: SeverityLevel;
  targetWards: string[];
  title: string;
  situation: string;
  precautions: string[];
  status: AlertStatus;
  dispatchStatus: AlertDispatchStatus;
  issuedAt: string;
  resolvedAt: string | null;
}

export interface OperationalAuditEventDto {
  id: string;
  entityType: "report" | "alert";
  entityCode: string;
  localityName: string | null;
  eventType: "created" | "status_changed";
  previousStatus: string | null;
  newStatus: string;
  changedAt: string;
}

export interface ResponseCorridorDto {
  id: string;
  code: string;
  name: string;
  origin: string;
  destination: string;
  via: string;
  status: CorridorStatus;
  distanceKm: number;
  path: Array<[number, number]>;
  notes: string | null;
  updatedAt: string;
}

export interface ResourceDto {
  id: string;
  code: string;
  wardId: string;
  localityId: string;
  localityName: string;
  name: string;
  resourceType: ResourceType;
  lat: number;
  lng: number;
  status: ResourceStatus;
  capacity: number | null;
  notes: string | null;
  updatedAt: string;
}

export interface HeatmapPoint {
  localityId: string;
  name: string;
  lat: number;
  lng: number;
  weight: number;
  riskLevel: RiskLevel;
}

export interface OverviewResponse {
  totalZones: number;
  highRiskCount: number;
  wardCount: number;
  totalReports: number;
  pendingReports: number;
  currentRainMmHr: number;
  calculated24hRainMm: number;
  rainfallTrend: WeatherReadingDto[];
  activeAlerts: AlertDto[];
  watchlist: LocalitySummary[];
  latestWeather: WeatherReadingDto | null;
}

export interface WeatherResponse {
  current: WeatherReadingDto | null;
  calculated24hRainMm: number;
  observed: WeatherReadingDto[];
  forecast: WeatherReadingDto[];
}

export interface MapLayersResponse {
  markers: LocalitySummary[];
  heatmap: HeatmapPoint[];
  incidents: CitizenReportDto[];
  drainage: DrainageNodeDto[];
  sensors: WaterLevelSensorDto[];
  corridors: ResponseCorridorDto[];
}

export interface PredictionCurvePoint {
  rainfallMmHr: number;
  estimatedRiskPct: number;
}

export interface PredictionResponse {
  locality: LocalitySummary;
  probability: number | null;
  severity: SeverityLevel | null;
  factors: Record<string, number | string>;
  historicalComparison: HistoricalComparisonDto[];
  curvePoints: PredictionCurvePoint[];
  vulnerableLocalities: LocalitySummary[];
}

export interface RoutesResponse {
  locality: LocalitySummary;
  corridors: ResponseCorridorDto[];
  resources: ResourceDto[];
  corridorResources: ResourceDto[];
  activeAlert: AlertDto | null;
}

export interface CreateReportRequest {
  localityId: string;
  reportType: string;
  severity: SeverityLevel;
  description: string;
  photoRef?: string | null;
  reporterLabel?: string | null;
}

export interface VerifyReportRequest {
  status: "verified" | "rejected";
}

export interface CreateAlertRequest {
  localityId: string;
  severity: SeverityLevel;
  targetWards: string[];
  title: string;
  situation: string;
  precautions?: string[];
  preview?: boolean;
}

export interface AlertPreviewResponse {
  persisted: false;
  preview: true;
  dispatchStatus: "simulated";
  alert: Omit<AlertDto, "id" | "code" | "issuedAt" | "resolvedAt">;
}

export interface AlertCreateResponse {
  persisted: true;
  preview: false;
  dispatchStatus: "simulated";
  alert: AlertDto;
}

export type VerifyReportResult =
  | { outcome: "ok"; report: CitizenReportDto }
  | { outcome: "not_found" }
  | { outcome: "conflict"; currentStatus: ReportStatus };

export type ResolveAlertResult =
  | { outcome: "ok"; alert: AlertDto }
  | { outcome: "not_found" }
  | { outcome: "conflict"; currentStatus: AlertStatus };
