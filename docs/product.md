# FloodShield: product document

## Problem
Control rooms need one place to see where Mumbai is likely to flood, check citizen reports, warn people and send teams.

## Features by screen
| Screen | Features |
|---|---|
| Overview | KPI counts, mini map, rainfall trend, active alerts, watchlist |
| Risk Map | Risk filters, layer toggles, locality search, locality details |
| Weather | Current conditions, observed and forecast rainfall |
| Prediction | Risk score, factor breakdown, vulnerable localities |
| Reports | Submit, queue, verify or reject |
| Alerts | Queue, composer, preview, simulated broadcast log |
| Response & Routes | Road states, hospitals, shelters, staging teams |
| Settings | Simulation controls, reset to seed data |

## Suggested additions
- Tide level, because high tide slows Mumbai's drainage
- Data source and "last updated" on every value
- Public mobile report page, with Marathi and Hindi
- Login with officer and field team roles
- Task status for dispatched teams
- Alert resolve step and audit log

## Suggested cuts or changes
- Historical "probability" comparison (68%, 81%, 87%): a past event has no meaningful forecast figure without a tested model
- Call the 87% an estimate or index until validated
- Sample photo picker: use real upload after Phase 0
- Rainfall classification panel: could become a tooltip
- Duplicate "Search locality" button on the map screen

## Fix in the mock data
- Hourly bars from 04:00 to 09:00 add up to 250 mm, but the 24 h total says 209 mm

## Later
SMS or WhatsApp alerts, live sensors, a model trained on real flood records