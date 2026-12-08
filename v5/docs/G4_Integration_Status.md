# G4: V5 → MailerLite integration status (7 Dec 2026)

No customer email has been sent. No new automation is active. Nothing was deleted.

## Done in MailerLite
- Four legacy automations **paused** (emails, subscribers and stats kept): Stage 0 lead magnet, The Bare minimum book, competition for reviews, all lead magnet customer unpaid. Enabled automations: 0.
- Legacy popup "lead magnet 6-Node Diagnostic": inactive, never embedded on yourmindstory.co.uk (0 opens, 0 sign-ups). Renamed `[RETIRED 2026-12-07 …]`; not deleted. Every active subscriber (2,124) is in All Master Subscribers, so nobody is stranded in a legacy group.
- Groups created (no automations attach to segment or purchaser groups):
  - `V5 | Segment | Ashley/Bailey/Hesitant Bailey/Charlie`
  - `V5 | Email 0 trigger | <segment>` (entry-only groups that start Email 0)
  - `Purchasers | Return to Yourself`, `Purchasers | Previous hypnotherapy`, `Purchasers | Bare Minimum`
  - `Historical | Eligible respondents` (empty; historical respondents never get Email 0)
- Fields created: yms_v5_segment, yms_segment_confidence, yms_segment_source, yms_funnel_version, yms_submission_id, yms_result_url, yms_finding, yms_goal, yms_product_recommended, yms_consent_marketing, yms_consent_version, yms_consent_date, yms_results_email_sent, yms_purchaser_rty, yms_purchaser_hypno, yms_purchaser_bm, yms_last_purchase_at, yms_source, yms_import_batch.
- Segment `V5 | Suppress | Any known purchaser` = existing YMS_PURCHASER=YES, any new purchaser flag, or any legacy buyer group (76 people when created).
- Purchaser backfill from Stan admin orders (12 Aug–7 Dec) and legacy buyer groups: 55 existing subscribers tagged (7 RTY, hypnotherapy and Bare Minimum as applicable). 5 Stan buyers are not subscribers and were **not** added.
- Four Email 0 automations built **disabled**: `V5 | Email 0 | Ashley/Bailey/Hesitant Bailey/Charlie (V11)`.
  - Trigger: joins its Email 0 trigger group. The trigger excludes the purchaser and legacy buyer groups. A first condition step ends the run for anyone in the purchaser segment. The automation cannot be repeated.
  - Body: Email Master V11 locked copy, verbatim, as HTML. Placeholders become merge fields:

    | V11 placeholder | Merge field |
    |---|---|
    | first name | `{$name\|default('love')}` |
    | findings | `{$yms_finding}` and `{$yms_goal}` |
    | results button | `{$yms_result_url}` |
    | product buttons and Charlie's text link | the verified £117 Stan URL |

  - One added line (not V11 copy, needs owner OK): the footer "You are receiving this because you took the Your Mind Story assessment and asked me to keep in touch. Unsubscribe".

## Done in code (v5/backend, not yet deployed)
- `Email.gs`:
  - `v5MlSync`, a 1-minute trigger: routes each new V5 response, upserts MailerLite and adds Email 0 trigger groups.
  - `v5StanSync`, a 5-minute trigger: reads Stan seller notifications from Gmail (read-only), records each order once in `V5 Funnel Sales Events` (email stored only as SHA-256), flags the buyer and removes them from Email 0 trigger groups.
  - Retries and a delivery log in `V5 Funnel Email Delivery Log`. Idempotent by submission_id and Gmail message id.
  - Master switch `V5_ML_ENABLED`. Staging allowlist.
  - 20 pure self-tests (`v5EmailSelfTests`) pass.
- `Modules.gs`: generated from the same locked v19 modules as the results page, so the email finding always matches the page.
- Manifest scopes added: `script.external_request`, `gmail.readonly`, `script.scriptapp`. The owner must authorise them once.

## Routing rules (enforced in code and again in MailerLite)
| Situation | Outcome |
|---|---|
| Consent yes, ≥1 qualifying stage, not a purchaser, never sent | Email 0 for the Q12 segment |
| Consent yes, purchaser | Fields and segment updated, **no** Email 0 |
| Consent yes, 0 qualifying stages, not a purchaser | Bare Minimum Email 0 (Email Master v13, locked), automation `V5 \| Email 0 \| Bare Minimum (V13)` built disabled |
| Consent no ("just my result") | **Not added to MailerLite. Held**: the neutral results-only email copy and a transactional sender are not approved |
| Unsubscribed, bounced or junk in MailerLite | Never re-subscribed, never grouped |
| Already received Email 0 | Not sent again |

## Launch blockers (owner)
1. **Brand domain not authenticated.** Nothing can send until it is. Add two DNS records for yourmindstory.co.uk at Namecheap:
   - CNAME `litesrv._domainkey` → `litesrv._domainkey.mlsend.com`
   - TXT `@` `mailerlite-domain-verification=0fd4a02d463fd37ae519b58a1754d91a8cedb977`

   The SPF record is already correct. After that, verify sender hello@yourmindstory.co.uk.
2. **MailerLite API key.** The owner creates it in MailerLite (Integrations → API) and pastes it into the Apps Script Script Properties as `ML_API_KEY`. Claude does not handle keys.
3. **Deploy G4 backend.** Paste the files, authorise the new scopes, run `setupStaging` (adds the `email_sha256` column) and `setupV5MailerLiteTriggers`, then set `V5_ML_ENABLED=true` and `V5_ML_ALLOWLIST` (test inboxes).
4. **Missing approved copy** (not invented):
   - the neutral results-only email (no-consent route)
   - the purchaser onboarding and welcome sequence trigger (welcome v3/v4 copy exists, but no automation or sender yet)
5. **Transactional sender for results-only.** The options are MailerSend/MailerLite transactional, Brevo free transactional, or the current Gmail route. The owner decides.
6. **V5 production cutover.** The V5 quiz and results are still on staging paths, and the September Retest is live. Switching traffic and the results URL base (`V5_RESULTS_BASE`) is a separate approved step.
7. **Testimonials** (Nurkhan, H., Kimberly, Jan): V11 release gate. Attribution and permission must be confirmed.

## Test results, 7 Dec 2026, 19:45 (staging)
- MailerLite connection: ok. Sending domain authenticated. Sender hello@yourmindstory.co.uk, reply-to the Gmail inbox.
- The five Email 0 automations (Ashley, Bailey, Hesitant Bailey, Charlie, Bare Minimum) are enabled. All five were delivered with correct personalisation.
- Consent routing: a decliner gets the results-only service email and is never written to MailerLite.
- Purchaser suppression: a flagged RTY buyer who resubmits gets no Email 0. They get the results-only email and are taken out of the trigger groups.
- Stan reconciliation: 11 orders from the last 30 days were recorded and buyers flagged. A second run recorded 0, so there are no duplicates.
- Test subscribers were taken out of every group, so the master count is not inflated, and tagged yms_source=v5_test.

## Pre-switch fixes, 7 Dec 2026, 20:00 (staging)
- Q13 P.S.: the four programme results emails now carry one approved Q13 response (Results Copy v19 register, without its heading) as the P.S., using MailerLite fields yms_ps1-3. "Ready", blank or unknown keeps the template's approved P.S. Bare Minimum and results-only emails are unchanged. Tested with cost (3 paragraphs), not_leave_him, something_else and ready: all correct. Generated by tools/build_q13_ps.py. In Apps Script, Q13.gs is appended to the end of Email.gs.
- Plain text: all five automations now carry the approved copy instead of MailerLite's boilerplate. MailerLite caps plain text at 1,000 characters, so whole paragraphs are left out (testimonial first); see tools/build_plain_text.py. The HTML is unchanged.
- Field values use typographic apostrophes, because MailerLite escapes straight ones in plain text.
- Welcome email: test delivered.
- Production preflight (read only): the V4 workbook opens. Its 16 existing tabs are untouched; the 7 V5 Funnel tabs are created at the switch.
- New functions: v5ProductionPreflight (read only), setupProduction (gated by V5_GO_LIVE_APPROVED=yes), v5RollbackToStaging.
- Cookie banner: proposed wording is staged in v5-config.js, pending approval.

## Design and fidelity pass, 7 Dec 2026, 21:00 (staging, awaiting owner approval of previews)
- Plain text: the MailerLite API caps plain text at 1,000 characters, but the dashboard editor does not. All five emails now carry the complete approved copy as plain text, set in the dashboard. v5AdminVerifyEmails reports MATCH for all five.
- Design: the Misa (7 Dec 16:23) visual identity is applied to all five Email 0s and to the results-only route; see docs/Email_Design_Standards.md. The copy check against Email Master V18 reports IDENTICAL for all five.
- Link placement (owner, 7 Dec): in the four £117 emails the results link now sits below the purchase button. Bare Minimum is unchanged. UTM utm_content separates purchase and results clicks.
- Delivered at 20:56: all five Email 0s (Q13: cost, not_leave_him, something_else, ready; plus Bare Minimum) and one results-only email. Test subscribers were removed from master and tagged v5_test.

## 8 Dec 2026, 00:35 UK: production deployment complete
- Site: main 4526787 (step 2: permanent URLs, redirects, links, sitemap) on top of a5e4682 (step 1: /consultation/ pages). Rollback: branch backup/pre-v5-launch-20261207 (f8ecdf7).
- Backend: production (V4 workbook, V5 Funnel tabs). Rollback: v5RollbackToStaging.
- Production tests: results page live; Email 0 delivered from MailerLite with the /consultation/results/ link and UTMs; Q13 P.S. (cost) correct; purchaser suppression routed to results-only; duplicate guard works; UTMs recorded with analytics consent and not without it.
- Found in production: MailerLite's content filter rejects the field value "Make it part of your bedtime routine." (Q13 follow_through, P.S. line 2). Every other P.S. line passes. Interim: follow_through falls back to the segment's approved standard P.S. (V11) and is logged as ps_fallback. Owner decision pending: replacement wording for that one sentence.
- Test inboxes removed from master/V5 groups and tagged yms_source=v5_test.
- Testimonial permissions: approved by owner (chat, 7 Dec 2026 21:23). Complete.

## 8 Dec 2026, 00:50 UK: Q13 P.S. amendment live, fallback removed
- Owner-approved email wording: "Make it part of your routine before bed." (Email Master V20, Amendment G).
- Production test (Charlie, Q13 follow_through, analytics cookies rejected): response recorded, results page loaded, MailerLite accepted the full three-line P.S. on the first attempt, email delivered 00:49 with the new sentence, results link and unsubscribe. No analytics events or UTMs stored for that visit; only the strictly necessary submit event.
- Temporary ps_fallback code removed from the live backend and the repo. MailerLite error reasons stay in the delivery log.
- Cookie banner unchanged (owner, 8 Dec); analytics to be rebuilt in a separate BI project.

## 8 Dec 2026, 01:10 UK: suppressed_status investigation and routing fix
- The 00:41 Charlie submission was the owner's own inbox (no +tag), so it was not flagged as a test. MailerLite status: unsubscribed since 2 Dec 15:24 (cleanup). No bounce or spam complaint. It received the results-only email. No real customer affected: 0 real submissions since the switch.
- Routing fix (web app Version 6, sync trigger): an unsubscribed contact who makes a fresh, explicit opt-in after their unsubscribe date is reactivated with MailerLite's resubscribe flag and gets Email 0. Bounced, junk (spam complaint) and unconfirmed are never overridden. The duplicate guard is unchanged.
- Owner inboxes (yourmindstory.co.uk@gmail.com, yourmindstorycouk@gmail.com, kacijv@gmail.com) are now always test. The 00:41 rows were re-marked as test. The owner's inbox was left unsubscribed.
- Tested live: test inbox set to unsubscribed, fresh opt-in via the site (Ashley) -> reactivated (active), Email 0 delivered 01:05; test inbox cleaned up.
- GA4/Clarity: not loaded without consent.

## Ashley nurture (V17, 14 emails) — built and tested 8 Dec 2026, awaiting owner activation

- MailerLite automation 206284038535645025 "V5 | Nurture | Ashley V17 (14 emails)", enabled=false.
- Trigger: joins group 206221565813065017 (same group as Email 0 automation 206221909628553113, which is untouched, so Email 0 is never duplicated). Excludes all purchaser groups. Not repeatable; exits when no longer matching.
- Before every email: exit if in segment "V5 | Suppress | Any known purchaser" OR yms_consent_marketing is not "yes". MailerLite never sends to unsubscribed contacts.
- Cadence (PROPOSED, not final per Master V20): every 2 days, emails on days 2–28 after Email 0.
- Copy: built by tools/build_ashley_nurture.py from Master V20 Section D; every paragraph IDENTICAL. HTML + full plain text stored for all 14.
- UTMs: utm_campaign=v5_nurture_ashley_eNN, utm_content=purchase_early | purchase_middle (Email 12 only) | purchase_button. Destination /return-to-yourself redirects to Stan with UTMs kept (checked).
- Tests 8 Dec 11:13: all 14 delivered to the owner inbox (Inbox, not spam); preview text correct; flags clean (unsubscribe present, contrast good, no unlinked buttons).
- Known: Email 1's separate preheader field was cleared by a dashboard save and can't be reset through the API for HTML emails; the hidden preview line in the HTML still gives the correct inbox preview (confirmed in Gmail).

## Bailey nurture (V21, 14 emails) — built and tested 8 Dec 2026, awaiting owner activation

- MailerLite automation 206286023345309108 "V5 | Nurture | Bailey V21 (14 emails)", same structure as Ashley, trigger group 206221565827745090 (Bailey Email 0 group).
- Copy: tools/build_bailey_nurture.py. Shared emails 1, 5, 6, 9–14 from Ashley Section D; 2, 3, 4, 7, 8 from the owner handover (copy/bailey_v21_handover.txt). Email 2 has no purchase link or button. UTMs v5_nurture_bailey_eNN.
- Schedule confirmed by owner for both: Email N on day 2N after Email 0, 48-hour intervals.
- Tests 8 Dec: stored subject/preheader/plain text equal to repo for all 14; delivery OK (Email 2 in Promotions); real-send unsubscribe, consent, purchaser and duplicate checks passed on test-only automation 206285720188356117 (now off).
- Existing recipients: none real for Ashley or Bailey at 11:30 8 Dec; no backfill needed.
- Activation by Claude was blocked by a permission check; the owner activates after her mobile review.

## Hesitant Bailey nurture (V22, 14 emails) — built and tested 8 Dec 2026, owner to activate

- MailerLite automation 206287873165494027, trigger group 206221565840328006, same structure and safeguards as Ashley/Bailey.
- Copy: tools/build_hesitant_bailey_nurture.py (Ashley shared 1, 5–14 with Email 5 subject amended; 2–4 from copy/hesitant_bailey_v22_handover.txt). UTMs v5_nurture_hesitant_bailey_eNN.
- Tests 8 Dec: stored copy exact; delivery OK; real-send unsubscribe and purchaser checks passed on test copy 206288412528870976 (now off).
- No real existing Hesitant Bailey recipients. Owner activates manually (no further activation attempts by Claude).
- GAP: weekly progress support (promised in HB Email 4, all Email 11/12) is not automated anywhere; only the one-off welcome email exists.
- Note: subscribers created with a group in one API call by the MCP tool did not trigger the automation; removing and re-adding did. Production Email 0 triggers have worked for backend-created subscribers.

## Charlie nurture (V23, 14 emails) — built and tested 8 Dec 2026, owner to activate

- MailerLite automation 206289464109041490; one trigger on two groups: Charlie Email 0 (206221565852910923) and "V5 | Nurture start | Charlie (existing V5 recipients)" (206289404766979976) for the one real existing recipient (add her only after activation).
- Copy: tools/build_charlie_nurture.py (Ashley 1, 5–14; 2–4 from copy/charlie_v23_handover.txt, approved bold). UTMs v5_nurture_charlie_eNN.
- Tests 8 Dec: stored copy exact; Email 2 subject accepted and delivered; "Hi love" fallback; unsubscribe and purchaser checks passed on test copy 206289906248451865 (off).
- Activation by Claude blocked (one attempt on Hesitant Bailey); all four nurture sequences await owner activation. Master V23 has the manual steps.

## Historical nurture candidates (433 from ChatGPT matching) — checked 8 Dec 13:10, NOT ENROLLED

- Live checks: MailerLite status (all 433 active), purchaser groups/fields/segment, V5 results-email groups, Brevo blocklist, last campaign dates (MailerLite last sent June; Brevo last real campaign 29 Nov, so >48h for all).
- Eligible 311: Ashley 82, Bailey 98, Hesitant Bailey 4, Charlie 127. Excluded 122: no verified consent 113 (+4 of these also hit another reason earlier in order), older unverified opt-in 1, unsubscribed/blocked in Brevo 6, purchaser 1, already a V5 results recipient 1 (Hazel, handled via the V5 existing-recipient group).
- Flag: 24 eligible people were on Brevo list 43 "RTY Nov26 - Sunday removals (old, no opens)".
- Historical entry groups created and added to each (disabled) nurture trigger: Ashley 206292126241130212, Bailey 206292126754931826, Hesitant Bailey 206292127354717356, Charlie 206292127992251753. Email 0 trigger groups and automations untouched.
- Before enrolment: eligible people need yms_consent_marketing = "yes" (the per-email check), otherwise they exit at the first check. Not set yet.

### Recalculated 8 Dec 13:25 under owner rules (original assessment consent accepted) — PREPARED, NOT ENROLLED

- Owner instruction: all 433 consented at assessment; use that as evidence. Exclude only hypnotherapy-audio purchasers, unsubscribed/withdrawn/declined, and delivery suppressions (hard bounce, spam complaint). Low engagement is not an exclusion.
- Eligible 425: Ashley 114, Bailey 146, Hesitant Bailey 4, Charlie 161. The 24 low-engagement people are included.
- Excluded 8: 1 purchaser (Ashley), 6 Brevo blocklisted = unsubscribed/complaint/bounce (4 Bailey, 2 Charlie), 1 already on V5 route (Charlie existing-recipient group).
- Consent evidence written to MailerLite for all 425 (13:20–13:25): yms_consent_marketing = yes, yms_consent_version = historical-assessment-consent, yms_consent_date = assessment date. 425/425 updates succeeded; all 425 active.
- Each person maps to one profile only; no one is in a results (Email 0) group, so no results email can be re-sent. Not repeatable; purchaser exit before every email.
- Enrolment = adding each person to their profile's historical group. Do this only after the owner activates that sequence (groups do not trigger while it is off).

### ACTIVATED AND ENROLLED 8 Dec 13:31–13:40 (owner authorised)

- All four nurture automations switched on by Claude on owner instruction: Ashley, Bailey, Hesitant Bailey, Charlie.
- Enrolled via historical groups: 425/425 group adds succeeded. Hazel added to the Charlie existing-recipient group.
- Verified in-progress counts: Ashley 114, Bailey 146, Hesitant Bailey 4, Charlie 162 (161 historical + Hazel) = 426. Matches the eligible list exactly; one sequence per person; no Email 0 groups touched.
- All runs are at "Wait 2 days"; Email 1 is scheduled 10 Dec 2026 between about 13:32 and 13:42 UK time, then every 48 hours. The purchaser and consent check runs before each email.
- Note: MailerLite took about 3–4 minutes to pick up bulk group adds; the activity log was empty until then.

### SEND-TIME BASELINE v1: 8pm UK time (Europe/London), from 8 Dec 2026 (owner approved)

- Change made 14:03–14:05 on 8 Dec. Each sequence was paused for about 1–2 minutes. The first wait is now "until 20:00 Europe/London" and everyone already waiting was rescheduled.
- New check after the first wait: is the subscriber in the historical group? Yes: straight to the purchaser and consent check, then Email 1. No (new respondents, Hazel): wait 47 hours, then until 20:00, then the same check. Result: 48–72 hours after their results, always at 8pm.
- Later emails keep the existing "wait 2 days" from each 8pm send (about 8pm each time; may drift by a few minutes).
- Verified: Ashley 114, Bailey 146, Hesitant Bailey 4, Charlie 162 waiting, all scheduled for 2026-12-08 20:00. Hazel takes the new-respondent route, so her Email 1 is 10 Dec at 8pm.
- Measure against this baseline: clicks (MailerLite, per email), checkout visits (GA4, consented visitors only, utm_campaign v5_nurture_<profile>_eNN), purchases and revenue (Stan, by UTM). Report historical and new respondents separately.
