# FloodShield

Mumbai flood control room dashboard prototype running on simulated data. **Not for public safety decisions.**

## Requirements

- Node.js 20+
- pnpm 10+ (`npm install -g pnpm`)
- A Supabase Postgres database (or any PostgreSQL 15+ database)

## Quick Start

```bash
git clone <repo-url>
cd FloodPulse
git checkout feat/phase0-foundation
pnpm install
```

### Environment Setup

Copy `.env.example` to `apps/web/.env.local` and fill in your values:

```bash
cp .env.example apps/web/.env.local
```

| Variable                        | Required         | Notes                                                                                                                               |
| ------------------------------- | ---------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `SIMULATION_MODE`               | Yes              | Set to `true` for local demo/write routes and `pnpm db:reset`. Set to `false` to hide simulation badges and block writes (`403`).   |
| `DATABASE_URL`                  | Yes              | PostgreSQL connection string. On Supabase, use the **Session pooler** URI (`aws-0-<region>.pooler.supabase.com:5432`) for IPv4.     |
| `NEXT_PUBLIC_SUPABASE_URL`      | Yes (future)     | Supabase project URL placeholder for future auth/storage work.                                                                      |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes (future)     | Supabase anon key placeholder.                                                                                                      |
| `SUPABASE_SERVICE_ROLE_KEY`     | Yes (future)     | Supabase service role key placeholder (never expose to browser).                                                                    |
| `NEXT_PUBLIC_CARTO_API_KEY`     | Optional         | Optional CARTO tile key for the Leaflet dark basemap. `/settings` reports whether it is configured without displaying its value.       |
| `ALERT_WEBHOOK_URL`             | Optional         | Unused in simulation mode; alerts are never sent externally.                                                                        |

Never commit `.env` or `.env.local` files.

### Run the Demo

```bash
pnpm demo
```

`pnpm demo` runs `pnpm db:reset` (applies migrations, truncates seeded tables, restarts sequences, and seeds deterministic data) and then starts `pnpm dev` on `http://localhost:3000`. If `db:reset` fails, startup stops immediately.

## Commands

| Command             | Purpose                                                                      |
| ------------------- | ---------------------------------------------------------------------------- |
| `pnpm demo`         | Reset database to deterministic seed state and start the Next.js dev server. |
| `pnpm dev`          | Start `apps/web` dev server (`http://localhost:3000`).                       |
| `pnpm build`        | Build all workspace packages (`next build`).                                 |
| `pnpm lint`         | Run ESLint across workspace packages.                                        |
| `pnpm typecheck`    | Run strict TypeScript checks (`tsc --noEmit`).                               |
| `pnpm format`       | Format source files with Prettier.                                           |
| `pnpm format:check` | Check Prettier formatting without modifying files.                           |
| `pnpm db:migrate`   | Apply pending SQL migrations in `packages/db/migrations/`.                   |
| `pnpm db:seed`      | Upsert deterministic simulation seed data into Postgres.                     |
| `pnpm db:reset`     | Refuses unless `SIMULATION_MODE=true`; truncates, resets sequences, reseeds. |
| `pnpm test:api`     | Run API smoke tests against a running local server.                          |
| `pnpm test:e2e`     | Run Playwright browser end-to-end tests against a running/built app.         |

## Routes

### UI Pages

| Route         | Purpose                                                               |
| ------------- | --------------------------------------------------------------------- |
| `/`           | Operations overview (KPIs, mini map, observed rainfall, alerts, list) |
| `/map`        | Flood risk map (filters, layer toggles, locality detail panel)        |
| `/weather`    | Weather monitoring (observed/forecast chart, intensity bands)         |
| `/prediction` | Flood prediction (illustrative curve, stored factors, history, timestamps) |
| `/reports`    | Citizen reports (intake form, pending verification queue)             |
| `/alerts`     | Emergency alerts (queue, simulated status management, audit trail)    |
| `/response`   | Response & routes (corridor map, resources, alert precautions)        |
| `/settings`   | Read-only runtime status (simulation mode, demo time, CARTO key flag) |

### API Routes (`apps/web/app/api`)

- `GET /api/overview`
- `GET /api/weather`
- `GET /api/localities?q=`
- `GET /api/map/layers?risk=&layers=`
- `GET /api/predictions/:localityId`
- `GET, POST /api/reports`
- `PATCH /api/reports/:id/verify`
- `GET, POST /api/alerts` (`preview: true` does not persist)
- `PATCH /api/alerts/:id/resolve` (simulation mode only)
- `GET /api/audit`
- `GET /api/routes/:localityId`

Weather and locality readings show their stored timestamps and source. Weather/locality
records older than two hours are marked stale; this is a UI freshness indicator, not an
official monitoring threshold. The current seed data is illustrative and has no external
weather or sensor ingestion provider. Prediction curves remain illustrative; displayed
factor values come from the locality API record. The audit trail records report and alert
creation/status transitions transactionally; the migration does not reconstruct history
for pre-existing seeded records. Actor identity is unavailable until sign-in is implemented,
and the response/routes view currently has no write operations to audit.

## Troubleshooting

- **`ENOTFOUND db.<ref>.supabase.co`:** Supabase direct database hostnames are IPv6-only on newer projects. Replace `DATABASE_URL` in `apps/web/.env.local` with the IPv4 **Session pooler** string from **Supabase Dashboard → Connect → Session pooler**.
- **`db:reset` refuses to run:** Confirm `SIMULATION_MODE=true` in `apps/web/.env.local`.
- **Write routes return `403`:** Expected when `SIMULATION_MODE` is not strictly `"true"`.
- **Missing `.next/types` during `typecheck`:** Run `pnpm --filter @floodshield/web build` once to generate route types.
- **Database left dirty after smoke/E2E tests:** Run `pnpm db:reset` to restore `FS-001..FS-014` and `FS-A00..FS-A08`.
