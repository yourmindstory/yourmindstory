# G4: MailerLite infrastructure and migration plan (V5-2026-12)
Status: **draft, not implemented**. Nothing has been created, imported, activated or sent in MailerLite or Brevo. No costs incurred.
Copy source: Email Master v11 (locked). No new email copy is written here.

## 1. Sources and baseline
| Source | Role | Status (7 Dec) |
|---|---|---|
| Approved cleaned contact DB, 2 Dec 2026 (2,092 contacts) | Baseline population | **File not yet located.** The Drive copies found are both from 10 Nov: "YMS Master Contact Database — Audited 10 Nov 2026" and "…Reconciled with Brevo 10 Nov 2026". The owner needs to confirm which file holds the 2,092. |
| Brevo | Current ESP; consent lists, suppressions, activity | 3,019 contacts (2,986 on 2 Dec). 34 created and 36 modified since 2 Dec 00:00 UTC. |
| MailerLite | Target ESP | **No access yet.** The MailerLite connector isn't connected, and Chrome was unavailable. |
| Assessments | Segmentation evidence | Versions: Google Form (May–Aug), V1 site quiz (23 Aug–3 Sep), V2 (3–26 Sep), V3 (26 Sep–3 Nov), V4 (from 1 Nov), September Retest (live), V5 (staging). |
| Stan orders | Purchase truth (sync unreliable since 2 Dec) | 27 paid orders, 12 Aug–7 Dec, read from Stan admin. 7 × £117. Earlier purchases are on Payhip. |
| Payhip sales log (Drive) | Pre-Stan purchases | To be read. |

## 2. Reconciliation rules
1. **Key:** normalised email (lower-cased and trimmed; typo domains held for review, not auto-corrected).
2. **Unsubscribes and suppressions win, permanently.** Anyone ever unsubscribed, hard-bounced, spam-complained or blocklisted in Brevo, MailerLite or the master DB goes to MailerLite as unsubscribed or suppressed, never as active.
3. **Consent:** the latest explicit choice wins. Consent wording per version stays as recorded in the 10 Nov audit. "Consent unknown" and "no marketing consent" contacts are never put in marketing groups.
4. **Purchases are a union** of Stan, Payhip and any Brevo or MailerLite buyer tags. Any purchase older than the Stan sync outage (since 2 Dec 13:00) is taken from Stan admin orders, not the sheet.
5. **Merging:** one row per email. Every source ID, first-seen and last-seen date, assessment versions and purchase list is kept in history fields. Nothing is dropped.
6. **Delta:** contacts created or updated after the baseline in Brevo, MailerLite, the V4/September Retest sheets or Stan are listed separately with their source.

## 3. Historical segmentation (Ashley / Bailey / Hesitant Bailey / Charlie)
- The approved V5 framework assigns the segment from **Q12**, the communication/awareness question, in answer order: Ashley / Bailey / Hesitant Bailey / Charlie.
- Earlier versions did not ask Q12. A historical respondent gets a segment **only** where their latest assessment contains an equivalent awareness answer.
- Confidence levels:
  - **High:** the same question exists, in V4 or later.
  - **Medium:** a documented equivalent question in an earlier version, mapped in a reviewed table.
  - **Unclassified:** no equivalent. **Not guessed.**
- The evidence stored per contact is: assessment version, date, the raw answer id, the mapping rule and the confidence level.
- Historical respondents are flagged `yms_source = historical` and `yms_results_email_sent = yes` where a results email was recorded. They never enter the immediate results-email flow.

## 4. MailerLite structure (proposed)
**Groups:** Ashley · Bailey · Hesitant Bailey · Charlie · RTY Purchasers (Return to Yourself) · Previous Hypnotherapy Purchasers · Bare Minimum Purchasers · Historical Eligible Respondents · General Subscribers · (system) Results-only / No marketing · (system) Suppressed import.

**Fields:**

| Field | Purpose |
|---|---|
| `yms_segment` | segment |
| `yms_segment_confidence` | confidence level |
| `yms_segment_source` | version and date of the assessment used |
| `yms_funnel_version` | funnel the contact came from |
| `yms_submission_id` | V5 submission |
| `yms_result_url` | result link (token only; no answers) |
| `yms_product_recommended` | recommended product |
| `yms_consent_marketing` | consent state |
| `yms_consent_version` | consent wording version |
| `yms_consent_date` | when consent was given |
| `yms_results_email_sent` | whether a results email was sent |
| `yms_results_email_at` | when it was sent |
| `yms_purchaser_rty` | Return to Yourself purchaser |
| `yms_purchaser_hypno` | previous hypnotherapy purchaser |
| `yms_purchaser_bm` | Bare Minimum purchaser |
| `yms_last_purchase_at` | last purchase date |
| `yms_source` | historical / v5 / stan / brevo / mailerlite |
| `yms_brevo_id` | Brevo record id |

**Entry rules:**
- **Email 0 (V11):** V5 submission, marketing consent yes, ≥1 qualifying stage, segment group, not a purchaser, `yms_results_email_sent` empty.
- **RTY purchasers:** removed from all acquisition automations on verified purchase.
- **Previous hypnotherapy purchasers:** excluded from cold acquisition. They get only relevant support or existing-owner messaging (copy still to be approved).
- **Bare Minimum purchasers:** can stay in nurture, but no repeat £4.99 pitch.
- **Historical eligible respondents:** consented and not suppressed. No immediate results email. Held until the nurture workstream (the 56 emails) is approved.

## 5. Message types and delivery mechanism
| Type | Examples | Mechanism | Consent |
|---|---|---|---|
| Essential results | Results-only email (requested result) | Transactional sender, **not** a marketing automation. Options: MailerLite transactional (MailerSend), or the existing Apps Script/Gmail route. Verify before choosing. | Not marketing; always sent |
| Customer delivery | Stan purchase confirmation (live), weekly check-ins | Stan (live). Check-ins: service email, separate from marketing. | Service |
| Marketing | Email 0 (V11), nurture, sales | MailerLite automations | Opt-in only; unsubscribe link |

## 6. V5 → MailerLite integration (to build after access)
- **Trigger:** the V5 Apps Script `submit` writes the row, then enqueues a `mailerlite_upsert` job. It does not call MailerLite inside the submit, so the user never waits on it.
- **Job runner:** a time-driven trigger every 5 min upserts the subscriber and sets fields and group. Retries on 429/5xx with backoff, maximum 5 attempts. Every attempt is logged to `V5 Funnel Email Delivery Log`.
- **Duplicate prevention:** idempotency key `submission_id`. The results email goes out once per submission. A historical flag or an existing `yms_results_email_sent` blocks re-sending.
- **Unsubscribes:** a MailerLite webhook (subscriber.unsubscribed) feeds the V5 backend's suppression list. The V5 backend never re-subscribes an unsubscribed email.
- **Purchase suppression:** verified Stan purchase → set the purchaser field and group, remove from acquisition groups. The source is Stan (sync to be repaired at the purchase-tracking gate).
- **Secrets:** the MailerLite API key is kept in Script Properties only.

## 7. Cutover (Brevo → MailerLite)
1. **Freeze point T0:** export Brevo (contacts, lists, suppressions, activity) and MailerLite, and build the reconciled file.
2. **Import to MailerLite in the correct order:** suppressed first (as unsubscribed), then fields, then groups. No automations active.
3. **Parallel run:** V4/September Retest keeps writing to Brevo. New contacts since T0 are reconciled daily until the switch.
4. **Switch:** the owner approves. The V5/V4 sync points to MailerLite and the final delta is reconciled.
5. **Brevo kept** read-only for at least 30 days. Not cancelled without approval.

Customer support and Stan delivery are unaffected throughout.

## 8. Open items needing the owner
- Confirm which file is the 2,092-contact database of 2 Dec.
- Connect the MailerLite connector, or open Chrome on the MailerLite account.
- Approve the MailerLite plan and costs before import if over the current plan.
- Choose the transactional sender for results-only emails.
- Copy for existing-owner and historical respondents: not in V11. Not to be invented.
