import { Suspense } from "react";
import { ResponseView } from "@/components/response-view";
import { LoadingGrid, PageHeader } from "@/components/ui-primitives";

export const dynamic = "force-dynamic";

export default function ResponsePage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-6">
          <PageHeader
            sectionNumber="07"
            title="Response & routes"
            subtitle="Review affected roads, alternate corridors and nearby response resources."
          />
          <LoadingGrid cards={3} />
        </div>
      }
    >
      <ResponseView />
    </Suspense>
  );
}
