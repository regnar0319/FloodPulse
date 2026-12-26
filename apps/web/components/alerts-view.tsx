"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, ArrowRight, CheckCircle2, Clock, Info, Plus, X } from "lucide-react";
import type {
  AlertCreateResponse,
  AlertDto,
  AlertPreviewResponse,
  ApiErrorEnvelope,
  ApiResponseEnvelope,
  LocalitySummary,
  SeverityLevel,
} from "@/lib/api-types";
import { formatIstDateTime, formatIstTime, padTwo } from "@/lib/format";
import { EmptyPanel, ErrorPanel, LoadingGrid, PageHeader, RiskBadge } from "./ui-primitives";

type AlertTab = "high" | "moderate" | "resolved";

export function AlertsView({ simulated }: { simulated: boolean }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedAlert = searchParams.get("alert");

  const [alerts, setAlerts] = useState<AlertDto[]>([]);
  const [localities, setLocalities] = useState<LocalitySummary[]>([]);
  const [activeTab, setActiveTab] = useState<AlertTab>("high");
  const [selectedCodeOrId, setSelectedCodeOrId] = useState<string | null>(requestedAlert);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const [composerOpen, setComposerOpen] = useState(false);
  const [localityId, setLocalityId] = useState("loc-dadar");
  const [severity, setSeverity] = useState<SeverityLevel>("high");
  const [title, setTitle] = useState("");
  const [situation, setSituation] = useState("");
  const [precautionsText, setPrecautionsText] = useState(
    "Avoid low-lying underpasses\nMonitor drainage and water-level readings",
  );
  const [previewData, setPreviewData] = useState<AlertPreviewResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const composerSessionRef = useRef(0);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [alRes, locRes] = await Promise.all([fetch("/api/alerts"), fetch("/api/localities")]);
      if (!alRes.ok || !locRes.ok) {
        throw new Error("Could not load emergency alerts.");
      }
      const alJson = (await alRes.json()) as ApiResponseEnvelope<AlertDto[]>;
      const locJson = (await locRes.json()) as ApiResponseEnvelope<LocalitySummary[]>;
      setAlerts(alJson.data);
      setLocalities(locJson.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load alerts.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (requestedAlert) {
      setSelectedCodeOrId(requestedAlert);
      const match = alerts.find((a) => a.id === requestedAlert || a.code === requestedAlert);
      if (match) {
        if (match.status === "resolved") setActiveTab("resolved");
        else if (match.severity === "high" || match.severity === "critical") setActiveTab("high");
        else setActiveTab("moderate");
      }
    }
  }, [requestedAlert, alerts]);

  const activeHigh = alerts.filter(
    (a) => a.status === "active" && (a.severity === "high" || a.severity === "critical"),
  );
  const activeModerate = alerts.filter(
    (a) => a.status === "active" && a.severity !== "high" && a.severity !== "critical",
  );
  const resolved = alerts.filter((a) => a.status === "resolved");

  const tabItems =
    activeTab === "high" ? activeHigh : activeTab === "moderate" ? activeModerate : resolved;

  const selectedAlert =
    tabItems.find((a) => a.id === selectedCodeOrId || a.code === selectedCodeOrId) ??
    tabItems[0] ??
    null;

  function handleSelectAlert(alert: AlertDto) {
    setSelectedCodeOrId(alert.code);
    router.replace(`/alerts?alert=${encodeURIComponent(alert.code)}`, { scroll: false });
  }

  function parsePrecautions(): string[] {
    return precautionsText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
  }

  async function handlePreview(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!simulated || busy) return;

    if (title.trim().length < 3 || situation.trim().length < 5) {
      setFeedback({
        kind: "err",
        text: "Please enter a title (min 3 chars) and situation (min 5 chars).",
      });
      return;
    }

    const loc = localities.find((l) => l.id === localityId);
    const targetWards = loc ? [loc.wardCode] : ["G/N"];

    const session = composerSessionRef.current;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/alerts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          localityId,
          severity,
          targetWards,
          title: title.trim(),
          situation: situation.trim(),
          precautions: parsePrecautions(),
          preview: true,
        }),
      });
      if (composerSessionRef.current !== session) return;
      if (!res.ok) {
        const errJson = (await res.json()) as ApiErrorEnvelope;
        if (composerSessionRef.current !== session) return;
        setFeedback({ kind: "err", text: errJson.error?.message ?? "Could not preview alert." });
        return;
      }
      const json = (await res.json()) as ApiResponseEnvelope<AlertPreviewResponse>;
      if (composerSessionRef.current !== session) return;
      setPreviewData(json.data);
    } catch {
      if (composerSessionRef.current !== session) return;
      setFeedback({ kind: "err", text: "Network error previewing alert." });
    } finally {
      if (composerSessionRef.current === session) {
        setBusy(false);
      }
    }
  }

  async function handleConfirmCreate() {
    if (!simulated || !previewData || busy) return;
    const session = composerSessionRef.current;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/alerts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          localityId: previewData.alert.localityId,
          severity: previewData.alert.severity,
          targetWards: previewData.alert.targetWards,
          title: previewData.alert.title,
          situation: previewData.alert.situation,
          precautions: previewData.alert.precautions,
          preview: false,
        }),
      });
      if (!res.ok) {
        const errJson = (await res.json()) as ApiErrorEnvelope;
        if (composerSessionRef.current !== session) return;
        setFeedback({ kind: "err", text: errJson.error?.message ?? "Could not create alert." });
        return;
      }
      const json = (await res.json()) as ApiResponseEnvelope<AlertCreateResponse>;
      const created = json.data.alert;
      setAlerts((prev) => [created, ...prev]);
      if (composerSessionRef.current !== session) return;
      setActiveTab(
        created.severity === "high" || created.severity === "critical" ? "high" : "moderate",
      );
      setSelectedCodeOrId(created.code);
      setPreviewData(null);
      setComposerOpen(false);
      setTitle("");
      setSituation("");
      setFeedback({
        kind: "ok",
        text: `Created simulated alert ${created.code}. No public notification was sent.`,
      });
      router.replace(`/alerts?alert=${encodeURIComponent(created.code)}`, { scroll: false });
    } catch {
      if (composerSessionRef.current !== session) return;
      setFeedback({ kind: "err", text: "Network error creating alert." });
    } finally {
      if (composerSessionRef.current === session) {
        setBusy(false);
      }
    }
  }

  function closeComposer() {
    composerSessionRef.current += 1;
    setBusy(false);
    setComposerOpen(false);
    setPreviewData(null);
  }

  const headerRight = simulated ? (
    <button
      type="button"
      disabled={busy}
      onClick={() => {
        composerSessionRef.current += 1;
        setPreviewData(null);
        setComposerOpen((open) => !open);
      }}
      className="inline-flex items-center gap-1.5 rounded-lg bg-[#52dfcc] px-3.5 py-2 text-xs font-semibold text-[#0c1420] transition hover:bg-[#6ae8d7] disabled:cursor-not-allowed disabled:opacity-60"
    >
      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
      Simulate creating an alert
    </button>
  ) : null;

  if (loading && alerts.length === 0) {
    return (
      <div className="space-y-6">
        <PageHeader
          sectionNumber="06"
          title="Emergency alerts"
          subtitle="Review flood warnings and preview how an alert is created."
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
          sectionNumber="06"
          title="Emergency alerts"
          subtitle="Review flood warnings and preview how an alert is created."
          rightSlot={headerRight}
        />
        <ErrorPanel message={error} onRetry={() => void loadData()} />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        sectionNumber="06"
        title="Emergency alerts"
        subtitle="Review flood warnings and preview how an alert is created."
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

      {/* Composer drawer */}
      {simulated && composerOpen ? (
        <section className="fs-panel border-[#52dfcc]/35 p-5">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#eaf1f8]">
                {previewData ? "Confirm simulated alert" : "Simulate creating an alert"}
              </h2>
              <p className="text-xs text-[#8fa1b8]">
                Preview first, then explicitly confirm. No public notification is sent.
              </p>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={closeComposer}
              aria-label="Close alert composer"
              className="rounded-lg border border-[#2a3e58] p-1.5 text-[#8fa1b8] hover:text-[#eaf1f8] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {!previewData ? (
            <form onSubmit={handlePreview} className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#c6d4e5]" htmlFor="al-loc">
                  Locality
                </label>
                <select
                  id="al-loc"
                  value={localityId}
                  onChange={(e) => setLocalityId(e.target.value)}
                  className="w-full rounded-lg border border-[#2a3e58] bg-[#0e1726] px-3 py-2 text-xs text-[#eaf1f8] outline-none focus:border-[#52dfcc]/60"
                >
                  {localities.map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {loc.name} ({loc.wardCode})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#c6d4e5]" htmlFor="al-sev">
                  Severity
                </label>
                <select
                  id="al-sev"
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value as SeverityLevel)}
                  className="w-full rounded-lg border border-[#2a3e58] bg-[#0e1726] px-3 py-2 text-xs text-[#eaf1f8] outline-none focus:border-[#52dfcc]/60"
                >
                  <option value="high">High</option>
                  <option value="moderate">Moderate</option>
                  <option value="low">Low</option>
                </select>
              </div>

              <div className="md:col-span-2">
                <label className="mb-1 block text-xs font-medium text-[#c6d4e5]" htmlFor="al-title">
                  Alert title
                </label>
                <input
                  id="al-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="High Risk Flood Alert - Dadar"
                  className="w-full rounded-lg border border-[#2a3e58] bg-[#0e1726] px-3 py-2 text-xs text-[#eaf1f8] placeholder-[#647892] outline-none focus:border-[#52dfcc]/60"
                />
              </div>

              <div className="md:col-span-2">
                <label className="mb-1 block text-xs font-medium text-[#c6d4e5]" htmlFor="al-sit">
                  Predicted situation
                </label>
                <textarea
                  id="al-sit"
                  rows={2}
                  value={situation}
                  onChange={(e) => setSituation(e.target.value)}
                  placeholder="Describe expected waterlogging and impacted corridors."
                  className="w-full rounded-lg border border-[#2a3e58] bg-[#0e1726] px-3 py-2 text-xs text-[#eaf1f8] placeholder-[#647892] outline-none focus:border-[#52dfcc]/60"
                />
              </div>

              <div className="md:col-span-2">
                <label className="mb-1 block text-xs font-medium text-[#c6d4e5]" htmlFor="al-prec">
                  Recommended precautions (one per line)
                </label>
                <textarea
                  id="al-prec"
                  rows={3}
                  value={precautionsText}
                  onChange={(e) => setPrecautionsText(e.target.value)}
                  className="w-full rounded-lg border border-[#2a3e58] bg-[#0e1726] px-3 py-2 text-xs text-[#eaf1f8] outline-none focus:border-[#52dfcc]/60"
                />
              </div>

              <div className="flex items-center justify-end gap-2 md:col-span-2">
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-[#52dfcc] px-4 py-2 text-xs font-semibold text-[#0c1420] transition hover:bg-[#6ae8d7] disabled:opacity-60"
                >
                  {busy ? "Generating preview…" : "Preview alert"}
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              <div className="rounded-xl border border-[#2a3e58] bg-[#0e1726] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[#eaf1f8]">
                    {previewData.alert.title}
                  </h3>
                  <RiskBadge level={previewData.alert.severity} />
                </div>
                <p className="mt-1 text-xs text-[#8fa1b8]">
                  Locality: {previewData.alert.localityName} · Wards:{" "}
                  {previewData.alert.targetWards.join(", ")} · Dispatch:{" "}
                  {previewData.dispatchStatus} (not persisted yet)
                </p>
                <p className="mt-3 text-xs text-[#c6d4e5]">{previewData.alert.situation}</p>
                {previewData.alert.precautions.length > 0 ? (
                  <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-[#c6d4e5]">
                    {previewData.alert.precautions.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-[#8fa1b8]">
                  Exercise alert only. No public notification is sent.
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPreviewData(null)}
                    disabled={busy}
                    className="rounded-lg border border-[#2a3e58] bg-[#162336] px-3 py-2 text-xs font-medium text-[#eaf1f8] hover:border-[#52dfcc]/40"
                  >
                    Back to edit
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleConfirmCreate()}
                    className="rounded-lg bg-[#52dfcc] px-4 py-2 text-xs font-semibold text-[#0c1420] transition hover:bg-[#6ae8d7] disabled:opacity-60"
                  >
                    {busy ? "Creating…" : "Confirm & create simulated alert"}
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>
      ) : null}

      {/* Three count cards */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="fs-panel p-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-[#8fa1b8]">Active high-risk alerts</p>
              <p className="mt-2 text-3xl font-semibold text-[#ff7d89]">
                {padTwo(activeHigh.length)}
              </p>
            </div>
            <div className="rounded-lg border border-[#ff7d89]/25 bg-[#ff7d89]/10 p-2 text-[#ff7d89]">
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            </div>
          </div>
          <p className="mt-3 text-[10px] font-semibold tracking-[0.12em] text-[#8fa1b8] uppercase">
            Exercise total
          </p>
        </div>

        <div className="fs-panel p-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-[#8fa1b8]">Moderate &amp; low warnings</p>
              <p className="mt-2 text-3xl font-semibold text-[#ffbe66]">
                {padTwo(activeModerate.length)}
              </p>
            </div>
            <div className="rounded-lg border border-[#ffbe66]/25 bg-[#ffbe66]/10 p-2 text-[#ffbe66]">
              <Clock className="h-4 w-4" aria-hidden="true" />
            </div>
          </div>
          <p className="mt-3 text-[10px] font-semibold tracking-[0.12em] text-[#8fa1b8] uppercase">
            Exercise total
          </p>
        </div>

        <div className="fs-panel p-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-[#8fa1b8]">Resolved alerts</p>
              <p className="mt-2 text-3xl font-semibold text-[#6fe0a5]">
                {padTwo(resolved.length)}
              </p>
            </div>
            <div className="rounded-lg border border-[#6fe0a5]/25 bg-[#6fe0a5]/10 p-2 text-[#6fe0a5]">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            </div>
          </div>
          <p className="mt-3 text-[10px] font-semibold tracking-[0.12em] text-[#8fa1b8] uppercase">
            Exercise total
          </p>
        </div>
      </section>

      {/* Queue + Details */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="fs-panel flex flex-col p-5 lg:col-span-7">
          <h2 className="text-base font-semibold text-[#eaf1f8]">Alert queue</h2>
          <p className="text-xs text-[#8fa1b8]">Warnings sorted by newest first</p>

          <div className="mt-4 flex flex-wrap gap-2" role="tablist" aria-label="Alert categories">
            {(
              [
                { key: "high", label: "Active high risk" },
                { key: "moderate", label: "Moderate & low" },
                { key: "resolved", label: "Resolved" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                  activeTab === tab.key
                    ? "border-[#52dfcc]/60 bg-[#52dfcc] text-[#0c1420]"
                    : "border-[#2a3e58] bg-[#162336] text-[#c6d4e5] hover:border-[#52dfcc]/40"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {tabItems.length === 0 ? (
            <div className="mt-4">
              <EmptyPanel
                title="No alerts in this queue"
                description="Switch tabs to inspect other alert categories."
              />
            </div>
          ) : (
            <ul className="mt-4 space-y-2.5">
              {tabItems.map((alert) => {
                const isSelected = selectedAlert?.id === alert.id;
                return (
                  <li key={alert.id}>
                    <button
                      type="button"
                      onClick={() => handleSelectAlert(alert)}
                      className={`flex w-full items-center justify-between gap-3 rounded-xl border p-3.5 text-left transition ${
                        isSelected
                          ? "border-[#52dfcc]/55 bg-[#52dfcc]/8"
                          : "border-[#1e2d42] bg-[#0e1726] hover:border-[#2a3e58]"
                      }`}
                    >
                      <div className="flex min-w-0 items-start gap-3">
                        <div
                          className={`mt-0.5 rounded-lg p-1.5 ${
                            alert.severity === "high" || alert.severity === "critical"
                              ? "bg-[#ff7d89]/12 text-[#ff7d89]"
                              : alert.severity === "moderate"
                                ? "bg-[#ffbe66]/12 text-[#ffbe66]"
                                : "bg-[#6fe0a5]/12 text-[#6fe0a5]"
                          }`}
                        >
                          <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[#eaf1f8]">
                            {alert.localityName}
                          </p>
                          <p className="truncate text-xs text-[#c6d4e5]">{alert.title}</p>
                          <p className="mt-0.5 text-[11px] text-[#8fa1b8]">
                            {alert.code} · {formatIstTime(alert.issuedAt)} IST
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <RiskBadge level={alert.severity} compact />
                        <ArrowRight className="h-3.5 w-3.5 text-[#647892]" aria-hidden="true" />
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="fs-panel flex flex-col justify-between p-5 lg:col-span-5">
          {!selectedAlert ? (
            <EmptyPanel
              title="No alert selected"
              description="Select an alert from the queue to review its situation and precautions."
            />
          ) : (
            <>
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-[#eaf1f8]">Alert details</h2>
                    <p className="text-[11px] text-[#8fa1b8]">
                      {selectedAlert.code} · {formatIstDateTime(selectedAlert.issuedAt)}
                    </p>
                  </div>
                  <span
                    className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold tracking-[0.08em] uppercase ${
                      selectedAlert.status === "active"
                        ? "border-[#ff7d89]/40 bg-[#ff7d89]/12 text-[#ff7d89]"
                        : "border-[#6fe0a5]/40 bg-[#6fe0a5]/12 text-[#6fe0a5]"
                    }`}
                  >
                    {selectedAlert.status}
                  </span>
                </div>

                <p className="mt-5 text-[10px] font-semibold tracking-[0.12em] text-[#8fa1b8] uppercase">
                  Affected locality
                </p>
                <p className="mt-1 text-2xl font-semibold text-[#eaf1f8]">
                  {selectedAlert.localityName}, Mumbai
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <RiskBadge level={selectedAlert.severity} />
                  <span className="text-[11px] text-[#8fa1b8]">
                    Wards: {selectedAlert.targetWards.join(", ")} · {selectedAlert.dispatchStatus}
                  </span>
                </div>

                <p className="mt-5 text-[10px] font-semibold tracking-[0.12em] text-[#8fa1b8] uppercase">
                  Predicted situation
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-[#c6d4e5]">
                  {selectedAlert.situation}
                </p>

                <p className="mt-5 text-[10px] font-semibold tracking-[0.12em] text-[#8fa1b8] uppercase">
                  Recommended precautions
                </p>
                {selectedAlert.precautions.length === 0 ? (
                  <p className="mt-2 text-xs text-[#8fa1b8]">No precautions recorded.</p>
                ) : (
                  <ul className="mt-2 space-y-2">
                    {selectedAlert.precautions.map((prec) => (
                      <li
                        key={prec}
                        className="flex items-start gap-2 rounded-lg border border-[#1e2d42] bg-[#0e1726] px-3 py-2 text-xs text-[#c6d4e5]"
                      >
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#ffbe66]" />
                        <span>{prec}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="mt-5 space-y-3">
                <div className="flex items-start gap-2 rounded-lg border border-[#1e2d42] bg-[#0e1726] px-3 py-2.5 text-xs text-[#8fa1b8]">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#78baff]" aria-hidden="true" />
                  <span>Exercise alert only. No public notification is sent.</span>
                </div>

                <Link
                  href={`/response?locality=${encodeURIComponent(selectedAlert.localityId)}`}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#52dfcc] px-4 py-2.5 text-xs font-semibold text-[#0c1420] transition hover:bg-[#6ae8d7]"
                >
                  Open response &amp; routes
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
