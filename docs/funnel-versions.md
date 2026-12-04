# Funnel versions (assessment → offer)

| Version label (Experiment Version column) | Deployed (UK) | What changed |
|---|---|---|
| V4-november-september-flow | 8 Nov 2026 | September-style two-question layout, Bootcamp £497 + Self-Guided £117 |
| V4-november-september-flow (same label) | 25 Nov 2026 ~09:20 | Recommendation on the same screen as the result (no reveal click); email-choice buttons; no consent banner |
| V4-r10-bootcamp-copy-20261125 | 25 Nov 2026 21:00 UK | Owner-approved r10 copy: new whole-cycle result, new 2 OF 2 wording, new Bootcamp screen, Self-Guided alternative, details/guarantee below buttons; video removed; Self-Guided £117 → £127 at 00:00 UK 29 Nov |

## Brevo results-email templates (created 26 Nov 2026, inactive, tag yms-results-v5)
self_guided 152 · bootcamp 153 · single_qa 154 · single_bp 155 · single_rs 156 · single_ry 157 ·
pair_qa_bp 158 · pair_qa_rs 159 · pair_qa_ry 160 · pair_bp_rs 161 · pair_bp_ry 162 · pair_rs_ry 163 ·
bm_understand 164 · bm_change 165 · bm_low 166.
Params: FIRSTNAME, CHECKOUT_URL, RESULTS_URL, PRICE (self_guided only). Sender: Onye | Your Mind Story <hello@yourmindstory.co.uk>.

26 Nov 2026 00:30: all 15 replaced with the final Clarity Framework pack (subjects + preheaders, early/late buttons use params CHECKOUT_URL_TOP / CHECKOUT_URL_BOTTOM); new 167 = results only (fallback / no marketing consent).

## V5 results email (Brevo) — backend v15, 26 Nov 2026
- Deployed: Apps Script web app version 15, 26 Nov 2026 01:21 UK ("V5 Brevo results email (test mode)").
- Mode: script property `V5_RESULTS_EMAIL` = `test` (only `+v5test` addresses use Brevo). Everyone else stays on the Gmail flow until switched to `on`. Switched to `on` for everyone: 26 Nov 2026 02:34 UK (owner approved). Live check with a normal (non-test) address: Quiet the Alarm email delivered via Brevo.
- One results email per journey, chosen from the saved row: single/pair/bm_low/self_guided (<15) at submission; Complete ≥15 waits for Q1 (understand/change → bm_*) or Q2 (self_work yes/think_so/not_sure → bootcamp; no or unsure → self_guided); offer click sends only if nothing sent yet; no answer after 10 min → results_only (167). No choice email for V5 rows.
- Duplicate guard: row claim `v5-pending` → `v5-sending` → `brevo`/`v5-failed` under the script lock. Failed sends retried by the 5-minute sweep, max 3 attempts.
- Links: `utm_campaign=v5_result_email`, `utm_content=<template>_early|_late|_results`; Self-Guided goes via /assessment/choice/?o=self_guided (jid/sid).
- New columns: V5 Email Template, V5 Email Sent UTC, V5 Brevo Message ID, V5 Email Attempts, V5 Email Trigger.
- Triggers: v5SweepPending every 5 min, v5SendSummary every 4 h (summary to yourmindstory.co.uk@gmail.com).
- Brevo: templates 152–167 activated; API key "yms v4 sync" given Transactional email permission (26 Nov 02:27).
- Test 26 Nov: 17 journeys through the real quiz (mobile viewport) → correct template on all 16 routes + fallback, one email each, duplicate submit/finalize sent nothing extra, all delivered to Primary inbox.
- V5.1 (web app version 16, 26 Nov 2026 08:46 UK): answers on the results screen no longer send the email on the tap. Her last answer time is recorded first ("V5 Last Answer UTC"); the 5-minute sweep sends once her answers have been unchanged for 3 minutes. A buy-button click still sends straight away. Tested: changed answer understand→change got bm_change (sweep, ~4 min); buy click got bm_understand immediately.

## September Retest (live 100% from 1 Dec 2026 07:50 UK)
Snapshot of commit 393e78d (23 Sep 2026) at /september-retest/, own backend "YMS September Retest Backend"
(writes to tabs "V3 September Retest" + "V3 September Retest Events" in the V4 sheet). November kept at
/assessment/november/start/ (used by November result links). Rollback: revert commits 850bc75 and d634054.

Deliberate deviations from the original September version (owner-approved):
1. Backend: isolated copy of the V2 backend (v16); results email sent through Brevo (same September wording, links to /september-retest/).
2. Bootcamp route (Original Group, £297, closed) replaced by the £117 Complete Self-Guided Journey. The readiness questions' wording is unchanged.
3. Old Brevo sign-up form disabled; consent synced by the backend (Brevo list 38).
4. Tracking added: every quiz step and click logged with session, source and test flag. No visible change.
5. Site navigation links made root-absolute so they work from /september-retest/.
6. 1 Dec 2026: customer feedback invitation and its 4-Minute Emergency Reset offer (inline card and scroll pop-up) switched off
   (FEEDBACK_INVITE_ENABLED = false in september-retest/assets/yms-feedback-invite.js). Feedback code, feedback.html and the backend handler kept.
7. 1 Dec 2026: returning to results. A woman can reopen her own results (same pattern, recommendation and buy buttons)
   without retaking the quiz: from the results email link (any device), from the saved result page address (#r=<token>),
   or on the same phone for 90 days (device copy, no email stored). Results load only by the random result token; a wrong
   token shows the retake message and nothing else. Return visits are tracked separately (event quiz_result_return_view;
   row columns Result Return Visits, Last Result Return At, Last Return Via, Return Visit Buy Click, Return Visit Buy Click At).
   Events tab gains "Visit Source" (results_email / saved_result_link / social source) alongside the original Traffic Source.
   No change to questions, copy, design or prices.
8. 3 Dec 2026 — routing correction (owner decision of 29 Nov). Pushed to GitHub Pages at 21:05:20 UTC (21:05 UK), commit 57aed81.
   For before/after comparisons use 21:07 UTC as the cut-over (allowing for the Pages rebuild).
   Readiness answers "I mainly want to understand him…" and "I mainly want help getting him back or changing his behaviour"
   no longer divert to The Bare Minimum. They keep their score-based Complete Self-Guided Journey (£117, same link), with
   The Bare Minimum still offered underneath as the alternative. Owner-supplied transition wording shown first for these two
   answers. Owner-supplied Complete Journey positioning lines and "Start making progress today." added to every Complete
   Journey screen. Questions, scoring, prices, other routes, email, tracking and return-to-results unchanged.
   File: september-retest/assets/yms-product-routing-v2.js (routeFromReadiness, renderSelfGuided, new readinessTransitionHtml);
   script version bumped to ?v=20261203-route on the 5 result pages. No backend change.
9. 3 Dec 2026 — buying-belief sections (separate from item 8). Pushed to GitHub Pages at 21:55:16 UTC (21:55 UK), commit 96212b9;
   use 21:57 UTC as the cut-over. Owner-supplied "Why hypnotherapy?", "You don't have to do this alone." and Jan's testimonial
   (marketing permission given in her original feedback) added to every Complete Journey screen; "Start making progress today."
   kept once, directly above the existing £117 button. Script version ?v=20261203-beliefs.
   Results email sentence change ("which hypnotherapy sessions I'd recommend for you and where I'd suggest you start") is ready
   in the September backend but NOT yet live: needs a new version of the backend deployment (requires the owner's Chrome).
10. 4 Dec 2026 ~08:18 UK — commit 076f947. Self-Guided £117 button pointed at complete-selfguided-journey, which Stan prices at £149.
    Now points to return-to-yourself-eli637kx (£117). Script version ?v=20261204-price117. Nothing else in the quiz changed.
    Homepage and sales page simplified to one flagship offer at ~08:19 UK (commit 4ca69cb). See docs/implementation-tracker.md.
