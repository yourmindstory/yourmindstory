# Your Mind Story email design standards

Status: implemented on staging on 7 Dec 2026 for the five results emails (Email 0), the results-only route and the post-purchase welcome email. These standards apply to every Your Mind Story email: results, nurture, welcome, progress, onboarding and future campaigns. On any platform, apply every element the platform supports. They take effect once the owner approves the previews.

## Authority

- **Copy, structure and conversion framework:** Email Master V18 (V11 for the four results emails, V13 for Bare Minimum, V17 for the presentation rules). Wording is never changed, shortened or reordered here without the owner's approval.
- **Visual identity:** the email sent on 7 Dec 2026 at 16:23, "Misa, before you press play". It is the reference for colours, type and branding only, not for content or layout.
- **Conflicts:** where Email Master V18 has already approved a layout decision, it wins.

## Visual identity

| Element | Specification |
|---|---|
| Background | White `#ffffff` |
| Container | Single column, max width 600px, centred, 16px side padding on mobile |
| Body text | Arial, Helvetica, sans-serif, 16px, line height 1.65, colour `#111827` |
| Paragraph spacing | 18px below each paragraph |
| Header line 1 | `YOUR MIND STORY`: 13px, bold, letter spacing 3px, `#111827` |
| Header line 2 | `Break the cycle. Take your life back.`: Georgia, serif, 15px, `#9b7a45` |
| Header block | 18px padding top and bottom, 1px solid `#e7e8e6` bottom border, 26px margin below |
| Primary button (purchase) | Background `#111827`, white bold text, 15px × 22px padding, no rounded corners, label exactly as approved. Height about 56px, above the 44px minimum touch target |
| Inline link | `#0645AD`, underlined |
| Results link (the four £117 emails) | `#0645AD`, underlined, bold, on its own line |
| Signature | `Onye 💜` / `Cognitive Behavioural Hypnotherapist` / `Your Mind Story`, in the order the copy approves |
| Footer (marketing) | 13px, `#4b5563`, 1px `#e7e8e6` top border. Sender line (`Your Mind Story · You are receiving this because…`), then the locked unsubscribe wording below |
| Footer (transactional and service) | The post-purchase welcome email has no footer, as approved. The results-only email | Same style. States that it is a one-off email, gives no unsubscribe link and joins no list |
| Bold | Only where the approved copy or the V17 rules mark it (for example **Return to Yourself** in the offer block, **The Bare Minimum** on first mention) |
| Preheader | Hidden `display:none` div holding the approved preheader exactly |

Contrast: `#111827` on white and white on `#111827` are about 17:1. `#0645AD` on white is about 8:1. All exceed WCAG AA.

## Unsubscribe wording (LOCKED, owner-approved 7 Dec 2026 21:09)

Every marketing email ends with this sentence, exactly as written:

> If I'm no longer giving you what you need, you don't have to hold on to me either. Unsubscribe. No hard feelings.

- Only the word **Unsubscribe** is linked. It uses MailerLite's working unsubscribe link (`{$unsubscribe}`), styled `#0645AD` and underlined.
- In plain text it reads `Unsubscribe ({$unsubscribe})`.
- Customer service and transactional emails (results-only, purchase confirmation, welcome, access) don't carry it.
- Unsubscribing makes the MailerLite subscriber `unsubscribed`. The V5 backend never re-adds or emails a subscriber whose status isn't `active`, so all further marketing stops.

## Link placement and tracking

- **The four £117 results emails, in order** (owner decisions, 7 Dec 2026; a placement record, separate from the locked body copy):
  1. Charlie only: the approved inline "Return to Yourself" link in the second paragraph (`purchase_inline`).
  2. The early purchase link "Start your first session today with Return to Yourself", blue and underlined, straight after the personalised finding and desired outcome (`purchase_early`).
  3. The "Start your first session today" button straight after the Return to Yourself offer (`purchase_button`).
  4. The "View my results" link, blue, underlined and bold, after the button and before the signature (`results_link`).
- **Bare Minimum:** placement unchanged, as approved in V13. The "Get The Bare Minimum | £4.99" button comes first, then the "View my results" button.
- **Every link carries:** `utm_source` (`mailerlite` or `results_email`), `utm_medium=email`, `utm_campaign=v5_email0_<profile>` and `utm_content` (`purchase_early`, `purchase_inline`, `purchase_button`, `results_link` or `results_button`). MailerLite also counts clicks per link, so purchase and results clicks are reported separately.

## Plain text

- The plain-text version carries the complete approved copy in the same order. No paragraph is left out.
- The MailerLite API caps plain text at 1,000 characters, but the dashboard editor does not. Full plain text is therefore set in the dashboard, then checked with `v5AdminVerifyEmails`.

## Build and check

- **Build:** `v5/tools/build_email_design.py` produces `emails/ml/*.html`, `emails/plain/*.txt` and `backend/Templates.gs` (the results-only route) from the approved copy in `emails/*.html`.
- **Copy check:** a paragraph-by-paragraph comparison against Email Master V18 must report IDENTICAL for every email before upload.
- **Upload:** `v5AdminPushEmailHtml` (HTML, byte for byte from the repository) and the dashboard (plain text).
- **Stored check:** `v5AdminVerifyEmails` compares MailerLite's stored HTML text, plain text, subject and sender with the repository.
- **Delivery check:** `v5E2E_design` sends all five Email 0s and one results-only email to fresh test inboxes.

## Amendment, 8 Dec 2026: Q13 follow_through P.S. (email only)
"Make it part of your bedtime routine." is replaced in emails by the owner-approved "Make it part of your routine before bed." MailerLite's content filter rejects the original as a field value. Applied in tools/build_q13_ps.py (EMAIL_AMENDMENTS) and backend/Q13.gs. The results page is unchanged. Recorded in Email Master V20, Amendment G.
