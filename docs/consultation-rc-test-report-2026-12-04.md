# Consultation landing page — release-candidate test report (4 Dec 2026)

Branch: `consultation-release-candidate`. Page: `/quiz-landing-page.html`. Tested at c52834f, then retested after fix commit.
Environment: isolated local server serving this branch only, headless Chromium (Playwright). Nothing merged to main; September Retest, copy and cookie settings untouched.

| # | Test | Result | Evidence |
|---|---|---|---|
| 1 | Responsive layout at 360, 390, 768, 1440 px | Passed | No horizontal overflow at any width (scrollWidth = viewport). Top CTA above the fold at every width (mobile 390: button bottom at 492 px of 844). Hero photo hidden ≤800 px, shown on desktop. Full-page screenshots taken. |
| 2 | Both CTA buttons | Passed | `#ctaTop` and `#ctaBottom` both open `/september-retest/quiz.html`. 52 px tall (meets the 44 px touch target), full width on mobile. |
| 3 | Navigation into the questionnaire | Passed | Clicking either button loads "Take the Quiz \| Your Mind Story" with the questionnaire rendered, and no JS errors. |
| 4a | UTM preservation | Passed | All of `utm_source/medium/campaign/content/term/id` and `yms_ref` are passed through both buttons. The questionnaire stored them (`yms_quiz_utm_*`, `yms_sr_visit=tiktok`). Unrelated parameters (`fbclid`, `email`) are dropped. |
| 4b | Referral source with no UTMs (e.g. arriving from Google or an app) | **Failed → fixed** | Before: arriving from google.com, the questionnaire recorded the source as the landing page itself (live, that would be "direct"). Fix: the page now forwards the outside referrer as `yms_ref`, the same rule `/assessment/` uses. After: `yms_sr_visit=www.google.com`. |
| 5a | Accessibility | Passed | axe-core (WCAG 2.0/2.1 A+AA + best practice): 0 violations on mobile (31 checks passed) and desktop (32). Keyboard Tab order: top CTA → bottom CTA → Privacy. Visible focus outline. `lang="en-GB"`, one H1. |
| 5b | Image loading | **Failed → fixed** | Before: on mobile the hidden 40 kB desktop hero photo still downloaded. Fix: a mobile-only empty source in its `<picture>`. After: mobile loads the portrait only; desktop still loads and shows the hero (AVIF). |
| 5c | Font loading | Passed | Google Fonts CSS checked in a real browser: 200 OK, `font-display: swap`. DM Sans (36 kB) and Fraunces (66 kB) files all load, weights 400–700. Fallbacks set (Arial / Georgia). |
| 6 | Page speed and browser errors | Passed | Mobile, throttled (slow 4G, 4× CPU), fonts excluded: FCP 596 ms, LCP 596 ms, CLS 0, 3 requests, HTML 10 kB. Zero JS errors and zero console errors or warnings at all four widths. Live fonts add about 100 kB, non-blocking because of swap. |

## Before releasing to main (not changed — deliberate staging settings)

1. Remove `noindex,nofollow`. This URL is in the sitemap and indexed, with 9 clicks and 66 impressions in Search Console (Sep–Dec). Releasing with noindex would drop it from Google.
2. Add `/assets/yms-consent.js` if the page should count in GA4/Clarity and the first-party visit log. It currently records nothing, by design.
3. Confirm the CTA destination. The comment says the current one is for routing tests only.
