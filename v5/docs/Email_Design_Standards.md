# Your Mind Story email design standards

Status: implemented on staging on 7 Dec 2026 for the five results emails (Email 0) and the results-only route. These are the standards for every later nurture and onboarding email. They take effect once the owner approves the previews.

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
| Footer (marketing) | 12px, `#4b5563`, 1px `#e7e8e6` top border, consent reason and an underlined Unsubscribe link |
| Footer (results-only) | Same style. States that it is a one-off email, gives no unsubscribe link and joins no list |
| Bold | Only where the approved copy or the V17 rules mark it (for example **Return to Yourself** in the offer block, **The Bare Minimum** on first mention) |
| Preheader | Hidden `display:none` div holding the approved preheader exactly |

Contrast: `#111827` on white and white on `#111827` are about 17:1. `#0645AD` on white is about 8:1. All exceed WCAG AA.

## Link placement and tracking

- **The four £117 results emails:** the purchase button sits straight after the Return to Yourself offer (name, tagline, price, guarantee). The "View my results" link comes after the purchase button, before the signature (owner decision, 7 Dec 2026). Charlie keeps its approved inline "Return to Yourself" link in the second paragraph.
- **Bare Minimum:** placement unchanged, as approved in V13. The "Get The Bare Minimum | £4.99" button comes first, then the "View my results" button.
- **Every link carries:** `utm_source` (`mailerlite` or `results_email`), `utm_medium=email`, `utm_campaign=v5_email0_<profile>` and `utm_content` (`purchase_button`, `purchase_inline`, `results_link` or `results_button`). MailerLite also counts clicks per link, so purchase and results clicks are reported separately.

## Plain text

- The plain-text version carries the complete approved copy in the same order. No paragraph is left out.
- The MailerLite API caps plain text at 1,000 characters, but the dashboard editor does not. Full plain text is therefore set in the dashboard, then checked with `v5AdminVerifyEmails`.

## Build and check

- **Build:** `v5/tools/build_email_design.py` produces `emails/ml/*.html`, `emails/plain/*.txt` and `backend/Templates.gs` (the results-only route) from the approved copy in `emails/*.html`.
- **Copy check:** a paragraph-by-paragraph comparison against Email Master V18 must report IDENTICAL for every email before upload.
- **Upload:** `v5AdminPushEmailHtml` (HTML, byte for byte from the repository) and the dashboard (plain text).
- **Stored check:** `v5AdminVerifyEmails` compares MailerLite's stored HTML text, plain text, subject and sender with the repository.
- **Delivery check:** `v5E2E_design` sends all five Email 0s and one results-only email to fresh test inboxes.
