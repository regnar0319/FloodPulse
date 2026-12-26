import { Suspense } from "react";
import { PredictionView } from "@/components/prediction-view";
import { LoadingGrid, PageHeader } from "@/components/ui-primitives";
import { isSimulationMode } from "@/lib/simulation";

export const dynamic = "force-dynamic";

export default function PredictionPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-6">
          <PageHeader
            sectionNumber="04"
            title="Flood prediction"
            subtitle="Compare hyperlocal waterlogging risk and see what drives the estimate."
          />
          <LoadingGrid cards={3} />
        </div>
      }
    >
      <PredictionView simulated={isSimulationMode()} />
    </Suspense>
  );
}
