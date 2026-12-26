import type { RiskLevel, SeverityLevel } from "@/lib/api-types";

export interface RainfallBand {
  key: "light" | "moderate" | "heavy" | "extreme";
  label: string;
  rangeLabel: string;
  description: string;
  accentVar: string;
}

export const RAINFALL_BANDS: RainfallBand[] = [
  {
    key: "light",
    label: "Light",
    rangeLabel: "< 25 mm/hr",
    description: "Light rainfall",
    accentVar: "var(--fs-low)",
  },
  {
    key: "moderate",
    label: "Moderate",
    rangeLabel: "25–64 mm/hr",
    description: "Moderate rainfall",
    accentVar: "var(--fs-info)",
  },
  {
    key: "heavy",
    label: "Heavy",
    rangeLabel: "65–99 mm/hr",
    description: "Heavy rainfall",
    accentVar: "var(--fs-moderate)",
  },
  {
    key: "extreme",
    label: "Extreme",
    rangeLabel: "≥ 100 mm/hr",
    description: "Extreme rainfall",
    accentVar: "var(--fs-high)",
  },
];

export function getRainfallBand(mmHr: number): RainfallBand {
  if (mmHr >= 100) {
    return RAINFALL_BANDS[3] as RainfallBand;
  }
  if (mmHr >= 65) {
    return RAINFALL_BANDS[2] as RainfallBand;
  }
  if (mmHr >= 25) {
    return RAINFALL_BANDS[1] as RainfallBand;
  }
  return RAINFALL_BANDS[0] as RainfallBand;
}

export function formatIstDateTime(iso: string | null | undefined): string {
  if (!iso) {
    return "Unavailable";
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "Unavailable";
  }
  const day = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
  }).format(date);
  const month = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    month: "short",
  })
    .format(date)
    .toUpperCase();
  const year = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
  }).format(date);
  const time = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
  return `${day} ${month} ${year} · ${time} IST`;
}

export function formatIstTime(iso: string | null | undefined): string {
  if (!iso) {
    return "--:--";
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "--:--";
  }
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

export function riskLabel(level: RiskLevel): string {
  if (level === "high") return "High risk";
  if (level === "moderate") return "Moderate";
  return "Low";
}

export function riskShortLabel(level: RiskLevel): string {
  if (level === "high") return "High";
  if (level === "moderate") return "Moderate";
  return "Low";
}

export function riskColorHex(level: RiskLevel | SeverityLevel): string {
  if (level === "high" || level === "critical") return "#ff7d89";
  if (level === "moderate") return "#ffbe66";
  return "#6fe0a5";
}

export function capitalize(value: string): string {
  if (!value) return value;
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function padTwo(value: number): string {
  return String(value).padStart(2, "0");
}
