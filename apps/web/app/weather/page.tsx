import { WeatherView } from "@/components/weather-view";
import { isSimulationMode } from "@/lib/simulation";

export const dynamic = "force-dynamic";

export default function WeatherPage() {
  return <WeatherView simulated={isSimulationMode()} />;
}
