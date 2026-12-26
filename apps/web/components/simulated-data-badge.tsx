import { isSimulationMode } from "@/lib/simulation";

export interface SimulatedDataBadgeProps {
  /**
   * Optional override; defaults to the server-side `SIMULATION_MODE` flag.
   */
  simulated?: boolean;
  className?: string;
}

/**
 * Reusable badge indicating that displayed data is simulated.
 * Renders nothing when simulation mode is disabled.
 */
export function SimulatedDataBadge({ simulated, className }: SimulatedDataBadgeProps) {
  const isSimulated = simulated ?? isSimulationMode();

  if (!isSimulated) {
    return null;
  }

  return (
    <span
      role="status"
      aria-label="Simulated data"
      className={[
        "inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 py-0.5 text-xs font-medium text-amber-300",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-amber-400" aria-hidden="true" />
      Simulated data
    </span>
  );
}
