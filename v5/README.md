# V5 funnel (V5-2026-12)

- `backend/`: standalone Apps Script backend (see backend/README.md).
- `assets/yms-v5-tracking.js`: V5-only tracking loader. Configure with `window.YMS_V5_CONFIG = {endpoint, env, ga4Id, clarityId, analyticsMode, consentText, stagingKey?}` before loading.
  - Consent: GA4 and Clarity are never loaded before an explicit accept. Optional first-party funnel events are held in memory until a choice is made, sent on accept, and dropped on reject. Withdrawal revokes GA4/Clarity consent, sets `ga-disable-<id>` and expires `_ga*`/`_clck`/`_clsk` cookies.
  - The assessment submission (`YMSV5.submitAssessment`) is strictly necessary and works whatever the consent choice; it carries no attribution without consent.
  - Journey id is per-tab (sessionStorage) and persists across visits only with consent. First touch is written once; later touches (e.g. email links) ride on each event.
  - Queue: events persist in localStorage (with consent) and retry after failure or reload with the same `event_id`; the backend deduplicates.
  - GA4 receives only allowlisted events and params (`funnel_version`, `cta_placement`, `question_number`, `product`). No ids, contact details, answers, scores or free text.
  - Banner wording is a DRAFT placeholder; owner-approved wording is required before any live use.
- `tests/origin-harness.js`: staging test harness (run in the browser on the intended origin; endpoint and key supplied by the tester).
