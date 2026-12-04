# Your Mind Story — implementation tracker

Single source of truth for implementation work. A task is only **Verified** when it is live and checked.
Statuses: Not started · In progress · Implemented · Tested · Verified · Blocked.

Rollback for any website item: `git revert <commit>` and push (GitHub Pages rebuilds in ~1–2 min).

## Workstream 1 — Website, sales page, assessment journey (started 4 Dec 2026)

| # | Task | Status | Evidence | Commit |
|---|---|---|---|---|
| 1.1 | Live quiz (September Retest, 100% of traffic): the "£117" Self-Guided button opened a Stan page priced **£149** (`complete-selfguided-journey`). Now opens the £117 page (`return-to-yourself-eli637kx`), the same page the sales page, /assessment/choice and the November version use. Script version `?v=20261204-price117`. | Verified | Live JS checked 4 Dec 08:20 UK: SELF_GUIDED url = eli637kx. Stan eli637kx = £117. | 076f947 |
| 1.2 | Sales page /return-to-yourself-journey/: Self-Guided £117 is the one card; Bootcamp £497 kept as a secondary link (same Stan URL, same tracking attributes). Removed expired "Starts Sunday 29 November" (rolling enrolment). "All three options" line corrected. "See the two options" buttons → "Start Return to Yourself". Stage 4 named "Return to You". | Verified | Mobile render checked (390px); live page checked 4 Dec 08:21 UK, no "29 November" left. | 4ca69cb |
| 1.3 | Homepage: shop section leads with Return to Yourself £117 + the assessment ("Find out where to begin"); the four £37 stages moved to one line of links. Hero and closing buttons: "Start Return to Yourself" / "Find out where to begin". Stage 4 named "Return to You". | Verified | Mobile render checked; live page checked 4 Dec 08:21 UK. Sitewide click tracking unchanged. | 4ca69cb |

Note for the September Retest comparison: homepage/sales-page changes went live 4 Dec ~08:20 UK. Quiz questions, scoring, routing and copy are unchanged; only the £117 checkout link changed.

## Blocked — needs Onye

| # | Item | Why blocked | What unblocks it |
|---|---|---|---|
| B1 | Stan: **Quiet the Alarm → Break the Pull** pair is **£89** on Stan; the quiz shows **£74** (other five pairs are £74). | Needs Stan login (Claude in Chrome not connected 4 Dec). | Chrome open with the extension signed in, or change the price to £74 in Stan. |
| B2 | Stan: `complete-selfguided-journey` (£149, titled "Return to You Series") is no longer linked from the site. Hide/unpublish it so nobody lands on it from old links or emails. | Needs Stan login. | As above. |
| B3 | Stan: £117 page (`eli637kx`) is titled "Return to You Series" and says "Progress Reviews". Agreed naming is "Return to Yourself" and "weekly check-ins". | Needs Stan login. | As above. |

## Decisions needed (not blocking other work)

| # | Decision | Context |
|---|---|---|
| D1 | Pricing: the ChatGPT note mentions a 2 Dec offer with £47 stages and an £87 complete offer. Everything live (Stan, site, quiz, emails) is £37 / £74 / £117 / £497, matching the 30 Nov decision. Nothing was changed to £47/£87. | Confirm £117 stands, or say which prices replace it. |
| D2 | Bootcamp: kept on the sales page as a secondary option, not removed. | Keep it there, or make the sales page £117 only. |

## Next

- Stan fixes B1–B3 (when Chrome is available).
- Results emails: September backend sentence change still awaiting a new deployment (needs Onye's Chrome) — see funnel-versions.md item 9.
- Then: Stan → Skool/MailerLite/Brevo onboarding and delivery check, one workstream at a time.
