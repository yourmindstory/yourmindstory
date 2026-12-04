# Consultation landing page: staging acceptance and release gates
Recorded 4 December 2026. Source: Customer Journey v1.1, master messaging v1.9, and docs/consultation-rc-test-report-2026-12-04.md.

## Accepted for staging
- Layout, first CTA visibility at tested widths 360, 390, 768 and 1440 px, both CTA navigation paths, UTM handoff and external referrer handling: passed in Claude's isolated Playwright browser tests.
- Automated axe-core accessibility and keyboard checks passed. This is not a full manual WCAG certification.
- Mobile hero image download issue corrected; desktop image retained. Font loading checked separately in a real browser.
- Throttled local FCP/LCP 596 ms, CLS 0 with external fonts excluded. Not a live field Core Web Vitals result.
- Staging source blob 4fafd7c3b9c2badb3c834acdc9a70005cf3b3103 inspected after fixes.
- Master v1.9 Section 2 explicitly approves "Feel like yourself again, whether they're in your life or not." Keep it unchanged. Section 1 separately approves the gender-specific version.
- Preserve the documented wording and layout. Amani's first quotation is lightly edited from the response; owner confirmed publication permission. Keep original evidence in the private research record; do not publish private response data.

## Release gates (not yet approved for publication)
1. Finalise questionnaire, scoring, result routes and CTA destination. The current retest destination is only a fixture.
2. Remove staging noindex,nofollow before release, retain the self-canonical https://yourmindstory.co.uk/quiz-landing-page.html, check sitemap entry and preserve the assessment redirect's query/referral handoff. Keep temporary and redirect-only URLs out of the sitemap. Google confirmed the permanent address indexed on 4 December, last crawl 17 November.
3. Confirm the researched title and description in Customer Journey v1.1. Preserve the customer-facing Free Online Consultation label.
4. Integrate existing attribution and analytics intentionally and test CTA view/click events plus landing, questionnaire and result handoff. Confirm GA4, Clarity and first-party sheet receipts without duplicate events or sensitive answers, identifiers or arbitrary parameters reaching third parties. Cookie settings remain unchanged per owner instruction; consent compliance is an unresolved issue, not signed off.
5. Before merging, review current main and staging diff, reconcile intervening changes, confirm no live experiment changes until explicitly authorised, and retain rollback.
6. After authorised release, verify actual public HTML, status, canonical, sitemap, redirects, assets, mobile performance, analytics and end-to-end journey using test records. Check indexed URL again after Google recrawls.

Next work: questionnaire and result routing. Do not reopen the accepted landing page copy or layout without evidence of a specific defect. Do not merge yet.
