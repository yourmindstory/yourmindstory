# Relationship Health Check and Bare Minimum campaign (New Year 2027)
Status: LIVE since 1 Jan 2027. 1A/1B 17:20 UK 1 Jan; 2A/2B 11:00 3 Jan; 3 11:00 5 Jan. Audience 2,053: everyone eligible except book owners, unsubscribed and suppressed.

| Path | What |
|---|---|
| `/relationship-health-check/` | Permanent public page. `book/` and `share/` are opened from saved PDFs: keep them for as long as PDFs exist |
| `/assets/health-check/` | Page code, approved copy, fonts. `config.js` holds the tracker address (empty = tracking off) |
| `_health-check/HealthCheck.gs` | Separate Apps Script project: step counts, sign-ups, completion date to MailerLite, dashboard feed |
| `_health-check/build_emails.py`, `emails/` | The five emails |
| `_health-check/build_dashboard.py` | The Google Sheets dashboard |
| `_health-check/tests/` | `backend.test.js`, `page.test.py <out>`, `copy_and_journey.test.py <handover.txt>` |

Public links to use: `/relationship-health-check/?s=tiktok` (or instagram, facebook, youtube).

## MailerLite (scheduled; follow-up audiences are worked out at send time)
Segments: eligible 208476516051322371, 1A 208476575015896352, 1B 208476575563253106, 2A 208476751222802036, 2B 208476751842510237, 3 208476752337438387
Campaigns: 1A 208476687160050720, 1B 208476688505374228, 2A 208476861394585078, 2B 208476862625612837, 3 208476863813649569
Fields: yms_hc_rid, yms_hc_variant, yms_hc_completed

## Launch order
1. New Apps Script project in the Your Mind Story account; paste HealthCheck.gs and appsscript.json. Onye adds ML_API_KEY herself. Set HC_DASHBOARD_ID, HC_SALES_ID, HC_ELIGIBLE, HC_CAMPAIGNS. Leave HC_ENV unset (test mode).
2. Run hcSetup, approve permissions, deploy as a web app, put the address in config.js.
3. Publish the page. Test with Onye's own address: email link, completion, PDF links, sign-up, dashboard.
4. Set HC_ENV=production, run hcPrepare the day of launch. Check A and B counts.
5. On Onye's yes: schedule 1A and 1B for the same minute, 2A and 2B 48 hours later, 3 another 48 hours later.

## Rollback
Cancel the scheduled campaigns, delete the hcHourly trigger. Nothing else depends on this.
