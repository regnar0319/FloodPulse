// TODO(m3): Replace static illustrative curve with scenario engine and live ingestion adapters.
// Single server-side definition of the illustrative rainfall vs. waterlogging
// risk curve returned by GET /api/predictions/:localityId.

export interface PredictionCurvePoint {
  rainfallMmHr: number;
  estimatedRiskPct: number;
}

export const ILLUSTRATIVE_RISK_CURVE: PredictionCurvePoint[] = [
  { rainfallMmHr: 0, estimatedRiskPct: 6 },
  { rainfallMmHr: 12, estimatedRiskPct: 12 },
  { rainfallMmHr: 22, estimatedRiskPct: 20 },
  { rainfallMmHr: 35, estimatedRiskPct: 35 },
  { rainfallMmHr: 48, estimatedRiskPct: 52 },
  { rainfallMmHr: 57, estimatedRiskPct: 65 },
  { rainfallMmHr: 74, estimatedRiskPct: 82 },
  { rainfallMmHr: 85, estimatedRiskPct: 87 },
  { rainfallMmHr: 98, estimatedRiskPct: 95 },
];
