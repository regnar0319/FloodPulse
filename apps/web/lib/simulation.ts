/**
 * Reads `SIMULATION_MODE` from server environment variables.
 * Defaults to `true` unless explicitly set to `"false"`.
 */
export function isSimulationMode(): boolean {
  const raw = process.env.SIMULATION_MODE;
  if (raw === undefined || raw.trim() === "") {
    return true;
  }
  return raw.trim().toLowerCase() !== "false";
}

/**
 * Strict check used to guard unauthenticated write routes during Phase 0.
 * Returns `true` only when `SIMULATION_MODE` is explicitly `"true"`.
 */
export function isSimulationWriteAllowed(): boolean {
  return process.env.SIMULATION_MODE?.trim().toLowerCase() === "true";
}
