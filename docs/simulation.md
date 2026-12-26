# FloodShield Simulation Mode

FloodShield runs on a deterministic simulated monsoon scenario for **Mumbai**. All measurements, risk scores, estimates, historical comparisons, reports, alerts, and response corridors are **illustrative** and must not be used for public safety decisions.

## Reference Snapshot

- **Demo "now":** `2026-07-18 09:40 IST` (`2026-07-18T09:40:00+05:30`).
- **Observed rainfall window:** `04:00–09:00 IST` (`12, 19, 28, 43, 63, 85 mm/hr`). The 24-hour accumulation (`250 mm`) is **calculated dynamically** from observed rows within the 24-hour interval ending at the reference time — it is not stored as a column.
- **Forecast window:** `10:00–15:00 IST` (`91, 82, 66, 48, 34, 22 mm/hr`).
- **Seeded inventory:** `6` wards, `32` localities (`8` high, `15` moderate, `9` low), `9` illustrative historical comparisons, `12` drainage nodes, `12` water-level sensors, `14` reports (`FS-001`–`FS-014`: `5` pending, `7` verified, `2` rejected), `9` alerts (`FS-A00`–`FS-A08`: `3` active high, `2` active moderate, `4` resolved), `3` response corridors, and `3` resources.

## `SIMULATION_MODE` Behavior

| Setting        | UI Labels & Controls                                                                      | API `meta.simulated` | Write Routes (`POST`/`PATCH`) | `pnpm db:reset` |
| -------------- | ----------------------------------------------------------------------------------------- | -------------------- | ----------------------------- | --------------- |
| `"true"`       | Shows simulation badges, sidebar card, footer disclaimer, and report/alert write controls | `true`               | Allowed                       | Allowed         |
| `"false"`      | Hides simulation badges/labels and report/alert write controls                            | `false`              | Returns `403`                 | Refuses to run  |
| Unset / empty  | Defaults to simulation display (`true`)                                                   | `true`               | Returns `403` (strict check)  | Refuses to run  |

## Preview-First Alert Workflow

No external SMS, WhatsApp, email, or webhook service is ever called. In `POST /api/alerts`:

1. Sending `preview: true` validates the payload and returns the formatted preview without writing to the database or consuming a sequence number.
2. Only an explicit confirm request (`preview: false`) inserts an alert row with `dispatch_status = 'simulated'`.

## Resetting Simulation Data

Run `pnpm db:reset` (requires `SIMULATION_MODE=true`) to restore the database to the exact seeded state inside a single transaction and reset `citizen_report_code_seq` to `15` and `alert_code_seq` to `9`.
