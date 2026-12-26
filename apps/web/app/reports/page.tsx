import { ReportsView } from "@/components/reports-view";
import { isSimulationMode } from "@/lib/simulation";

export const dynamic = "force-dynamic";

export default function ReportsPage() {
  return <ReportsView simulated={isSimulationMode()} />;
}
