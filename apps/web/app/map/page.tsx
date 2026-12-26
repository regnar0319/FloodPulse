import { Suspense } from "react";
import { RiskMapView } from "@/components/risk-map-view";
import { LoadingGrid, PageHeader } from "@/components/ui-primitives";

export const dynamic = "force-dynamic";

export default function MapPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-6">
          <PageHeader
            sectionNumber="02"
            title="Flood risk map"
            subtitle="Explore flood exposure, drainage and sensor coverage across Mumbai."
          />
          <LoadingGrid cards={3} />
        </div>
      }
    >
      <RiskMapView />
    </Suspense>
  );
}
