# Consultation questionnaire review — 4 December 2026
Status: initial audit; proposals require approval. No live questionnaire changes.
Source: main/september-retest/quiz.html; master messaging v1.9; 24 September 21-respondent marketing audit; Customer Journey v1.1.
Existing eight scored questions: q1 body reaction intensity, q2 time to settle (Quiet the Alarm); q3 frequency of checking/replaying/analysing, q4 difficulty disengaging (Break the Pull); q5 trust in own judgement, q6 trust in decisions (Restore Self-Trust); q7 connection to self, q8 own priorities displaced (Return to You, internal key returnToYourself). Option indices 0–3; stage sums 0–6. Retain provisionally, review exact wording before final approval. Existing scoring is a bespoke reflection tool, not a validated diagnosis.
Existing sequence: intro, q1–8, relationship status, required open response, name/email + marketing preference, readiness, barrier, result. 10 numbered questions plus 2 insight questions and capture. Review inaccurate expectation of completion after 10. 
Proposals: remove redundant intro or integrate brief instructions into q1; keep status; review mandatory open response against actual event drop-off and research value; review capture copy/placement; replace obsolete Bootcamp consent reference with accurate email expectations; map readiness to Ashley/Bailey/Charlie without altering scores; review barrier options. Preserve consent distinction.
Current code routes 0 qualifying stages to no-result/bare_minimum, 1 to single audio, 2 to mixed/audio_first, 3+ complete_self_guided. These labels and recommendations require reconciliation with the approved £117 programme and any continuing single offers. Client computes recommendation even where server recommendation exists; audit backend authority, boundary cases, names, saved data and all routing before implementation. Do not silently change thresholds.
September qualitative feedback: 20/21 at least some accuracy, 12/21 very/mostly accurate, 7/21 positive belief shift. Small sample, not clinical validation or proof of causal conversion barrier. Preserve recognition while improving result/solution communication, not by steering scored answers.
Next: review first screen and questions in sequence; obtain current step abandonment data before changing mandatory fields. Keep staging and September experiment separate.

## Full question audit — 4 Dec, 20:43 onward
Source reviewed: main/september-retest/quiz.html, QUESTIONS, RELATIONSHIP_OPTIONS, READINESS_OPTIONS, BARRIER_OPTIONS, LEAD_CONSENT_OPTIONS, STEP_ORDER and routing functions. No implementation changes.
### Evidence from the current retest
V3 September Retest Events, spreadsheet 1jO33mGOLAwxDuBxsEsJMsxW5ONa78rgjkMmlAqsZoGM, A2:L3883; timestamp 1–4 Dec 2026 through 20:35 UTC. Grouped unique nonempty session IDs, excluding every session ever marked Is Test=Yes (19 IDs across retrieved period). 102 quiz_start sessions; among these Q1 view 102, Q2 97, Q3 96, Q4 92, Q5 93, Q6 90, Q7 90, Q8 90, relationship 91, openresponse 91, lead view 88, lead saved 70, readiness view 70, barrier view 64, completion 61, result view 61. Landing views 142 and quiz landing 116 across eligible sessions. Directional only: step view/progress counts are not strictly monotonic and unmarked tests or cross-session returns may exist. Do not infer causality. Required open response: 90 recorded progress from 91 views; current data does not justify removing it. Largest apparent losses are lead capture and post-capture steps, not the eight scored items.
### Question-level findings and proposed decisions
Q1: retain intensity ladder. Q2: retain duration ladder; ensure no alarm maps to first option with clear guidance. Q3: frequency and concrete recognition cues are appropriate; shorten only if necessary for mobile. Q4: retain disengagement ladder; allow rare/no pull to map to lowest option. Q5: retain judgement ladder. Q6: retain decision confidence ladder. Q7: leading assumption "before this started taking so much from you"; propose neutral "How connected do you feel to yourself compared with before this relationship or situation began?" Check exact answer options still align and do not alter scores silently. Q8: retain displacement of own priorities; list of examples reflects impact not diagnosis. For all scored questions, test actual mobile screen fit and keyboard behavior, and retain 0–3 scores unless justified; no clinical validation claim.
Q9 relationship: existing three options (still in it, ended but still caught, same pattern with someone new); possible coverage gap for uncertain relationship status, still together working on it may fall in first. Keep existing choices unless evidence supports new option; context only.
Q10 open response "What is this costing you right now?": retain for now based on current completion and customer language value. Do not send free text to third-party analytics. Consider optional/skip if privacy or later evidence warrants, with explicit design decision.
Q11 readiness: retain four existing conceptual states or align to three avatars with explicit handling of "need change but unsure ready to do the work" (proposed Bailey + hesitant flag, not silently Charlie); never affects psychological result. Q12 barrier: retain cost, solution doubt, adherence, hope, letting go, ready; consider adding prefer to handle myself based on September feedback (2/21) and optional uncertainty/other. Avoid assuming leaving is needed. Context only.
Lead capture: current "Done. Your Result Is Ready." is followed by readiness and barrier; contradictory completion expectation. Current consent includes obsolete OG Bootcamp wording. Propose show results promptly after capture; ask readiness/barrier before capture with honest progress OR after results as optional personalization, compare trade-off with existing baseline. Keep email result-only separate from marketing opt-in and no preselection; do not condition results on marketing permission. Do not change cookie configuration.
### Decision status
Preserve eight scored questions provisionally and recommend minimal Q7 neutralization, Q2/Q4 lowest-option clarification, consent update, accurate progress and lead capture review. Readiness/barrier placement and final wording require owner approval. Final route/offer mapping requires separate review. No main changes or customer-facing deployment.


## Decision 01 — Remove duplicate introduction (approved by owner, 4 Dec 2026, 20:51)
- Landing CTA leads straight to Q1. Remove separate intro and "Start the Quiz" button. Keep Q1 prompt, four options and 0–3 scores unchanged. Display instruction "Choose the answer that feels most true for you right now." on first screen.
- Master v1.9: consistent with free online consultation and personalised starting recommendation; fulfils the promised action without new claims.
- Bill, 24 Sep transcript (https://docs.google.com/document/d/1AYuvjKdej0KKHq_EaS5D_MqeYHseDs3pF77oHBQ4yNo/edit): "Get them to do a small. Yes." The first CTA is that commitment; going directly to Q1 applies the principle rather than claiming Bill reviewed this screen.
- Exposure Ninja transcripts, video 3 CLOSER: ease improves by removing a redundant action; lure/result consistent with preceding page; credibility, objections and social proof already handled on landing page and need not be repeated within a neutral scored questionnaire. Video 4: single page objective, concise copy and layout-aware writing.
- Editorial acceptance: approved. Do not finalise displayed question count until readiness/barrier placement decided. Keep no-diagnosis scope and no right/wrong answers guidance accessible; final screen fit, focus/back behavior, reduced motion and event deduplication need browser tests. Record quiz_start once on entering Q1; preserve separate landing CTA events, UTMs and session attribution. No change to scoring, live test or consent.
- Implementation pending consolidated staging changes. Next review: scored-question neutrality and answer-choice coverage. 


## Decision 02 — Scored question wording and answer coverage (owner agreed 4 Dec 2026, 20:57)
Retain Q1, Q3, Q5, Q6 and Q8 verbatim, plus all unmodified options. Approved changes:
- Q2, score 0 answer: "I either stay settled or settle again pretty quickly."
- Q4, score 0 answer: "I rarely get pulled in, or I can move on fairly easily."
- Q7 prompt: "How connected do you feel to yourself compared with before this relationship or situation began?"
These replace only the specified text. Keep score indices, stage keys, question order and other answers unchanged. For Q2 and Q4 the approved single sentence replaces the original title and description together; do not duplicate the text.
Audit: master alignment retained; Bill's small-commitment/customer-centred approach supported; Exposure Ninja readability improved; neutrality and answer coverage improved. These are editorial judgments, not clinical validation or demonstrated conversion lift.
Further strengthening should focus on response accuracy, concrete language, easy answer selection and mobile readability, not making questions more emotionally loaded or steering users toward high scores. Any new wording must be separately approved. Test all answer paths, scoring parity, accessibility, mobile screen fit and existing tracking in staging. No live changes.


## Decision 03 — Relationship context and written reflection (owner approved 4 Dec 2026, 21:01)
Retain relationship status prompt and all three existing answer choices. Retain "What is this costing you right now?" and "A sentence or two is enough." Required written response retained for now (90 of 91 starter sessions with openresponse view recorded openresponse progress in the December retest audit; directional evidence). Change button "Continue to My Result" to "Continue" to avoid promising immediate results while further steps remain. Neither answer contributes to scored assessment. Keep free text in authorised first-party records only, not third-party analytics. Master/Bill/Exposure Ninja editorial review accepted; final usability and privacy checks pending. No live changes.


## Decision 04 — Readiness segmentation (owner approved 4 Dec 2026, 21:03)
Retain prompt "Which of these feels most true for you right now?" Replace four answer labels, in order:
1. "I'm still trying to understand him and why he behaves the way he does." -> Ashley
2. "I understand the pattern, but I want to stop feeling the way I do." -> Bailey
3. "I'm ready to work on myself and start breaking my own patterns." -> Charlie
4. "I know something needs to change, but I'm not sure where to start." -> Bailey with hesitant flag.
Readiness is unscored; never changes the four pattern scores or clinical interpretation. Preserve stable segment identifiers rather than depend on text strings; reconcile backend/MailerLite mapping and test all four routes before release. These are proposed communication segments, not validated psychological classifications. Master, Bill and Exposure Ninja editorial audit accepted. Question placement remains to be decided. No live changes.


## Decision 05 — Barrier question (owner approved 4 Dec 2026, 21:08)
Approved prompt: "What do you feel is holding you back from making a change?"
Approved answers, in display order:
1. "I'm still hoping things will change with him."
2. "I'm not sure anything will actually help."
3. "I'm worried about the cost."
4. "I'm worried I won't stick with it."
5. "I feel like I should be able to do this myself."
6. "I'm not sure I'm ready to let go."
7. "Nothing. I'm ready to work on this."
Unscored; use stable objection identifiers for personalisation, not answer text as the routing key. Self-reliance reflects the September customer research. Keep result/offer recommendations grounded in assessment answers; never change them based on willingness to buy. Final mobile fit and backend/CRM mapping remain to be tested. No live changes.


## Decision 06 — Question order (owner approved 4 Dec 2026, 21:15)
Approved sequence: Q1–Q8 scored assessment, Q9 relationship context, Q10 written reflection, Q11 readiness, Q12 barrier, then name/email and consent, followed immediately by personalised results after successful submission. Remove separate introduction as approved in Decision 01. Readiness and barrier remain unscored. Display question progress honestly as 1–12; do not count lead capture as a scored question. Do not promise that the result is ready before all questions are complete. Persist readiness/barrier together with the lead submission using tested backend mapping and idempotent save/retry, rather than depending on the old post-capture insight screen. Preserve result-only versus marketing consent distinction. No cookie changes. Measure completion, lead capture, result views and conversion against the existing retest; moving two questions before lead capture may reduce leads and is not a proven uplift. Master/Bill/Exposure Ninja editorial audit accepted. Implementation and integration tests pending; no live changes.


## Decision 07 — Lead capture and consent (agreed direction, 4 Dec 2026, 21:19)
Headline: "Your personalised results are ready."
Body: "Enter your details to see your results and find out where to start."
Fields: First name; Email address.
Prompt: "What would you like me to send you?"
Option 1: "My results and ongoing support"
Description (when free community is ready): "Send me my results, helpful tools, guidance and an invitation to the free Your Mind Story community. I can unsubscribe at any time."
Fallback until the free community and invitation flow are verified: "Send me my results, helpful tools and guidance from Your Mind Story. I can unsubscribe at any time."
Option 2: "Just my results, please"
Description: "Send me my personalised results only."
CTA: "Show me my results".
Neither choice preselected; result delivery is independent of marketing permission. Results immediately follow successful submission. Link the privacy policy; do not make unverified absolute privacy promises. Distinguish the free community from paid programme community/support. Remove obsolete Bootcamp language. MailerLite consent recording, result delivery, free-community readiness and integration tests remain release gates. No live changes.


## Fix 08 — Recommendation logic audit (4 Dec 2026, 21:22; proposal, not approved)
Current main September Retest source: quiz.html and assets/yms-product-routing-v2.js (version 20261204-flagship). The renderer was already changed on 4 Dec to recommend Return to Yourself (£117) for 1+ qualifying stages; 0 leads to The Bare Minimum; single £37 alternative remains, pair bundles no longer primary. The older quiz/backend recommendation classifications (bare_minimum/audio_first/complete_self_guided) do not consistently describe actual displayed offers. 3–4 qualifying stages and total >=15 still trigger an extra two-question readiness gate on the result page, whose branches now all lead to the complete offer. Existing start rule: highest qualifying score, tie resolves to earlier stage in programme order.
Evidence: V3 September Retest response sheet, 70 deduplicated submission IDs with UTC timestamp 1–4 Dec and Is Test not Yes. Computed stage totals >=3 from columns L,N,P,R exactly matched saved Breadth Count distribution: 0=1; 1=4; 2=8; 3=15; 4=42. 57/70 (81.4%) have 3+ qualifying stages. Historical recorded final routes vary (Bare Minimum 10, Complete Self-Guided 34, Two-Stage Pathway 7, Single Audio 4, Return to Yourself 5, blank 10); snapshot spans changing live routing, not a controlled comparison. No causal or clinical inference. 
Proposed: keep 0–3 question scores and >=3/6 stage threshold provisionally. Show all qualifying patterns, distinguish highest from ties, and identify a starting stage without presenting arbitrary scores as validated clinical severity. Retain flagship primary recommendation for 1+ qualifying stages; existing single £37 alternative as secondary only, subject to owner's confirmation of current availability. 0 qualifying: no automatic paid programme recommendation; suggest appropriate lower-commitment support, free community only once ready, with Bare Minimum optional (owner to approve). Remove redundant result-page readiness gate; already-approved Q11/12 provide communication personalisation, not product eligibility. Keep psychological result independent of willingness to buy. Highest-score start with earlier-stage tie break is existing rule; explicitly confirm this is consistent with the actual programme delivery sequence before final sign-off. Separate old-session compatibility from new routes; verify backend/frontend/email/CRM agreement, all 65,536 scored answer vectors and consent/attribution; do not change live retest. 


### Decision 08A — Programme sequence (owner approved 4 Dec 2026, 21:25)
Everyone enrolling in Return to Yourself begins with Quiet the Alarm and progresses in the fixed order: Quiet the Alarm → Break the Pull → Restore Self-Trust → Return to You. This supersedes the legacy highest-scoring-stage starting rule for programme participants. The assessment still identifies their strongest and additional patterns (including ties); it personalises the explanation of the impact and relevance of the stages, not the order of programme delivery. A highest-scoring pattern must not be labelled the recommended programme starting stage unless it is Quiet the Alarm. Reconcile result copy, product routing, results emails, workbook/onboarding, CRM fields, and legacy result-token handling with this distinction. Keep stage scoring unchanged. The standalone audio alternative and no-qualifying-stage route remain subject to separate approval; no changes to main or live experiment.


## Fix 09 — Offer hierarchy audit (4 Dec 2026; pending approval)
Bill 24 Sep transcript: lead with the higher offer, provide a smaller commitment if it is too much, use samples/proof and follow-up emails to encourage progress. His advice does not explicitly prescribe placement on the results page. Proposed application: Return to Yourself £117 primary; relevant standalone £37 audio as a visually subordinate alternative below primary offer; free community invitation via consented nurture, contingent on readiness. Do not treat lower offer as equivalent to the supported programme or imply the standalone audio has the programme's access/guarantee terms. Verify prices/availability and checkout paths before launch.
Exposure Ninja CLOSER: clear primary objective and result, relevant credentials, specific objections, authentic proof, lower friction. Current illustrative recommendation card is incomplete, not a signed-off results page. Master v1.9 Sections 2, 4, 5, 6, 7, 8, 9, 10: use exact approved product description, transformation, method explanation, fixed stage sequence (Decision 08A), inclusions, relevant permissioned proof, objection reassurance, £117 separate from "Start making progress today", and unconditional 21-day guarantee. Proposed full results order: personal recognition -> why understanding alone has not changed response -> CBH explanation -> relevant proof -> programme/sequence/support -> personalised objection and guarantee -> primary CTA -> subordinate audio alternative. Do not repeat full sales-page copy or make the result unnecessarily long. No claims of demonstrated conversion improvement. No live changes.
