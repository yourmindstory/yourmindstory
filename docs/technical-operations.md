# Your Mind Story — technical operations record

Permanent record of systems, connections, technical SEO and tracking. Update it whenever something changes.
Statuses: Verified (live and checked) · Implemented (pushed, not yet checked live) · Blocked (needs Onye) · Not started.

Last updated: 4 Dec 2026.

## 1. Systems and connections

| System | Account / ID | Status | Notes |
|---|---|---|---|
| Website hosting | GitHub Pages, repo `yourmindstory/yourmindstory`, branch `main`, CNAME `yourmindstory.co.uk` | Verified | Every push rebuilds the site in about 1 minute ("pages build and deployment" — all recent runs succeed). |
| Google Analytics 4 | `G-0MFXQ5ETCD` | Verified in code | Loaded by `/assets/yms-consent.js` → `/assets/yms-quiz-shared.js`. |
| Microsoft Clarity | project `xl81ev553e` | Verified in code | Loaded by the same script. |
| First-party tracking | Google Apps Script backend → V4 sheet, tab "V4 Journey Events" | Verified in code | Cookie-free page visits plus UTMs, referrer and landing page per browser tab. |
| Google Search Console | Property `https://yourmindstory.co.uk/` (URL prefix), owner yourmindstory.co.uk@gmail.com | Verified 4 Dec 19:55 | HTML file method: `/googledacfb64885c184d4.html`. **Never delete this file.** Sitemap submitted 4 Dec, status Success, 22 pages discovered. |
| OpenSEO | project `eb9e0960-e304-4a96-87ee-98af5bc37e9b` | Connected by Onye 4 Dec | Search Console linked (Onye signed in with ChatGPT). Claude's browser is not signed in, so keyword volumes still need Onye to sign that browser in or export them. |
| Blotato (publishing + analytics) | Connected to Claude | Verified 4 Dec | Accounts: Facebook page "Don't Sleep With Avoidant Men" (60409), Instagram @yourmindstory (82468), TikTok **@onye.yourmindstory** (65774), YouTube "Don't sleep with avoidant men (Your Mind Story \| CBT Hypnotherapy)" (54958). Analytics available for Instagram and Facebook; TikTok views only. |
| TikTok | @onye.yourmindstory tracked via Blotato (Onye's choice 4 Dec) | Connected | @dontsleepwithavoidantmen is not connected to Blotato; to track it too, Onye connects it in Blotato → Accounts. |
| Publer | Connected | Blocked | Its API needs the Business plan. Not upgraded (no purchases without approval). |
| Blotato DM automations | Instagram 38488, Facebook 38489 | Verified 4 Dec 20:01 | "QUIZ" comment/DM → button now `/assessment/?utm_source=instagram\|facebook&utm_medium=dm&utm_campaign=quiz_comment`. Same message, same landing page, still active. The labels pass through the /assessment/ redirect (checked in code). |
| Stan Store | stan.store/Yourmindstory | — | Short link `/stan/` is live. Stan's own fixes are in implementation-tracker.md (B1–B3). |

## 2. Social → website tracking (how it works now)

Short links send each platform's visitors to the assessment with a source label:

| Link to use in bios | Lands on | Label |
|---|---|---|
| yourmindstory.co.uk/tiktok | /assessment/ → September Retest landing page | utm_source=tiktok, utm_campaign=bio |
| yourmindstory.co.uk/instagram | same | instagram / bio |
| yourmindstory.co.uk/facebook | same | facebook / post |
| yourmindstory.co.uk/youtube | same | youtube / description |
| yourmindstory.co.uk/email | same | email / newsletter |
| yourmindstory.co.uk/stan | same | stan / store |

Tested in code on 4 Dec: the labels survive every redirect (short link → /assessment/ → /september-retest/quiz-landing-page.html), and any extra `?utm_campaign=...` on the short link overrides the default. The first outside referrer is also kept (`yms_ref`).

For a specific post, add a campaign: `yourmindstory.co.uk/tiktok?utm_campaign=post-name`.

Journey: social → short link → assessment → result → Stan checkout (£117 Return to Yourself) → purchase. The website records everything up to the Stan click. The purchase itself is recorded in Stan, plus the Stan → Brevo/Sheets sync.

### Social tracking gaps found 4 Dec

- **S1.** Recent captions link to `yourmindstory.co.uk/assessment` or `/quiz.html` directly, not the short links. Instagram and TikTok in-app browsers often send no referrer, so these visits show as "direct" in GA4 and the first-party sheet. Fix for new posts: use `/tiktok`, `/instagram`, `/facebook`, or add `?utm_campaign=post-name`.
- **S2.** Done 4 Dec 20:01 (approved by Onye): both QUIZ automations now carry source labels.
- **S3.** Checked: the Instagram QUIZ automation fires normally — 50+ completed runs between 25 Nov and 4 Dec. One failed run on 4 Dec 02:30: Instagram said the comment no longer existed (deleted by the commenter). No fix needed.

## 3. Technical audit — 4 Dec 2026 (whole repo, 105 HTML pages)

What's working:

- No broken internal links on any page.
- 31 pages are indexable. Every one has a title, `lang` and a mobile viewport, and every image has alt text.
- All 17 redirect pages are `noindex` and none are in the sitemap.
- robots.txt allows all crawlers, including AI answer engines, and points to the sitemap.
- Sitemap is valid XML (22 URLs).

Fixed today (see section 4):

- **F1.** Five important pages loaded no analytics at all: About, Hypnotherapy for anxiety, Success Stories, Why This Works and the Bootcamp page. Visits and clicks there were not counted in GA4 or Clarity.
- **F2.** About, Privacy, Success Stories and Why This Works had no canonical tag.
- **F3.** The sitemap listed the homepage as `/index.html`, while the page's canonical is `/`. Google treats these as two URLs.
- **F4.** `hook.html` and `hook/stan/` are the same page with no canonical, so they count as duplicate content.
- **F5.** The failed GitHub workflow runs: `.github/workflows/fix-mobile-quiz-cta.yml` had a YAML syntax error (line 34), so GitHub logged a failed run on every push. It was a one-off patch, already superseded by `fix-mobile-quiz-cta-v2.yml`, and the homepage has since been rebuilt. Deleted. Site deploys were never affected.

Found, not changed (needs a decision):

- **O1. Consent (UK GDPR/PECR).** Since 25 Nov, GA4 and Clarity run for every visitor with no banner. Under UK rules, analytics cookies usually need consent first. The Privacy page also still describes a "Cookie settings" choice and an "Allow all" option that visitors can no longer see. Options: (a) bring back a simple accept/reject banner; (b) keep it as it is and rewrite the privacy section to match. This is not legal advice — the ICO's cookie guidance is the reference.
- **O2.** The Privacy page gives `hello@yourmindstory.co.uk` for data requests. The customer address is `yourmindstory.co.uk@gmail.com`. Confirm the hello@ inbox exists.
- **O3.** `calm-the-spiral.html`, `no-contact-reset.html` and `reset-bundle.html` are indexable but have no meta description and no H1. They are not in the sitemap. Decide: keep and complete them, or add `noindex`.
- **O4.** `start/` and `assessment-v3-landing.html` repeat the assessment landing content and are indexable. Point their canonical to `/quiz-landing-page.html` once the September Retest ends; left alone so the experiment isn't touched.
- **O5.** Search Console verification can be done with an HTML file or meta tag, which is why it's possible from this repo. See section 6.
- **O7. Cookie consent: outstanding compliance item.** Owner decision 4 Dec: leave as is for now. See O1.
- **O6.** Consultation landing page: staged on branch `consultation-release-candidate` (not on main). Tested 4 Dec; 2 defects fixed on that branch (commit 6764c01). Full report: `docs/consultation-rc-test-report-2026-12-04.md` on that branch. Release checklist: remove noindex, add analytics loader, confirm CTA destination.

Lighthouse (from Onye, 4 Dec, homepage): mobile performance 76, accessibility 92, SEO 100. Hero images are already served as AVIF/WebP.

## 4. Changes made — 4 Dec 2026

| # | Change | Files | Test evidence |
|---|---|---|---|
| C1 | Added the site analytics loader to five pages | about.html, anxiety-hypnotherapy/index.html, success-stories.html, why-this-works.html, return-to-yourself-bootcamp/index.html | Headless Chrome at 390px: each page now requests googletagmanager and clarity.ms, with no JS errors. Homepage re-checked for comparison: unchanged. |
| C2 | Self-canonical tags | about, privacy, success-stories, why-this-works | Re-audit: canonical present and correct. |
| C3 | Canonical for the duplicate hook page → hook.html | hook.html, hook/stan/index.html | Re-audit. |
| C4 | Sitemap home URL `/index.html` → `/` | sitemap.xml | XML parses. |
| C5 | Deleted the broken one-off workflow | .github/workflows/fix-mobile-quiz-cta.yml | Next push: no failed workflow run. |

No copy, prices, design or September Retest files were changed. Rollback: `git revert <commit>`.

## 4b. Search Console baseline (3 months to 2 Dec 2026, read 4 Dec)

- 33 clicks, 244 impressions, CTR 13.5%, average position 4.5.
- Queries: brand only ("mind story" 18 impressions, "mindstory" 6, "your mind", "quiz story"). **No non-brand searches yet.** The article pages aren't ranking for problem searches.
- Pages by clicks: home 20 (179 impr.), quiz landing 9 (66), success stories 3 (39), why this works 1 (100 impr., 1% CTR), Return to Yourself sales page 1 (44). Articles: 0–1 clicks, 10–15 impressions each.
- Indexing: 15 indexed. Not indexed: 9 noindex (intended — redirect pages), 1 "alternate with proper canonical" (intended), 1 "crawled – currently not indexed" (Google's choice; recheck in 2 weeks).
- Next: recheck in 2–4 weeks now that the sitemap is submitted and canonicals are fixed. Candidate change (needs Onye's approval because it's search-result wording): Why This Works gets 100 impressions but 1% CTR, so its title and description are the first to test.

## 5. Not started — waits on access

- Real keyword data (search volume, ranking, clicks). This needs Search Console with 2–4 weeks of data, or OpenSEO's keyword tool. Until then, page targets come from the customer research. The strongest repeated phrases in it: "can't stop thinking about him", "replaying conversations", "checking my phone", "physical dread when he goes quiet", "don't recognise myself", "staying no contact". These are already the topics of existing article pages.

## 6. Actions only Onye can do

1. **Search Console (5 min).** Go to search.google.com/search-console, signed in as yourmindstory.co.uk@gmail.com → Add property → **Domain** `yourmindstory.co.uk` → copy the TXT record → add it at your domain registrar's DNS. Or choose **URL prefix** → **HTML tag** and paste the tag into chat; I'll add it to the site and push. Then submit `https://yourmindstory.co.uk/sitemap.xml`.
2. **OpenSEO:** in the project, connect Google Search Console with the same Google account.
3. **GA4 ↔ Search Console:** GA4 → Admin → Product links → Search Console → link.
4. **Social analytics:** none of the four accounts is connected to Claude. Open TikTok/Facebook/Instagram/YouTube in the browser that Claude can use (built-in browser or Chrome with the extension) and stay signed in.
5. **Decide O1–O4.**
6. **Send the Customer Journey v1.0 document** for the consultation page.
