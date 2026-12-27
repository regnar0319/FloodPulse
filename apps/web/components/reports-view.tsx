"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Check, Info, X } from "lucide-react";
import { API_DATA_SHAPES, ApiRequestError, fetchApiData } from "@/lib/api-client";
import type { CitizenReportDto, LocalitySummary, SeverityLevel } from "@/lib/api-types";
import { capitalize, formatIstTime } from "@/lib/format";
import { localityHref, resolveLocality } from "@/lib/locality-selection";
import { EmptyPanel, ErrorPanel, LoadingGrid, PageHeader, RiskBadge } from "./ui-primitives";

const INCIDENT_TYPE_OPTIONS = [
  { value: "waterlogging", label: "Road waterlogging" },
  { value: "road_flood", label: "Flooded street" },
  { value: "overflowing_nallah", label: "Overflowing drainage" },
  { value: "blocked_drain", label: "Blocked drainage" },
  { value: "fallen_tree", label: "Fallen tree / debris" },
] as const;

const SAMPLE_PHOTO_OPTIONS = [
  { value: "", label: "No sample photo" },
  { value: "sim://samples/road-waterlogging.jpg", label: "Sample: road waterlogging" },
  { value: "sim://samples/blocked-drain.jpg", label: "Sample: blocked storm drain" },
  { value: "sim://samples/underpass-pooling.jpg", label: "Sample: underpass pooling" },
] as const;

function reportStatusBadgeClass(status: CitizenReportDto["status"]): string {
  if (status === "verified") {
    return "border-[#6fe0a5]/40 bg-[#6fe0a5]/12 text-[#6fe0a5]";
  }
  if (status === "rejected") {
    return "border-[#ff7d89]/40 bg-[#ff7d89]/12 text-[#ff7d89]";
  }
  return "border-[#ffbe66]/40 bg-[#ffbe66]/12 text-[#ffbe66]";
}

export function ReportsView({ simulated }: { simulated: boolean }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const currentSearch = searchParams.toString();
  const requestedLocality = searchParams.get("locality");
  const [reports, setReports] = useState<CitizenReportDto[]>([]);
  const [localities, setLocalities] = useState<LocalitySummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const [reportType, setReportType] = useState("waterlogging");
  const [localityId, setLocalityId] = useState("");
  const [severity, setSeverity] = useState<SeverityLevel>("high");
  const [description, setDescription] = useState("");
  const [photoRef, setPhotoRef] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const loadVersionRef = useRef(0);
  const mutationVersionRef = useRef(0);

  const loadData = useCallback(async (signal?: AbortSignal) => {
    const reqVersion = ++loadVersionRef.current;
    const mutationAtStart = mutationVersionRef.current;
    setLoading(true);
    setError(null);
    try {
      const [reportData, localityData] = await Promise.all([
        fetchApiData<CitizenReportDto[]>("/api/reports", { signal }, API_DATA_SHAPES.reports),
        fetchApiData<LocalitySummary[]>("/api/localities", { signal }, API_DATA_SHAPES.localities),
      ]);
      if (reqVersion !== loadVersionRef.current) {
        return;
      }
      if (mutationVersionRef.current !== mutationAtStart) {
        void loadData();
        return;
      }
      setReports(reportData);
      setLocalities(localityData);
    } catch (err) {
      if (!signal?.aborted && reqVersion === loadVersionRef.current) {
        setError(err instanceof Error ? err.message : "Failed to load reports.");
      }
    } finally {
      if (!signal?.aborted && reqVersion === loadVersionRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const locality = resolveLocality(localities, requestedLocality);
    const nextLocalityId = locality?.id ?? "";
    setLocalityId((current) => (current === nextLocalityId ? current : nextLocalityId));
  }, [localities, requestedLocality]);

  useEffect(() => {
    const controller = new AbortController();
    void loadData(controller.signal);
    return () => controller.abort();
  }, [loadData]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!simulated || submitting) return;

    const trimmed = description.trim();
    if (trimmed.length < 5) {
      setFeedback({ kind: "err", text: "Description must be at least 5 characters." });
      return;
    }
    if (!resolveLocality(localities, localityId)) {
      setFeedback({ kind: "err", text: "Select an available locality before submitting." });
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      const created = await fetchApiData<CitizenReportDto>(
        "/api/reports",
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            localityId,
            reportType,
            severity,
            description: trimmed,
            photoRef: photoRef || null,
            reporterLabel: "Control room exercise",
          }),
        },
        API_DATA_SHAPES.report,
      );
      mutationVersionRef.current += 1;
      setReports((prev) => [created, ...prev]);
      setDescription("");
      setPhotoRef("");
      setFeedback({ kind: "ok", text: `Submitted report ${created.code} as Pending.` });
    } catch (err) {
      setFeedback({
        kind: "err",
        text: err instanceof Error ? err.message : "Failed to submit report.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleVerify(report: CitizenReportDto, nextStatus: "verified" | "rejected") {
    if (!simulated || verifyingId) return;
    setVerifyingId(report.id);
    setFeedback(null);
    try {
      const updated = await fetchApiData<CitizenReportDto>(
        `/api/reports/${encodeURIComponent(report.id)}/verify`,
        {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ status: nextStatus }),
        },
        API_DATA_SHAPES.report,
      );
      mutationVersionRef.current += 1;
      setReports((prev) => prev.map((r) => (r.id === report.id ? updated : r)));
      setFeedback({
        kind: "ok",
        text: `Report ${report.code} marked as ${capitalize(nextStatus)}.`,
      });
    } catch (err) {
      if (err instanceof ApiRequestError && err.status === 409) {
        setFeedback({
          kind: "err",
          text: `Report ${report.code} was already updated. Queue refreshed.`,
        });
        await loadData();
        return;
      }
      setFeedback({
        kind: "err",
        text: err instanceof Error ? err.message : "Could not update report.",
      });
    } finally {
      setVerifyingId(null);
    }
  }

  const headerRight = simulated ? (
    <span className="rounded-md border border-[#52dfcc]/35 bg-[#52dfcc]/10 px-3 py-1 text-[10px] font-semibold tracking-[0.12em] text-[#52dfcc] uppercase">
      Simulation mode
    </span>
  ) : null;

  if (loading && reports.length === 0) {
    return (
      <div className="space-y-6">
        <PageHeader
          sectionNumber="05"
          title="Citizen reports"
          subtitle="Submit a waterlogging incident and track verification across Mumbai."
          rightSlot={headerRight}
        />
        <LoadingGrid cards={3} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-6">
        <PageHeader
          sectionNumber="05"
          title="Citizen reports"
          subtitle="Submit a waterlogging incident and track verification across Mumbai."
          rightSlot={headerRight}
        />
        <ErrorPanel message={error} onRetry={() => void loadData()} />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        sectionNumber="05"
        title="Citizen reports"
        subtitle="Submit a waterlogging incident and track verification across Mumbai."
        rightSlot={headerRight}
      />

      {feedback ? (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-xs font-medium ${
            feedback.kind === "ok"
              ? "border-[#6fe0a5]/40 bg-[#6fe0a5]/10 text-[#6fe0a5]"
              : "border-[#ff7d89]/40 bg-[#ff7d89]/10 text-[#ff7d89]"
          }`}
        >
          {feedback.text}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Intake form */}
        <section className="fs-panel p-5 lg:col-span-4">
          <h2 className="text-base font-semibold text-[#eaf1f8]">Report an incident</h2>
          <p className="text-xs text-[#8fa1b8]">Choose details for this report</p>

          {!simulated ? (
            <div className="mt-4 rounded-lg border border-[#2a3e58] bg-[#0e1726] p-3 text-xs text-[#8fa1b8]">
              Write actions are disabled while <code>SIMULATION_MODE</code> is false.
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#c6d4e5]" htmlFor="rep-type">
                  Incident type
                </label>
                <select
                  id="rep-type"
                  value={reportType}
                  onChange={(e) => setReportType(e.target.value)}
                  className="w-full rounded-lg border border-[#2a3e58] bg-[#0e1726] px-3 py-2 text-xs text-[#eaf1f8] outline-none focus:border-[#52dfcc]/60"
                >
                  {INCIDENT_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#c6d4e5]" htmlFor="rep-loc">
                  Locality
                </label>
                <select
                  id="rep-loc"
                  value={localityId}
                  disabled={localities.length === 0}
                  onChange={(e) => {
                    const nextLocality = resolveLocality(localities, e.target.value);
                    if (!nextLocality) return;
                    setLocalityId(nextLocality.id);
                    router.replace(localityHref("/reports", currentSearch, nextLocality.id), {
                      scroll: false,
                    });
                  }}
                  className="w-full rounded-lg border border-[#2a3e58] bg-[#0e1726] px-3 py-2 text-xs text-[#eaf1f8] outline-none focus:border-[#52dfcc]/60"
                >
                  {localities.length === 0 ? (
                    <option value="">No localities available</option>
                  ) : null}
                  {localities.map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {loc.name}, Mumbai
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#c6d4e5]" htmlFor="rep-sev">
                  Waterlogging severity
                </label>
                <select
                  id="rep-sev"
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value as SeverityLevel)}
                  className="w-full rounded-lg border border-[#2a3e58] bg-[#0e1726] px-3 py-2 text-xs text-[#eaf1f8] outline-none focus:border-[#52dfcc]/60"
                >
                  <option value="low">Low</option>
                  <option value="moderate">Moderate</option>
                  <option value="high">High</option>
                  <option value="critical">Critical</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#c6d4e5]" htmlFor="rep-desc">
                  Description
                </label>
                <textarea
                  id="rep-desc"
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe water depth, traffic impact, or drain blockage."
                  className="w-full rounded-lg border border-[#2a3e58] bg-[#0e1726] px-3 py-2 text-xs text-[#eaf1f8] placeholder-[#647892] outline-none focus:border-[#52dfcc]/60"
                />
              </div>

              <div>
                <label
                  className="mb-1 block text-xs font-medium text-[#c6d4e5]"
                  htmlFor="rep-photo"
                >
                  Sample photo (no file upload)
                </label>
                <select
                  id="rep-photo"
                  value={photoRef}
                  onChange={(e) => setPhotoRef(e.target.value)}
                  className="w-full rounded-lg border border-[#2a3e58] bg-[#0e1726] px-3 py-2 text-xs text-[#eaf1f8] outline-none focus:border-[#52dfcc]/60"
                >
                  {SAMPLE_PHOTO_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="submit"
                disabled={submitting || localities.length === 0}
                className="w-full rounded-lg bg-[#52dfcc] px-4 py-2.5 text-xs font-semibold text-[#0c1420] transition hover:bg-[#6ae8d7] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? "Submitting…" : "Submit sample report"}
              </button>
            </form>
          )}

          <p className="mt-3 flex items-start gap-2 text-[11px] text-[#8fa1b8]">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#78baff]" aria-hidden="true" />
            This exercise does not notify emergency services.
          </p>
        </section>

        {/* Queue + guide */}
        <div className="flex flex-col gap-4 lg:col-span-8">
          <section className="fs-panel p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-[#eaf1f8]">Report management</h2>
                <p className="text-xs text-[#8fa1b8]">
                  Review incident intake and verification across Mumbai
                </p>
              </div>
              {simulated ? (
                <span className="rounded-md border border-[#52dfcc]/30 bg-[#52dfcc]/10 px-2.5 py-1 text-[10px] font-semibold tracking-[0.1em] text-[#52dfcc] uppercase">
                  Simulated queue
                </span>
              ) : null}
            </div>

            {reports.length === 0 ? (
              <EmptyPanel
                title="No reports yet"
                description="Citizen waterlogging reports will appear here."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#1e2d42] text-[11px] font-medium text-[#8fa1b8]">
                      <th className="py-2.5 pr-3">Code</th>
                      <th className="py-2.5 pr-3">Location</th>
                      <th className="py-2.5 pr-3">Type</th>
                      <th className="py-2.5 pr-3">Time</th>
                      <th className="py-2.5 pr-3">Status</th>
                      <th className="py-2.5 pr-3">Severity</th>
                      {simulated ? <th className="py-2.5 text-right">Actions</th> : null}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1e2d42]/70">
                    {reports.map((report) => {
                      const isPending = report.status === "pending";
                      const isVerifyingAny = verifyingId !== null;
                      return (
                        <tr key={report.id} className="transition hover:bg-[#162336]/50">
                          <td className="py-3 pr-3 align-top font-semibold text-[#52dfcc]">
                            {report.code}
                          </td>
                          <td className="py-3 pr-3 align-top font-medium text-[#eaf1f8]">
                            {report.localityName}
                          </td>
                          <td className="py-3 pr-3 align-top text-[#c6d4e5]">
                            <div>{capitalize(report.reportType.replaceAll("_", " "))}</div>
                            <p className="mt-1 max-w-[260px] text-[11px] leading-snug text-[#8fa1b8]">
                              {report.description}
                            </p>
                          </td>
                          <td className="py-3 pr-3 align-top whitespace-nowrap text-[#8fa1b8]">
                            {formatIstTime(report.reportedAt)} IST
                          </td>
                          <td className="py-3 pr-3 align-top">
                            <span
                              className={`inline-flex rounded-md border px-2 py-0.5 text-[11px] font-medium ${reportStatusBadgeClass(report.status)}`}
                            >
                              {capitalize(report.status)}
                            </span>
                          </td>
                          <td className="py-3 pr-3 align-top">
                            <RiskBadge level={report.severity} compact />
                          </td>
                          {simulated ? (
                            <td className="py-3 text-right align-top">
                              {isPending ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={isVerifyingAny}
                                    onClick={() => void handleVerify(report, "verified")}
                                    className="inline-flex items-center gap-1 rounded border border-[#6fe0a5]/40 bg-[#6fe0a5]/10 px-2 py-1 text-[11px] font-medium text-[#6fe0a5] transition hover:bg-[#6fe0a5]/20 disabled:cursor-not-allowed disabled:opacity-50"
                                  >
                                    <Check className="h-3 w-3" aria-hidden="true" />
                                    Verify
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isVerifyingAny}
                                    onClick={() => void handleVerify(report, "rejected")}
                                    className="inline-flex items-center gap-1 rounded border border-[#ff7d89]/40 bg-[#ff7d89]/10 px-2 py-1 text-[11px] font-medium text-[#ff7d89] transition hover:bg-[#ff7d89]/20 disabled:cursor-not-allowed disabled:opacity-50"
                                  >
                                    <X className="h-3 w-3" aria-hidden="true" />
                                    Reject
                                  </button>
                                </div>
                              ) : (
                                <span className="text-[11px] text-[#647892]">Reviewed</span>
                              )}
                            </td>
                          ) : null}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="fs-panel p-5">
            <h2 className="text-base font-semibold text-[#eaf1f8]">Verification guide</h2>
            <p className="text-xs text-[#8fa1b8]">
              Status reflects review of the report, not a public flood declaration.
            </p>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-[#1e2d42] bg-[#0e1726] p-3">
                <span className="inline-flex rounded border border-[#ffbe66]/40 bg-[#ffbe66]/12 px-2 py-0.5 text-[11px] font-medium text-[#ffbe66]">
                  Pending
                </span>
                <p className="mt-2 text-xs text-[#8fa1b8]">Awaiting duty officer review</p>
              </div>
              <div className="rounded-lg border border-[#1e2d42] bg-[#0e1726] p-3">
                <span className="inline-flex rounded border border-[#6fe0a5]/40 bg-[#6fe0a5]/12 px-2 py-0.5 text-[11px] font-medium text-[#6fe0a5]">
                  Verified
                </span>
                <p className="mt-2 text-xs text-[#8fa1b8]">Confirmed by the control room team</p>
              </div>
              <div className="rounded-lg border border-[#1e2d42] bg-[#0e1726] p-3">
                <span className="inline-flex rounded border border-[#ff7d89]/40 bg-[#ff7d89]/12 px-2 py-0.5 text-[11px] font-medium text-[#ff7d89]">
                  Rejected
                </span>
                <p className="mt-2 text-xs text-[#8fa1b8]">Duplicate or insufficient detail</p>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
