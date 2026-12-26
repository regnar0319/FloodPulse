import type { ReactNode } from "react";
import { AlertTriangle, Inbox } from "lucide-react";
import type { RiskLevel, SeverityLevel } from "@/lib/api-types";
import { riskLabel, riskShortLabel } from "@/lib/format";

export function RiskBadge({
  level,
  compact = false,
}: {
  level: RiskLevel | SeverityLevel;
  compact?: boolean;
}) {
  const normalized: RiskLevel =
    level === "high" || level === "critical" ? "high" : level === "moderate" ? "moderate" : "low";

  const tone =
    normalized === "high"
      ? "border-[#ff7d89]/40 bg-[#ff7d89]/12 text-[#ff7d89]"
      : normalized === "moderate"
        ? "border-[#ffbe66]/40 bg-[#ffbe66]/12 text-[#ffbe66]"
        : "border-[#6fe0a5]/40 bg-[#6fe0a5]/12 text-[#6fe0a5]";

  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${tone}`}
    >
      {compact ? riskShortLabel(normalized) : riskLabel(normalized)}
    </span>
  );
}

export function PageHeader({
  sectionNumber,
  title,
  subtitle,
  rightSlot,
}: {
  sectionNumber: string;
  title: string;
  subtitle: string;
  rightSlot?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <p className="text-[11px] font-semibold tracking-[0.12em] text-[#52dfcc] uppercase">
          Mumbai Control Room / {sectionNumber}
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#eaf1f8] sm:text-[28px]">
          {title}
        </h1>
        <p className="mt-1 text-sm text-[#8fa1b8]">{subtitle}</p>
      </div>
      {rightSlot ? <div className="flex shrink-0 items-center gap-2">{rightSlot}</div> : null}
    </div>
  );
}

export function ErrorPanel({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div
      role="alert"
      className="fs-panel flex flex-col items-start justify-between gap-4 border-[#ff7d89]/40 p-6 sm:flex-row sm:items-center"
    >
      <div className="flex items-start gap-3">
        <div className="rounded-lg bg-[#ff7d89]/12 p-2 text-[#ff7d89]">
          <AlertTriangle className="h-5 w-5" aria-hidden="true" />
        </div>
        <div>
          <p className="text-sm font-medium text-[#eaf1f8]">Unable to load data</p>
          <p className="mt-0.5 text-xs text-[#8fa1b8]">{message}</p>
        </div>
      </div>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="rounded-lg border border-[#2a3e58] bg-[#162336] px-3 py-1.5 text-xs font-medium text-[#eaf1f8] transition hover:border-[#52dfcc]/60 hover:text-[#52dfcc]"
        >
          Retry
        </button>
      ) : null}
    </div>
  );
}

export function EmptyPanel({ title, description }: { title: string; description: string }) {
  return (
    <div className="fs-panel flex flex-col items-center justify-center gap-2 p-8 text-center">
      <div className="rounded-lg bg-[#162336] p-2.5 text-[#8fa1b8]">
        <Inbox className="h-5 w-5" aria-hidden="true" />
      </div>
      <p className="text-sm font-medium text-[#eaf1f8]">{title}</p>
      <p className="max-w-md text-xs text-[#8fa1b8]">{description}</p>
    </div>
  );
}

export function LoadingGrid({ cards = 4 }: { cards?: number }) {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: cards }).map((_, idx) => (
          <div key={idx} className="fs-panel h-28 animate-pulse bg-[#121d2d]" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="fs-panel h-80 animate-pulse bg-[#121d2d] lg:col-span-2" />
        <div className="fs-panel h-80 animate-pulse bg-[#121d2d]" />
      </div>
    </div>
  );
}
