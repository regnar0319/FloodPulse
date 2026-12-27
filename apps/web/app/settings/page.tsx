import { getOverviewData } from "@floodshield/db";
import { PageHeader } from "@/components/ui-primitives";
import { formatIstDateTime } from "@/lib/format";
import { isMapApiKeyConfigured } from "@/lib/map-config";
import { isSimulationMode } from "@/lib/simulation";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const simulated = isSimulationMode();
  const mapApiKeyConfigured = isMapApiKeyConfigured();

  let demoTimeText = "Unavailable";
  try {
    const overview = await getOverviewData();
    const ts = overview.watchlist[0]?.updatedAt ?? overview.latestWeather?.observedAt ?? null;
    demoTimeText = formatIstDateTime(ts);
  } catch {
    demoTimeText = "Unavailable";
  }

  return (
    <div className="space-y-6">
      <PageHeader
        sectionNumber="08"
        title="Settings"
        subtitle="Read-only environment status and exercise configuration."
      />

      <section className="fs-panel max-w-2xl p-6">
        <h2 className="text-base font-semibold text-[#eaf1f8]">Runtime configuration</h2>
        <p className="mt-1 text-xs text-[#8fa1b8]">
          Values are read on the server per request. Secret values are never displayed.
        </p>

        <dl className="mt-5 divide-y divide-[#1e2d42] text-sm">
          <div className="flex items-center justify-between py-3">
            <dt className="text-[#8fa1b8]">Simulation mode</dt>
            <dd
              className={`rounded-md border px-2.5 py-0.5 text-xs font-medium ${
                simulated
                  ? "border-[#52dfcc]/35 bg-[#52dfcc]/10 text-[#52dfcc]"
                  : "border-[#2a3e58] bg-[#162336] text-[#c6d4e5]"
              }`}
            >
              {simulated ? "Enabled" : "Disabled"}
            </dd>
          </div>

          <div className="flex items-center justify-between py-3">
            <dt className="text-[#8fa1b8]">Demo data reference time</dt>
            <dd className="font-medium text-[#eaf1f8]">{demoTimeText}</dd>
          </div>

          <div className="flex items-center justify-between py-3">
            <dt className="text-[#8fa1b8]">Map tile API key configured</dt>
            <dd className="font-medium text-[#eaf1f8]">{mapApiKeyConfigured ? "Yes" : "No"}</dd>
          </div>

          <div className="flex items-center justify-between gap-4 py-3">
            <dt className="text-[#8fa1b8]">Reset database command</dt>
            <dd>
              <code className="rounded border border-[#2a3e58] bg-[#0e1726] px-2.5 py-1 text-xs text-[#52dfcc]">
                pnpm db:reset
              </code>
            </dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
