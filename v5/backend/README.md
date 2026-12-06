# YMS V5 funnel backend (V5-2026-12)

Standalone Apps Script project "YMS V5 Funnel Backend (V5-2026-12)". G1 scope: tracking only.

- `Code.gs`, `appsscript.json`: exact copies of the project's files (manifest grants the Google Sheets scope only, so no email can be sent).
- Script properties (not in this repo): `V5_SHEET_ID`, `V5_ENV` (`staging` | `production`). `setupStaging()` creates the synthetic staging workbook and sets them.
- Writes only to tabs named `V5 Funnel …`. Staging refuses the production V4 workbook; the V3 history workbook is always refused.
- `runSelfTests()`: synthetic tests, results in the `V5 Funnel Test Log` tab.
- API: `POST {action:'event'|'submit', …}` as `text/plain` JSON. Dedup keys: `event_id`, `submission_id`. Journey first touch is written once and never overwritten.
