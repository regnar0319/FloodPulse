# FloodShield

Mumbai flood control room dashboard prototype running on simulated data. **Not for public safety decisions.**

## 1. Setup

### Prerequisites

Versions from the repository configuration (`package.json`, `apps/web/package.json`, `packages/db/package.json`):

- Node.js 20+
- `pnpm` (`packageManager: pnpm@10.33.0`)
- PostgreSQL 15+ (Supabase or Neon)

Key workspace versions: Next.js `^15.2.4`, React `^19.0.0`, TypeScript `^5.8.2`, `pg` `^8.13.3`, `zod` `^3.24.2`, `@playwright/test` `^1.66.1`.

### Install & Run

```bash
git clone <repo-url>
cd FloodPulse
git checkout main
pnpm install
cp .env.example apps/web/.env.local
# Edit apps/web/.env.local with your database URL and SIMULATION_MODE=true
pnpm db:migrate
pnpm db:seed
pnpm dev
```

For a single-command reset and start (requires `SIMULATION_MODE=true`):

```bash
pnpm demo
```

`pnpm demo` runs `pnpm db:reset && pnpm dev` and stops immediately if `db:reset` fails.

## 2. Environment Variables

Copy `.env.example` to `apps/web/.env.local`. Never commit real `.env` or `.env.local` files.

### Application & Database Variables

| Variable | Required | Used by / Notes |
| --- | --- | --- |
| `SIMULATION_MODE` | Yes | `apps/web/lib/simulation.ts`, `packages/db/src/scripts/env.ts`, `smoke-api.mjs`, `floodshield.spec.ts`. `"true"` enables simulation labels, write routes, and `db:reset`. `"false"` hides simulation labels and returns `403` on writes. Unset defaults UI labels/metadata to `true`, while writes and `db:reset` fail closed (`403` / refuse). |
| `DATABASE_URL` | Yes | `packages/db/src/pool.ts` (all API routes & SSR shell timestamp) and `packages/db/src/scripts/{migrate,seed,reset,verify-seed,fingerprint}.ts`. On Supabase, use the **Session pooler** URI for IPv4 networks. |
| `NEXT_PUBLIC_SUPABASE_URL` | Optional (placeholder) | Not yet read by current code; reserved for future Supabase auth/storage. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Optional (placeholder) | Not yet read by current code; reserved for future Supabase auth/storage. |
| `SUPABASE_SERVICE_ROLE_KEY` | Optional (placeholder) | Not yet read by current code; reserved for future server-side Supabase access. |
| `NEXT_PUBLIC_CARTO_API_KEY` | Optional | Read by `apps/web/components/mumbai-leaflet-map.tsx` in the CARTO dark tile URL (`?key=...`). |
| `NEXT_PUBLIC_MAPS_API_KEY` | Optional | Checked by `apps/web/app/settings/page.tsx` to display `CARTO key configured: Yes/No`. **Discrepancy:** the map reads `NEXT_PUBLIC_CARTO_API_KEY`, while `/settings` checks `NEXT_PUBLIC_MAPS_API_KEY`. |
| `ALERT_WEBHOOK_URL` | Optional | Unused in simulation mode; alerts are never sent externally. |

### Optional Test Variables

| Variable | Required | Used by / Notes |
| --- | --- | --- |
| `EXPECTED_DB_HOST` | Optional | `packages/db/src/scripts/fingerprint.ts`. If set, exits non-zero before connecting unless `DATABASE_URL`'s hostname matches exactly. |
| `API_BASE_URL` | Optional | `apps/web/scripts/smoke-api.mjs`. Targets an external server instead of launching a controlled local server. |
| `SMOKE_PORT` | Optional | `apps/web/scripts/smoke-api.mjs`. Port for the controlled server launched when `API_BASE_URL` is unset (default `3000`). |
| `SMOKE_ALLOW_EXTERNAL_SERVER` | Optional | `apps/web/scripts/smoke-api.mjs`. Must be `"true"` when `API_BASE_URL` is set, attesting that the external server uses the checked Neon `DATABASE_URL`. |
| `E2E_BASE_URL` | Optional | `playwright.config.ts`. Targets an externally managed server and omits Playwright's `webServer` block. |

## 3. Commands

| Command | Purpose |
| --- | --- |
| `pnpm dev` | Start `apps/web` dev server (`http://localhost:3000`). |
| `pnpm demo` | Run `pnpm db:reset && pnpm dev` (stops if reset fails). |
| `pnpm build` | Build all workspace packages (`next build`). Required before `test:api` and `test:e2e` because both use `next start`. |
| `pnpm lint` | Run ESLint across workspace packages. |
| `pnpm typecheck` | Run strict TypeScript checks (`tsc --noEmit`). |
| `pnpm format` | Format source files with Prettier. |
| `pnpm format:check` | Check Prettier formatting without modifying files. |
| `pnpm db:migrate` | Apply pending SQL migrations in `packages/db/migrations/` (holds a PostgreSQL advisory lock). |
| `pnpm db:seed` | Upsert deterministic simulation seed data into Postgres. |
| `pnpm db:reset` | Refuses unless `SIMULATION_MODE=true`; truncates, restarts sequences, and reseeds in one transaction. |
| `pnpm test:api` | Run API smoke tests (`apps/web/scripts/smoke-api.mjs`). Starts and stops its own controlled `next start` server by default. |
| `pnpm test:e2e` | Run Playwright browser tests (`tests/e2e/floodshield.spec.ts`). Starts and stops its own fresh `next start` server by default (`reuseExistingServer: false`). |

### Database Verification Helpers

- **Snapshot fingerprint (`packages/db/src/scripts/fingerprint.ts`):** Read-only (`REPEATABLE READ READ ONLY`). Requires `DATABASE_URL` in the shell (never falls back to `apps/web/.env.local`). Prints `target_host`, row count, and SHA-256 hash for every table in `public`, plus `overall_hash`.
  ```powershell
  pnpm --filter @floodshield/db exec tsx src/scripts/fingerprint.ts
  ```
- **Seed invariants (`packages/db/src/scripts/verify-seed.ts`):** Read-only (`REPEATABLE READ READ ONLY`). Loads `apps/web/.env.local` if `DATABASE_URL` is unset in the shell. Prints counts, per-table hashes, `overall_hash`, domain invariants (`high_risk_localities`, `top3_watchlist`, `observed_rain_total_mm`, `latest_observed_mm_hr`, `peak_forecast_mm_hr`, report/alert breakdowns), and sequence state.
  ```powershell
  pnpm --filter @floodshield/db exec tsx src/scripts/verify-seed.ts
  ```

## 4. Test Database Safety

- `db:migrate`, `db:seed`, `db:reset`, and `verify-seed.ts` call `loadLocalEnv()`, which loads `apps/web/.env.local` **whenever `DATABASE_URL` is unset in the shell** (existing shell values take precedence and are never overridden).
- `fingerprint.ts` **never** falls back to `apps/web/.env.local` and exits immediately if `DATABASE_URL` is missing.
- `pnpm db:reset`, `pnpm test:api`, and `pnpm test:e2e` **must target a dedicated test database**, never a shared database.
- `smoke-api.mjs` and `floodshield.spec.ts` refuse to run mutations unless **`DATABASE_URL` hostname ends in `neon.tech`** and **`SIMULATION_MODE="true"`**.
- Both `smoke-api.mjs` and Playwright start their own `next start` server by default using the checked shell environment (`reuseExistingServer: false`). **Build first (`pnpm build`) and keep port 3000 free** (or set `SMOKE_PORT` for smoke tests).

### PowerShell Safety Check (prints host only, never the URL)

```powershell
$ExpectedHost = "<your-neon-test-host>"
if (-not $env:DATABASE_URL) { throw "DATABASE_URL is empty." }
$h = ([uri]$env:DATABASE_URL).Host
Write-Host "target_host: $h"
if ($h -ne $ExpectedHost) { throw "Refusing to run: unexpected host $h" }
$env:SIMULATION_MODE = "true"
$env:EXPECTED_DB_HOST = $ExpectedHost

if (Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue) {
  throw "Port 3000 is already in use. Stop the existing server first."
}
```

## 5. Simulation Mode

- `SIMULATION_MODE` gates UI simulation labels/badges, the sidebar exercise card, the footer disclaimer, and report/alert write controls (read per request via `dynamic = "force-dynamic"`).
- Write routes (`POST /api/reports`, `PATCH /api/reports/:id/verify`, `POST /api/alerts`) return **`403 Forbidden`** unless `SIMULATION_MODE` is strictly `"true"`.
- Every API success response includes `meta.simulated` and `meta.generatedAt`.
- Alerts are strictly simulated: `POST /api/alerts` with `preview: true` does not write to the database; confirming (`preview: false`) writes `dispatch_status = 'simulated'`. **No external SMS, WhatsApp, email, or webhook is ever called.**

## 6. API (`apps/web/app/api`)

All API routes are `force-dynamic`, validate inputs with Zod (`apps/web/lib/api-schemas.ts`), and connect solely through `DATABASE_URL` via `@floodshield/db`'s shared `pg.Pool`.

### Response Envelopes

- **Success:** `{ "data": <payload>, "meta": { "simulated": boolean, "generatedAt": string } }`
- **Error:** `{ "error": { "code": string, "message": string }, "meta": { "simulated": boolean, "generatedAt": string } }`

Unexpected database errors are logged server-side and returned as generic `500` `INTERNAL_ERROR`.

### Routes

| Route | Methods | Status Codes | Notes |
| --- | --- | --- | --- |
| `/api/overview` | `GET` | `200`, `500` | Zone counts, `wardCount`, report counts, current rain, calculated 24h sum, trend, active alerts, top 3 watchlist, latest weather. |
| `/api/weather` | `GET` | `200`, `500` | Current reading, calculated 24h observed sum, observed rows, forecast rows. |
| `/api/localities?q=` | `GET` | `200`, `400`, `500` | Case-insensitive global search by locality name, slug, or ward code/name. |
| `/api/map/layers?risk=&layers=` | `GET` | `200`, `400`, `500` | Returns `markers`, `heatmap`, `incidents`, `drainage`, `sensors`, `corridors`. |
| `/api/predictions/:localityId` | `GET` | `200`, `400`, `404`, `500` | Estimate, severity, factors, illustrative history, server-defined `curvePoints`, and `vulnerableLocalities`. |
| `/api/routes/:localityId` | `GET` | `200`, `400`, `404`, `500` | Locality, corridors, locality `resources`, `corridorResources`, and `activeAlert`. |
| `/api/reports` | `GET`, `POST` | `GET`: `200`, `400`, `500` / `POST`: `201`, `400`, `403`, `404`, `500` | `POST` creates a `pending` report with sequence-backed code (`FS-015+`). |
| `/api/reports/:id/verify` | `PATCH` | `200`, `400`, `403`, `404`, `409`, `500` | Atomic transition from `pending` to `verified` or `rejected`; repeated verify returns `409`. |
| `/api/alerts` | `GET`, `POST` | `GET`: `200`, `400`, `500` / `POST`: `200` (preview), `201`, `400`, `403`, `404`, `500` | `POST` with `preview: true` does not persist; real `POST` stores `dispatch_status = 'simulated'` (`FS-A09+`). |

## 7. Seeded Dataset (Illustrative Only)

All values are deterministic and anchored at **`2026-07-18 09:40 IST`**. They are **illustrative** prototype values and not for public safety decisions.

- **Wards & localities:** `6` wards, `32` localities (`8` high, `15` moderate, `9` low).
- **Watchlist (top 3):** `Dadar` (`92`), `Sion` (`88`), `Kurla` (`84`).
- **Weather:** observed `04:00–09:00 IST` ending at **`85 mm/hr`** (calculated 24h sum **`250 mm`**); forecast `10:00–15:00 IST` peaking at **`91 mm/hr`**.
- **Reports:** `14` (`FS-001`–`FS-014`: `5` pending, `7` verified, `2` rejected).
- **Alerts:** `9` (`FS-A00`–`FS-A08`: `3` active high, `2` active moderate, `4` resolved).
- **Infrastructure & routing:** `12` drainage nodes, `12` water-level sensors, `9` illustrative historical comparisons, `3` response corridors, `3` resources.

## 8. Schema Freeze

Existing migrations are frozen and must **never** be edited:

- `packages/db/migrations/0001_initial_schema.sql`
- `packages/db/migrations/0002_sequences.sql`

Any schema change requires a **new numbered migration** agreed with the team first.

## 9. Handoff

- **Member 2 (UI / API wiring):** Can rely on the frozen schema (`0001`, `0002`), deterministic seed (`db:reset`), consistent `{ data, meta }` / `{ error, meta }` envelopes, sequence-backed `FS-XXX` / `FS-AXX` codes, and controlled-server `smoke-api.mjs` / `floodshield.spec.ts` suites.
  - **Overlap note:** `origin/feat/m2-ui-api-wiring` overlaps `apps/web/scripts/smoke-api.mjs` and `tests/e2e/floodshield.spec.ts`, and adds migration `0003`. It **must rebase after `feat/m1-db-api-stability` merges** and rerun `pnpm test:api` and `pnpm test:e2e`.
- **Member 3 (Scenario & ingestion):** Replace the static illustrative curve (`packages/db/src/prediction-curve.ts`) and weather reference window (`packages/db/src/queries.ts`) with scenario engines and live ingestion adapters (see `TODO(m3)` comments).
- **Member 4 (QA / E2E):** Expand Playwright coverage (rejection flow, `409` conflicts, error/empty states, `1024px` viewport — see `TODO(m4)` comment in `tests/e2e/floodshield.spec.ts`).
