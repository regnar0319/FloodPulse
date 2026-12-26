import { OverviewView } from "@/components/overview-view";
import { isSimulationMode } from "@/lib/simulation";

export const dynamic = "force-dynamic";

export default function HomePage() {
  return <OverviewView simulated={isSimulationMode()} />;
}
