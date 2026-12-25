# Your Mind Story Journal

This folder is the source. GitHub Pages does not publish folders starting with `_`.

**Publish a new article**
1. Copy `articles/_TEMPLATE.md` to `articles/<slug>.md` and paste in the approved copy. The slug becomes the permanent URL: `/journal/<slug>/`. Never change it once live.
2. Add photographs to `assets/journal/img/` as `<name>-480.webp`, `-768.webp`, `-1122.webp`, `-1122.jpg` (4:5), and a 1200x630 sharing image.
3. Add the slug at the front of `order` in `journal.json`.
4. Run `python3 _journal/build.py`, check the pages, then merge to `main`.

The landing page, related reading, structured data and sitemap update themselves. A `::related <slug>` line stays hidden
until that article is in `order`, so no broken link can be published.

**Links** to Return to Yourself, the consultation and the hypnotherapy page are set once in `journal.json`.

**Email links:** `https://yourmindstory.co.uk/journal/<slug>/?utm_source=mailerlite&utm_medium=email&utm_campaign=new_year_2027&utm_content=headline`

**Events** (via the existing `YMSTracking.track`, GA4 + Clarity, only when analytics is allowed; all carry `article_id`):
`journal_article_view`, `journal_home_view`, `journal_article_click`, `journal_scroll_depth` (`percent` 25/50/75/90), `journal_related_click`,
`journal_hypnotherapy_click`, `journal_research_click`, `journal_rty_click`, `journal_tiktok_load` / `_play` / `_complete` / `_link_click`,
and the site's existing `assessment_cta_click` for consultation links.

**Consultation match:** links to `/consultation/` keep the original UTMs and add `yms_ref=journal:<slug>|<outside site>`.

**Newsletter:** the sign-up form posts to MailerLite form 207859907357050656, group "Journal | Newsletter subscribers" (double opt-in, no automation attached).
Events: `journal_signup_start`, `journal_signup_submit`, `journal_signup_error`. The email address never goes to analytics.
Set `newsletter_live` to true in `journal.json` and rebuild to show the form on every page. While it is false, only the hidden page `/journal/signup-test/` has it.
