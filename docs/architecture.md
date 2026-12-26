# FloodShield Architecture

FloodShield is a **pnpm workspace monorepo** built with Next.js 15 (App Router), React 19, Tailwind CSS v4, TypeScript strict mode, and PostgreSQL (Supabase).

> **Important:** All seeded data, risk scores, historical comparisons, and routing corridors in this repository are **illustrative** prototype values. They are not validated forecasts and must not be used for public safety decisions.

## Workspace Layout

```text
apps/web/
  app/                 App Router pages (/, /map, /weather, /prediction, /reports, /alerts, /response, /settings)
  app/api/             Dynamic route handlers returning { data, meta } or { error, meta }
  components/          Shared AppShell, Leaflet map, charts, and view components
  lib/                 Simulation flag helper, API response envelopes, Zod schemas, formatters
  scripts/smoke-api.mjs API smoke test suite
packages/db/
  migrations/          SQL migrations (0001_initial_schema.sql, 0002_sequences.sql)
  src/pool.ts          Lazy singleton pg.Pool with non-throwing idle error listener
  src/prediction-curve.ts Single server-side source of illustrative rainfall-vs-risk curve points
  src/queries.ts       Parameterized SQL queries for all API routes and shell timestamp
  src/types.ts         Shared DTO types consumed by API routes and UI components
  src/seed/data.ts     Deterministic demo dataset anchored at 2026-07-18 09:40 IST
  src/scripts/         Migration, seed, and transactional reset runners
tests/e2e/             Playwright end-to-end browser tests
docs/                  Product context, architecture, simulation docs, and design screenshots
```

## Runtime & Security Model

- **Dynamic rendering:** Root layout and all pages/API routes export `dynamic = "force-dynamic"` so `SIMULATION_MODE` and database values are evaluated per request rather than frozen at build time.
- **Database access:** Server-only via `@floodshield/db` using parameterized `pg` queries and a reused `Pool`. All tables have Row Level Security (RLS) enabled with zero public policies.
- **Validation & error handling:** Every API route validates params, queries, and bodies with Zod. Unexpected errors are logged server-side and returned as a generic `500` `{ error: { code, message }, meta }` envelope without leaking database errors.
- **Write protection:** Until authentication is implemented, all write routes (`POST /api/reports`, `PATCH /api/reports/:id/verify`, `POST /api/alerts`) return `403` unless `SIMULATION_MODE` is strictly `"true"`.
- **Concurrency safety:** Report and alert codes (`FS-015+`, `FS-A09+`) are generated from PostgreSQL sequences (`citizen_report_code_seq`, `alert_code_seq`), and report verification uses an atomic `UPDATE ... WHERE status = 'pending'` returning `409` on conflict.
- **Migrations & resets:** `db:migrate` holds a session-level PostgreSQL advisory lock across schema initialization and migration commits. `db:reset` runs truncation, sequence restarts, and seeding inside one transaction.

## Frontend Architecture

- **Shared shell:** Sidebar navigation, global debounced locality search (`/api/localities`, `/` shortcut, keyboard combobox), API-driven timestamp, and simulation-conditional labels.
- **Maps:** `MumbaiLeafletMap` loads client-side only (`next/dynamic` with `ssr: false`) using Leaflet and CARTO dark tiles with OpenStreetMap and CARTO attribution (no API key required).
- **Charts:** Recharts renders observed rainfall trend (`/`), observed vs. forecast bars (`/weather`), and the illustrative rainfall-vs-risk curve (`/prediction`).
