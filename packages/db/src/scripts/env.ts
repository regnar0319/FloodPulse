import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

/**
 * Loads environment variables from `apps/web/.env.local` into `process.env`
 * without overriding already-set variables and without printing any values.
 */
export function loadLocalEnv(): void {
  const repoRoot = resolve(__dirname, "../../../..");
  const envPath = resolve(repoRoot, "apps/web/.env.local");

  if (!existsSync(envPath)) {
    return;
  }

  const content = readFileSync(envPath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) {
      continue;
    }

    const eqIndex = line.indexOf("=");
    if (eqIndex <= 0) {
      continue;
    }

    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();

    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

export function getDatabaseUrl(): string {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    throw new Error("DATABASE_URL is not set. Check apps/web/.env.local.");
  }
  return url;
}

export function isSimulationModeEnv(): boolean {
  const raw = process.env.SIMULATION_MODE;
  if (raw === undefined || raw.trim() === "") {
    return false;
  }
  return raw.trim().toLowerCase() === "true";
}
