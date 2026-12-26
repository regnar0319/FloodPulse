import { Suspense } from "react";
import { AlertsView } from "@/components/alerts-view";
import { LoadingGrid, PageHeader } from "@/components/ui-primitives";
import { isSimulationMode } from "@/lib/simulation";

export const dynamic = "force-dynamic";

export default function AlertsPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-6">
          <PageHeader
            sectionNumber="06"
            title="Emergency alerts"
            subtitle="Review flood warnings and preview how an alert is created."
          />
          <LoadingGrid cards={3} />
        </div>
      }
    >
      <AlertsView simulated={isSimulationMode()} />
    </Suspense>
  );
}
