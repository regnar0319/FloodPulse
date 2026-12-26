# context.md: FloodShield

Read this first. Full feature details are in `product.md`.

## What it is
A web dashboard for a Mumbai flood control room, plus a simple public page for citizens. It shows where waterlogging is likely in the next 2 hours, why, and what to do about it.

**Status:** prototype on simulated data. Not for public safety decisions.

## Users
| User | Needs |
|---|---|
| Duty officer | See risk, verify reports, issue alerts, send teams |
| Field team | See assigned task, update its status from a phone |
| Citizen | Report waterlogging, see nearby alerts |

## Core loop
Rainfall + tide + reports → risk score → alert → team dispatched → resolved

## Screens
1. Overview `/`
2. Risk Map `/map`
3. Weather `/weather`
4. Prediction `/prediction`
5. Reports `/reports`
6. Alerts `/alerts`
7. Response & Routes `/response`
8. Public report page `/report` (new, mobile first)

## Proposed stack (change if the team prefers otherwise)
- Next.js (App Router), TypeScript, Tailwind
- Supabase: Postgres, Auth, Storage, Realtime
- Leaflet with OpenStreetMap data and CARTO dark tiles
- Recharts
- Weather from Open-Meteo, with a seeded simulation fallback

## Data model
- `localities`: id, name, ward, lat, lng, elevation_m, drainage_status, past_flood_count
- `readings`: locality_id, time, rain_mm_hr, water_level_m, tide_m, source
- `predictions`: locality_id, time, score, level, factors
- `reports`: id, locality_id, type, severity, description, photo_url, status, created_at
- `alerts`: id, locality_id, level, message, status, created_by, created_at
- `tasks`: id, alert_id, team, status
- `audit_log`: user_id, action, record, time

## Risk score (rule-based, version 1)
One score from 0 to 100 per locality. Starting weights, not validated:

| Factor | Weight |
|---|---|
| Rainfall intensity | 40 |
| Tide level | 15 |
| Drainage condition | 15 |
| Elevation | 10 |
| Flood history | 10 |
| Water level / verified reports | 10 |

Levels: Low 0–39, Moderate 40–69, High 70–100.
Do not show the score as a "probability" until a model has been tested against real flood records.

## Rules for building
- Dark theme. Teal = action, red = high, amber = moderate, green = low.
- Always pair a risk colour with a text label.
- Every value shows its source and last update time.
- Keep a visible "Simulated data" label while data is simulated.
- Alerts are never sent without a person confirming.
- Charts, cards and tables read from the same data source.