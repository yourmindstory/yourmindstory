/* Your Mind Story quiz product routing - research-informed scope + support ladder.
   Product qualification is based on stage totals, not marketing behaviour.
   Each stage is 0-6. A stage qualifies when its total is >= 3.
   0 qualifying -> Bare Minimum
   1 qualifying -> exact single audio
   2 qualifying -> exact two-stage pathway
   3-4 qualifying -> Complete Self-Guided Journey
   3-4 qualifying + total >= 15 -> readiness gate before Bootcamp is offered
*/
(function (global) {
  "use strict";

  var Y = global.YMSQuiz;
  if (!Y || !Y.mountRecommendationV1) return;

  var originalMount = Y.mountRecommendationV1;
  var STAGE_ORDER = [
    "Quiet the Alarm",
    "Break the Pull",
    "Restore Self-Trust",
    "Return to Yourself"
  ];

  var STAGE_SUBTITLES = {
    "Quiet the Alarm": "Calm the panic and anxiety when you think of him",
    "Break the Pull": "Stop the checking, replaying and getting pulled back in",
    "Restore Self-Trust": "Stop second-guessing what you know",
    "Return to Yourself": "Get your mind and your life back"
  };

  var SINGLES = {
    "Quiet the Alarm": {
      url: "https://stan.store/YourMindStory/p/quiet-the-alarm",
      description: "When something shifts with him, your body goes with it. The alarm comes on fast and takes too long to switch off."
    },
    "Break the Pull": {
      url: "https://stan.store/YourMindStory/p/break-the-pull",
      description: "You can know you need to stop checking, replaying or reaching out and still feel yourself getting pulled straight back in."
    },
    "Restore Self-Trust": {
      url: "https://stan.store/YourMindStory/p/restore-self-trust",
      description: "You know what happened. Then you question yourself, change your mind and start wondering if you got it wrong."
    },
    "Return to Yourself": {
      url: "https://stan.store/YourMindStory/p/return-to-yourself-7jc9h8lg",
      description: "Too much of your attention is ending up with him, while your own plans, needs and life get pushed further into the background."
    }
  };

  var PAIRS = {
    "Quiet the Alarm|Break the Pull": {
      name: "Quiet the Alarm → Break the Pull",
      url: "https://stan.store/Yourmindstory/p/quiet-the-alarm--break-the-pull"
    },
    "Quiet the Alarm|Restore Self-Trust": {
      name: "Quiet the Alarm → Restore Self-Trust",
      url: "https://stan.store/Yourmindstory/p/quiet-the-alarm--restore-selftrust"
    },
    "Quiet the Alarm|Return to Yourself": {
      name: "Quiet the Alarm → Return to Yourself",
      url: "https://stan.store/Yourmindstory/p/quiet-the-alarm--return-to-yourself"
    },
    "Break the Pull|Restore Self-Trust": {
      name: "Break the Pull → Restore Self-Trust",
      url: "https://stan.store/Yourmindstory/p/break-the-pull--restore-selftrust"
    },
    "Break the Pull|Return to Yourself": {
      name: "Break the Pull → Return to Yourself",
      url: "https://stan.store/Yourmindstory/p/break-the-pull--return-to-yourself"
    },
    "Restore Self-Trust|Return to Yourself": {
      name: "Restore Self-Trust → Return to Yourself",
      url: "https://stan.store/Yourmindstory/p/restore-selftrust--return-to-yourself"
    }
  };

  var SELF_GUIDED = {
    name: "Complete Self-Guided Journey",
    url: "https://stan.store/Yourmindstory/p/return-to-yourself-eli637kx"
  };
  var BARE_MINIMUM = "https://stan.store/YourMindStory/p/the-bare-minimum";
  var BOOTCAMP = "https://payhip.com/b/ZhPkp";

  function recordJourney(eventType, values) {
    if (Y.recordJourneyEvent) Y.recordJourneyEvent(eventType, values || {});
  }

  function persistFinalRoute(routeShown, recommendation) {
    var data = null;
    try { data = Y.getResultData ? (Y.getResultData() || {}) : {}; } catch (e) { data = {}; }
    data.finalRouteShown = routeShown;
    data.finalRecommendation = recommendation;
    if (Y.setResultData) Y.setResultData(data);
  }

  function logRoute(routeShown, recommendation) {
    persistFinalRoute(routeShown, recommendation);
    recordJourney("final_route_shown", {
      routeShown: routeShown,
      recommendation: recommendation
    });
  }

  var READINESS_GOAL_OPTIONS = [
    "I want help understanding myself, breaking the cycle and getting my mind back.",
    "I mainly want to understand him and what his behaviour means.",
    "I mainly want help getting him back or changing his behaviour.",
    "I’m not sure yet."
  ];
  var READINESS_COMMITMENT_OPTIONS = [
    "Yes.",
    "I think so, but consistency is something I struggle with.",
    "I’m not sure.",
    "No."
  ];

  function canonicalStage(name) {
    name = String(name || "").trim();
    if (name === "Restore Self Trust") return "Restore Self-Trust";
    return name;
  }

  function orderedUnique(source) {
    var seen = {};
    (source || []).forEach(function (item) {
      var stage = canonicalStage(item);
      if (STAGE_ORDER.indexOf(stage) !== -1) seen[stage] = true;
    });
    return STAGE_ORDER.filter(function (stage) { return seen[stage]; });
  }

  function scoreForStage(scores, stage) {
    if (!scores) return null;
    var direct = scores[stage];
    if (direct == null && stage === "Restore Self-Trust") direct = scores["Restore Self Trust"];
    if (direct == null) {
      var internal = {
        "Quiet the Alarm":"quietTheAlarm",
        "Break the Pull":"breakThePull",
        "Restore Self-Trust":"restoreSelfTrust",
        "Return to Yourself":"returnToYourself"
      }[stage];
      if (internal) direct = scores[internal];
    }
    var n = Number(direct);
    return isFinite(n) ? n : null;
  }

  function qualifyingStagesFromData(data) {
    data = data || {};
    if (Array.isArray(data.qualifyingStages)) return orderedUnique(data.qualifyingStages);

    if (data.stageScores && typeof data.stageScores === "object") {
      return STAGE_ORDER.filter(function (stage) {
        var n = scoreForStage(data.stageScores, stage);
        return n != null && n >= 3;
      });
    }

    /* Backwards-compatible fallback for an old result session only.
       New quiz sessions always persist qualifyingStages/stageScores. */
    if (Array.isArray(data.activeStages)) return orderedUnique(data.activeStages);

    var source = [];
    if (Array.isArray(data.leadingPatterns)) source = source.concat(data.leadingPatterns);
    if (Array.isArray(data.secondaryActivePatterns)) source = source.concat(data.secondaryActivePatterns);
    if (!source.length && Array.isArray(data.tiedResults)) source = source.concat(data.tiedResults);
    if (!source.length && data.primaryResult) source.push(data.primaryResult);
    return orderedUnique(source);
  }

  function totalScoreFromData(data) {
    var explicit = Number(data && data.totalFourStageScore);
    if (isFinite(explicit)) return explicit;
    if (!data || !data.stageScores) return null;
    var total = 0, count = 0;
    STAGE_ORDER.forEach(function (stage) {
      var n = scoreForStage(data.stageScores, stage);
      if (n != null) { total += n; count += 1; }
    });
    return count === 4 ? total : null;
  }

  function pairKey(stages) {
    return orderedUnique(stages).join("|");
  }

  function naturalList(items) {
    items = items || [];
    if (items.length <= 1) return items[0] || "";
    if (items.length === 2) return items[0] + " and " + items[1];
    return items.slice(0, -1).join(", ") + " and " + items[items.length - 1];
  }

  function downsellHtml(isSingle) {
    var work = isSingle ? "the hypnotherapy audio" : "the hypnotherapy work";
    return '<div class="yms-downsell" style="margin-top:42px;padding-top:22px;border-top:1px solid rgba(36,61,46,.12);font-size:.94em;opacity:.9;">' +
      '<p style="margin-bottom:8px;"><strong>Not ready to start ' + work + ' yet?</strong></p>' +
      '<p style="margin-top:0;">You can begin with <strong>The Bare Minimum</strong> and get clear on the five things a woman needs to stay healthy in love.</p>' +
      '<p style="margin-bottom:0;"><a data-yms-downsell href="' + BARE_MINIMUM + '">Start with The Bare Minimum - £4.99</a></p>' +
      '</div>';
  }

  function wireDownsell(container, source) {
    var link = container.querySelector("[data-yms-downsell]");
    if (link) link.addEventListener("click", function () {
      if (Y.track) Y.track("quiz_bare_minimum_downsell_click", { source_route: source });
      recordJourney("bare_minimum_downsell_click", { ctaChosen: "The Bare Minimum - £4.99" });
    });
  }

  function renderBare(container) {
    container.innerHTML =
      '<span class="result-tag">YOUR RESULT</span>' +
      '<h1>Based on your answers, I wouldn’t recommend one of the hypnotherapy audios right now.</h1>' +
      '<p>Your answers aren’t registering high enough in any one area for me to think you’d benefit from starting with one of the hypnotherapy audios.</p>' +
      '<p>I’m <strong>not</strong> saying nothing is going on for you.</p>' +
      '<p>I’d start by getting really clear on what your bare minimum actually is in love.</p>' +
      '<div class="divider"></div>' +
      '<p class="result-lede">You can start here with The Bare Minimum.</p>' +
      '<p>The five things a woman needs to stay healthy in love.</p>' +
      '<p>Not the dream relationship.</p>' +
      '<p><strong>This is about your health. The minimum.</strong></p>' +
      '<p>Because once you know that, it becomes much harder to keep negotiating with yourself just to keep somebody else.</p>' +
      '<div class="cta-row"><a class="btn-cta" data-yms-bare href="' + BARE_MINIMUM + '">START WITH THE BARE MINIMUM - £4.99</a></div>';
    logRoute("Bare Minimum", "The Bare Minimum");
    var cta = container.querySelector("[data-yms-bare]");
    if (cta) cta.addEventListener("click", function () {
      if (Y.track) Y.track("quiz_bare_minimum_recommendation_click", {});
      recordJourney("primary_cta_click", { cta: "The Bare Minimum - £4.99" });
    });
  }

  function renderSingle(container, stage) {
    var product = SINGLES[stage];
    if (!product) return false;

    var productCopy = {
      "Quiet the Alarm":
        '<p>Quiet the Alarm is the guided <strong>Cognitive Behavioural Hypnotherapy</strong> audio I created to work on that automatic alarm response.</p>' +
        '<p>So thinking about him doesn’t have to mean losing the next few hours of your day to panic, anxiety or overthinking.</p>',
      "Break the Pull":
        '<p>Break the Pull is the guided <strong>Cognitive Behavioural Hypnotherapy</strong> audio I created to work on that automatic pull underneath the checking, replaying, analysing and reaching out.</p>' +
        '<p>Because at some point, knowing better needs to become <strong>doing differently</strong>.</p>',
      "Restore Self-Trust":
        '<p>Restore Self-Trust is the guided <strong>Cognitive Behavioural Hypnotherapy</strong> audio I created to work on the beliefs and automatic responses underneath all that second-guessing.</p>' +
        '<p>The work here is <strong>you trusting you again</strong>.</p>',
      "Return to Yourself":
        '<p>Return to Yourself is the guided <strong>Cognitive Behavioural Hypnotherapy</strong> audio I created to help bring your attention, energy and sense of self back to you.</p>' +
        '<p>So your plans, your time and your life start becoming about <strong>you</strong> again.</p>'
    }[stage] || "";

    container.innerHTML =
      '<div class="divider"></div>' +
      '<p class="result-lede" style="margin-top:0;">I recommend ' + Y.escapeText(stage) + '.</p>' +
      productCopy +
      '<div class="cta-row"><a class="btn-cta" data-yms-single href="' + product.url + '">START WITH ' + Y.escapeText(stage).toUpperCase() + ' - £37</a></div>' +
      downsellHtml(true);

    logRoute("Single Audio", stage);
    var cta = container.querySelector("[data-yms-single]");
    if (cta) cta.addEventListener("click", function () {
      if (Y.track) Y.track("quiz_audio_recommendation_click", { selected_stage: stage });
      recordJourney("primary_cta_click", { cta: stage + " - £37" });
    });
    wireDownsell(container, "single_" + stage);
    return true;
  }

  function renderPair(container, stages) {
    stages = orderedUnique(stages);
    var pair = PAIRS[pairKey(stages)];
    if (!pair) return false;

    var first = stages[0], second = stages[1];
    container.innerHTML =
      resultSummaryHtml(stages) +
      '<div class="divider"></div>' +
      '<span class="og-label">I’D START HERE</span>' +
      '<p class="result-lede" style="margin-top:0;">' + Y.escapeText(pair.name) + '</p>' +
      '<p>Start with <strong>' + Y.escapeText(first) + '</strong>.</p>' +
      '<p>Work with it for 21 days and complete your check-ins.</p>' +
      '<p>Then move on to <strong>' + Y.escapeText(second) + '</strong>.</p>' +
      '<p><strong>One stage at a time.</strong></p>' +
      '<div class="cta-row"><a class="btn-cta" data-yms-pair href="' + pair.url + '">START MY TWO-STAGE PATHWAY - £74</a></div>' +
      downsellHtml(false);

    logRoute("Two-Stage Pathway", pair.name);
    var cta = container.querySelector("[data-yms-pair]");
    if (cta) cta.addEventListener("click", function () {
      if (Y.track) Y.track("quiz_pair_recommendation_click", { pair: pair.name, first_stage: first, second_stage: second });
      recordJourney("primary_cta_click", { cta: pair.name + " - £74" });
    });
    wireDownsell(container, "pair_" + pairKey(stages));
    return true;
  }

  function allStageListHtml() {
    return STAGE_ORDER.map(function (stage) {
      return '<p class="result-lede"><strong>' + Y.escapeText(stage) + '</strong><br><span class="cta-microcopy">' + Y.escapeText(STAGE_SUBTITLES[stage]) + '</span></p>';
    }).join("");
  }

  function detectedStageListHtml(stages) {
    return stages.map(function (stage) {
      return '<p class="result-lede"><strong>' + Y.escapeText(stage) + '</strong><br><span class="cta-microcopy">' + Y.escapeText(STAGE_SUBTITLES[stage]) + '</span></p>';
    }).join("");
  }

  var PAIR_RESULT_COPY = {
    "Quiet the Alarm|Break the Pull":
      '<span class="result-tag">YOUR RESULT</span>' +
      '<h1>Based on your answers, two parts of this cycle are showing up strongly for you.</h1>' +
      '<p>Something happens with him and your body reacts.</p>' +
      '<p>Your chest tightens, your stomach drops, your mind starts going — and once that alarm is switched on, it can be difficult to properly come back down.</p>' +
      '<p>But it doesn’t stop there.</p>' +
      '<p>Even when you know checking, replaying or reaching out isn’t going to help, you can still feel yourself getting pulled back in.</p>' +
      '<p><strong>And these two parts can feed each other.</strong></p>' +
      '<p>The more activated you feel, the stronger the pull can become. And the more you check, replay and look for an answer, the harder it can be for your system to settle.</p>' +
      '<p>You can understand exactly why he behaves the way he does and still find yourself stuck in that cycle.</p>' +
      '<p><strong>So this isn’t about understanding him better. We need to work on both the alarm and the pull.</strong></p>',

    "Quiet the Alarm|Restore Self-Trust":
      '<span class="result-tag">YOUR RESULT</span>' +
      '<h1>Based on your answers, two parts of this cycle are showing up strongly for you.</h1>' +
      '<p>Something happens with him and your body reacts.</p>' +
      '<p>The alarm comes on quickly, and it can take a long time to properly come back down.</p>' +
      '<p>But at the same time, you’re also questioning yourself.</p>' +
      '<p>You know something doesn’t feel right, then find yourself explaining it away, wondering if you were too much or whether you got it wrong.</p>' +
      '<p><strong>And these two parts can feed each other.</strong></p>' +
      '<p>When your system is already activated, it becomes harder to trust your own judgement. And the more you second-guess yourself, the harder it becomes to feel settled.</p>' +
      '<p><strong>So I wouldn’t work on the reaction without also helping you trust yourself again.</strong></p>',

    "Quiet the Alarm|Return to Yourself":
      '<span class="result-tag">YOUR RESULT</span>' +
      '<h1>Based on your answers, two parts of this cycle are showing up strongly for you.</h1>' +
      '<p>Something happens with him and your body reacts.</p>' +
      '<p>Your system goes into alarm and it can take a long time to properly settle.</p>' +
      '<p>And while that is happening, too much of your attention is ending up with him.</p>' +
      '<p>Thinking. Waiting. Wondering. Replaying.</p>' +
      '<p><strong>And these two parts can feed each other.</strong></p>' +
      '<p>The more activated you feel, the more of your attention can disappear into what he is doing. And the more of your life gets organised around him, the harder it becomes for your system to properly come down.</p>' +
      '<p><strong>So we need to calm the alarm and start bringing your attention back to you.</strong></p>',

    "Break the Pull|Restore Self-Trust":
      '<span class="result-tag">YOUR RESULT</span>' +
      '<h1>Based on your answers, two parts of this cycle are showing up strongly for you.</h1>' +
      '<p>You can know checking, replaying or reaching out isn’t going to help and still feel yourself getting pulled back in.</p>' +
      '<p>And then, even when you know what happened, you start questioning yourself.</p>' +
      '<p>Wondering whether you got it wrong. Whether you were too much. Whether you should change your mind.</p>' +
      '<p><strong>And these two parts can feed each other.</strong></p>' +
      '<p>The more you doubt yourself, the easier it becomes to get pulled back into checking and looking for another answer.</p>' +
      '<p>And every time you go back looking, you can end up questioning yourself all over again.</p>' +
      '<p><strong>So this isn’t about knowing more. We need to work on the pull and rebuild your trust in yourself.</strong></p>',

    "Break the Pull|Return to Yourself":
      '<span class="result-tag">YOUR RESULT</span>' +
      '<h1>Based on your answers, two parts of this cycle are showing up strongly for you.</h1>' +
      '<p>You can know you need to leave it alone and still find yourself checking, replaying, waiting or wanting to reach out.</p>' +
      '<p>And while that pull keeps taking you back towards him, more and more of your attention gets taken away from your own life.</p>' +
      '<p><strong>These two parts can feed each other.</strong></p>' +
      '<p>The more you check and replay, the more space he occupies.</p>' +
      '<p>And the more space he occupies, the easier it becomes to get pulled back in again.</p>' +
      '<p><strong>So we need to interrupt the pull and start giving your own life more of you again.</strong></p>',

    "Restore Self-Trust|Return to Yourself":
      '<span class="result-tag">YOUR RESULT</span>' +
      '<h1>Based on your answers, two parts of this cycle are showing up strongly for you.</h1>' +
      '<p>You know something doesn’t feel right and then find yourself questioning what you know.</p>' +
      '<p>Explaining things away. Changing your mind. Wondering whether you were wrong.</p>' +
      '<p>And while so much energy goes into second-guessing yourself and trying to work him out, your own life gets less and less of you.</p>' +
      '<p><strong>These two parts can feed each other.</strong></p>' +
      '<p>The less you trust yourself, the easier it becomes to organise your attention around him.</p>' +
      '<p>And the further you move away from yourself, the harder it becomes to hear your own judgement clearly.</p>' +
      '<p><strong>So we need to rebuild your trust in yourself and bring your attention back to your own life.</strong></p>'
  };

  function threeStageResultHtml(stages) {
    stages = orderedUnique(stages);
    var hasQuiet = stages.indexOf("Quiet the Alarm") !== -1;
    var hasPull = stages.indexOf("Break the Pull") !== -1;
    var hasTrust = stages.indexOf("Restore Self-Trust") !== -1;
    var hasReturn = stages.indexOf("Return to Yourself") !== -1;
    var html =
      '<span class="result-tag">YOUR RESULT</span>' +
      '<h1>Based on your answers, this isn’t sitting in one isolated part of the cycle.</h1>';

    if (hasQuiet) {
      html += '<p>Something happens with him and your body reacts.</p>' +
        '<p>The alarm comes on quickly and can take a long time to properly settle.</p>';
    }
    if (hasPull) {
      html += '<p>' + (hasQuiet ? 'Then even when' : 'Even when') + ' you know checking, replaying or reaching out isn’t going to help, you can still feel yourself getting pulled back in.</p>';
    }
    if (hasTrust) {
      html += '<p>You start questioning yourself and what you already know.</p>' +
        '<p>You can know something doesn’t feel right and still find yourself explaining it away, wondering whether you were too much or whether you got it wrong.</p>';
    }
    if (hasReturn) {
      html += '<p>And while all of that is happening, too much of your attention is ending up with him instead of your own life.</p>';
    }

    html += '<p><strong>These parts can start feeding each other.</strong></p>';

    var key = pairKey(stages);
    var mechanism = {
      "Quiet the Alarm|Break the Pull|Restore Self-Trust":
        "The more activated you feel, the stronger the pull can become. The more you follow the pull, the more you can start questioning yourself. And the more you doubt yourself, the harder it becomes for your system to properly settle.",
      "Quiet the Alarm|Break the Pull|Return to Yourself":
        "The more activated you feel, the stronger the pull can become. The more you follow the pull, the more attention he takes up. And the more of your life gets organised around what he is doing, the harder it becomes to properly get free of the cycle.",
      "Quiet the Alarm|Restore Self-Trust|Return to Yourself":
        "The more activated you feel, the harder it can be to trust your own judgement. The more you question yourself, the more attention can disappear into him. And the further you move away from yourself, the harder it becomes to properly settle.",
      "Break the Pull|Restore Self-Trust|Return to Yourself":
        "The more you get pulled back in, the more you can start questioning yourself. The more you doubt yourself, the more attention can disappear into him. And the more space he takes up, the harder it becomes to hear yourself clearly."
    }[key] || "The more these parts feed each other, the harder it becomes to properly get free of the cycle.";

    html += '<p>' + mechanism + '</p>' +
      '<p>You can understand exactly why he behaves the way he does and still feel stuck in the same cycle.</p>' +
      '<p><strong>That’s why I wouldn’t treat this as one isolated problem. I’d work on the cycle.</strong></p>';

    return html;
  }

  function fourStageResultHtml() {
    return '<span class="result-tag">YOUR RESULT</span>' +
      '<h1>Based on your answers, this isn’t sitting in one isolated part of the cycle.</h1>' +
      '<p>Something happens with him and your body reacts.</p>' +
      '<p>You get pulled back into checking, replaying, waiting or looking for another answer.</p>' +
      '<p>You start questioning yourself and what you already know.</p>' +
      '<p>And while all of that is happening, too much of your own life gets pushed into the background.</p>' +
      '<p><strong>These parts can keep feeding each other.</strong></p>' +
      '<p>The alarm can make the pull stronger.</p>' +
      '<p>The pull can keep you looking for answers.</p>' +
      '<p>The more you look for answers, the more you can question yourself.</p>' +
      '<p>And the more of your attention disappears into him, the less of you is left for your own life.</p>' +
      '<p>You can understand exactly why he behaves the way he does and still feel anxious, still check, still doubt yourself and still lose too much of your attention to him.</p>' +
      '<p><strong>That’s why I wouldn’t treat this as four separate problems. I’d work on the whole cycle.</strong></p>';
  }

  function resultSummaryHtml(stages) {
    stages = orderedUnique(stages);
    if (stages.length === 2) return PAIR_RESULT_COPY[pairKey(stages)] || "";
    if (stages.length === 3) return threeStageResultHtml(stages);
    if (stages.length >= 4) return fourStageResultHtml();
    return "";
  }

  // 3 Dec 2026 (owner-approved wording): Complete Journey positioning + directive, shown on every Complete Journey screen.
  var COMPLETE_POSITIONING_HTML =
    '<p class="result-lede"><strong>Become the woman who knows her worth, trusts herself and never loses herself trying to keep a man.</strong></p>' +
    '<p>You don’t have to leave him, stop loving him or be over him to begin.</p>' +
    '<p>This isn’t about changing him. It’s about changing what this pattern has done to you.</p>';
  // 3 Dec 2026 (owner-approved wording, second deployment): buying-belief sections on every Complete Journey screen.
  var WHY_HYPNO_HTML =
    '<div data-yms-why-hypnotherapy>' +
    '<p class="result-lede"><strong>Why hypnotherapy?</strong></p>' +
    '<p>You can understand everything about his behaviour and still find yourself checking your phone, replaying conversations and struggling to concentrate.</p>' +
    '<p>Understanding the cycle isn’t the same as breaking it.</p>' +
    '<p>My Cognitive Behavioural Hypnotherapy audio sessions help you calm relationship anxiety, quiet the overthinking and rebuild your self-trust.</p>' +
    '<p>Rather than continuing to study his behaviour, you’re learning to change how you respond, so you’re not relying on willpower alone.</p>' +
    '</div>';
  var NOT_ALONE_HTML =
    '<div data-yms-not-alone>' +
    '<p class="result-lede"><strong>You don’t have to do this alone.</strong></p>' +
    '<p>Work through one stage at a time, with progress reviews and weekly emails from me to help you stay on track, recognise your progress and maintain your boundaries.</p>' +
    '</div>';
  var TESTIMONIAL_HTML =
    '<div data-yms-testimonial style="margin:22px 0;padding:16px 18px;border-left:3px solid rgba(36,61,46,.25);">' +
    '<p style="margin-top:0;"><em>“The most incredible result was getting out of the loop. The hypnotherapy helped me ground my energy back to the amazing person that I am.”</em></p>' +
    '<p style="margin-bottom:0;"><strong>Jan</strong></p>' +
    '</div>';
  var PROGRESS_TODAY_HTML = '<p class="result-lede" data-yms-progress-today><strong>Start making progress today.</strong></p>';

  // 3 Dec 2026: transition shown after the readiness questions to women who still want to understand him (goal 1)
  // or want him back / want him to change (goal 2), before their Complete Journey recommendation.
  function readinessTransitionHtml(goalIndex) {
    if (goalIndex === 1) return '<div data-yms-transition="understand_him">' +
      '<p class="result-lede"><strong>Your next step: back to yourself.</strong></p>' +
      '<p>You can work on your own responses while you’re still figuring him out.</p>' +
      '</div><div class="divider"></div>';
    if (goalIndex === 2) return '<div data-yms-transition="him_back">' +
      '<p class="result-lede"><strong>Your next step: back to yourself.</strong></p>' +
      '<p>You may still want him back or want the relationship to work. But you don’t have to wait for him to change to start feeling like yourself again.</p>' +
      '</div><div class="divider"></div>';
    return '';
  }

  function renderSelfGuided(container, stages, reasonText, transitionHtml) {
    stages = orderedUnique(stages);
    var isThree = stages.length === 3;

    if (reasonText) {
      container.innerHTML =
        (transitionHtml || '') +
        '<span class="result-tag">YOUR RECOMMENDED NEXT STEP</span>' +
        '<p class="result-lede">I recommend the Complete Self-Guided Journey.</p>' +
        COMPLETE_POSITIONING_HTML +
        WHY_HYPNO_HTML +
        (isThree
          ? '<p>You need a clear way of working through this rather than trying to fix whichever part is screaming the loudest that day.</p>'
          : '') +
        '<p>You work through the whole process <strong>in order, one stage at a time</strong>:</p>' +
        '<p><strong>Quiet the Alarm → Break the Pull → Restore Self-Trust → Return to Yourself</strong></p>' +
        (isThree
          ? '<p>Start at the beginning and work through each stage before moving on to the next.</p>' +
            '<p>Your results tell me <strong>where this is hitting you hardest</strong>.</p>' +
            '<p>The Complete Self-Guided Journey gives you the whole process to work through properly from beginning to end.</p>'
          : '<p>Not everything at once.</p><p>You start at the beginning and keep moving through.</p>') +
        NOT_ALONE_HTML + TESTIMONIAL_HTML +
        PROGRESS_TODAY_HTML +
        '<div class="cta-row"><a class="btn-cta" data-yms-self-guided href="' + SELF_GUIDED.url + '">START MY SELF-GUIDED JOURNEY - £117</a></div>' +
        downsellHtml(false);
    } else if (isThree) {
      container.innerHTML =
        resultSummaryHtml(stages) +
        '<div class="divider"></div>' +
        '<p class="result-lede">I recommend the Complete Self-Guided Journey.</p>' +
        COMPLETE_POSITIONING_HTML +
        WHY_HYPNO_HTML +
        '<p>You need a clear way of working through this rather than trying to fix whichever part is screaming the loudest that day.</p>' +
        '<p>You work through the whole process <strong>in order, one stage at a time</strong>:</p>' +
        '<p><strong>Quiet the Alarm → Break the Pull → Restore Self-Trust → Return to Yourself</strong></p>' +
        '<p>Start at the beginning and work through each stage before moving on to the next.</p>' +
        '<p>Your results tell me <strong>where this is hitting you hardest</strong>.</p>' +
        '<p>The Complete Self-Guided Journey gives you the whole process to work through properly from beginning to end.</p>' +
        NOT_ALONE_HTML + TESTIMONIAL_HTML +
        PROGRESS_TODAY_HTML +
        '<div class="cta-row"><a class="btn-cta" data-yms-self-guided href="' + SELF_GUIDED.url + '">START MY SELF-GUIDED JOURNEY - £117</a></div>' +
        downsellHtml(false);
    } else {
      container.innerHTML =
        resultSummaryHtml(stages) +
        '<div class="divider"></div>' +
        '<p class="result-lede">I recommend the Complete Self-Guided Journey.</p>' +
        COMPLETE_POSITIONING_HTML +
        WHY_HYPNO_HTML +
        '<p>You work through the whole process <strong>in order, one stage at a time</strong>:</p>' +
        '<p><strong>Quiet the Alarm → Break the Pull → Restore Self-Trust → Return to Yourself</strong></p>' +
        '<p>Not everything at once.</p>' +
        '<p>You start at the beginning and keep moving through.</p>' +
        NOT_ALONE_HTML + TESTIMONIAL_HTML +
        PROGRESS_TODAY_HTML +
        '<div class="cta-row"><a class="btn-cta" data-yms-self-guided href="' + SELF_GUIDED.url + '">START MY SELF-GUIDED JOURNEY - £117</a></div>' +
        downsellHtml(false);
    }

    logRoute("Complete Self-Guided", "Complete Self-Guided Journey");
    var cta = container.querySelector("[data-yms-self-guided]");
    if (cta) cta.addEventListener("click", function () {
      if (Y.track) Y.track("quiz_self_guided_recommendation_click", { qualifying_stage_count: stages.length, qualifying_stages: stages.join("|") });
      recordJourney("primary_cta_click", { cta: "Complete Self-Guided Journey - £117" });
    });
    wireDownsell(container, reasonText ? "self_guided_private" : "self_guided_" + stages.length);
    return true;
  }

  function renderUnderstandingBridge(container, stages) {
    stages = orderedUnique(stages);
    container.innerHTML =
      '<span class="result-tag">YOUR RESULT</span>' +
      '<h1>Your result is still showing me that this is affecting you in more than one place.</h1>' +
      '<p>But from what you’ve just told me, you’re still trying to understand <strong>him</strong> and what all of this means.</p>' +
      '<p>I get why.</p>' +
      '<p>When something doesn’t make sense, your brain naturally keeps looking for the answer.</p>' +
      '<p>But more information about him isn’t necessarily going to change what this has already started doing to <strong>you</strong>.</p>' +
      '<div class="divider"></div>' +
      '<p class="result-lede">If you’re not ready for the deeper work yet, start here.</p>' +
      '<p class="result-lede"><strong>The Bare Minimum</strong></p>' +
      '<p>Get really clear on the five things a woman needs to stay healthy in love.</p>' +
      '<p>Then, when you’re ready to work on the pattern itself, your quiz result is here to show you where I’d start.</p>' +
      '<div class="cta-row"><a class="btn-cta" data-yms-bare-bridge href="' + BARE_MINIMUM + '">START WITH THE BARE MINIMUM - £4.99</a></div>';
    logRoute("Bare Minimum", "The Bare Minimum");
    var cta = container.querySelector("[data-yms-bare-bridge]");
    if (cta) cta.addEventListener("click", function () {
      if (Y.track) Y.track("quiz_bare_minimum_readiness_bridge_click", { qualifying_stage_count: stages.length });
      recordJourney("primary_cta_click", { cta: "The Bare Minimum - £4.99" });
    });
  }

  function renderBootcamp(container, stages, data) {
    stages = orderedUnique(stages);
    container.innerHTML =
      '<span class="result-tag">YOUR RECOMMENDED NEXT STEP</span>' +
      '<h1>I recommend the Original Group Bootcamp.</h1>' +
      '<p>Based on your answers, this isn’t just affecting you in one place.</p>' +
      '<p>And when I asked what you want, you chose working on <strong>yourself, breaking the cycle and getting your mind back</strong>.</p>' +
      '<p>Not another twelve weeks of researching him.</p>' +
      '<p class="result-lede"><strong>This is who I built the Original Group for.</strong></p>' +
      '<p>Over 12 weeks, we work through the complete process in order:</p>' +
      '<p><strong>Quiet the Alarm → Break the Pull → Restore Self-Trust → Return to Yourself</strong></p>' +
      '<p>You’ll have the guided <strong>Cognitive Behavioural Hypnotherapy</strong> work, your weekly Your Mind Story reflection and check-in, and the live integration calls as we move through it.</p>' +
      '<p class="result-lede">What we’re working towards is simple.</p>' +
      '<p><strong>Break the cycle. Take your life back.</strong></p>' +
      '<p>Less of your day disappearing into him.</p>' +
      '<p>Less checking and replaying.</p>' +
      '<p>More trust in yourself.</p>' +
      '<p>More of your attention going back into <strong>your own life</strong>.</p>' +
      '<p><strong>Original Group • 2026</strong><br>Starts <strong>Sunday 4 October 2026</strong></p>' +
      '<div class="cta-row"><a class="btn-cta" data-yms-bootcamp href="' + BOOTCAMP + '">JOIN ORIGINAL GROUP - £297</a></div>' +
      '<div style="margin-top:42px;padding-top:22px;border-top:1px solid rgba(36,61,46,.12);font-size:.94em;opacity:.9;">' +
        '<p style="margin-bottom:8px;"><strong>Prefer to work privately?</strong></p>' +
        '<p style="margin-top:0;">The <strong>Complete Self-Guided Journey</strong> gives you the same four-stage structure without the group support or live integration calls.</p>' +
        '<p style="margin-bottom:0;"><a data-yms-self-alt href="' + SELF_GUIDED.url + '">See the self-guided option - £117</a></p>' +
      '</div>';

    logRoute("Original Group Bootcamp", "Original Group Bootcamp");
    var boot = container.querySelector("[data-yms-bootcamp]");
    var selfAlt = container.querySelector("[data-yms-self-alt]");
    if (boot) boot.addEventListener("click", function () {
      if (Y.track) Y.track("quiz_bootcamp_recommendation_click", { total_score: totalScoreFromData(data), qualifying_stage_count: stages.length });
      recordJourney("bootcamp_click", {});
    });
    if (selfAlt) selfAlt.addEventListener("click", function () {
      if (Y.track) Y.track("quiz_self_guided_alternative_click", { source_route: "bootcamp_ready" });
      recordJourney("self_guided_alternative_click", {});
    });
  }

  function optionHtml(group, index, text) {
    return '<label class="fc-option" for="' + group + '_' + index + '">' +
      '<input type="radio" name="' + group + '" id="' + group + '_' + index + '" value="' + index + '">' +
      '<span class="fc-option-text">' + Y.escapeText(text) + '</span>' +
      '<span class="fc-option-mark" aria-hidden="true"></span>' +
      '</label>';
  }

  function renderReadinessGate(container, stages, data) {
    var total = totalScoreFromData(data);
    var prior = data && data.bootcampReadiness;

    // This is an intermediate gate, not a final recommendation. Record it
    // separately so a blank Final Recommendation means the visitor did not
    // finish the gate, rather than a tracking failure.
    recordJourney("readiness_gate_viewed", {
      total_score: total,
      qualifying_stage_count: stages.length
    });

    function routeFromReadiness(readiness) {
      if (readiness.goalAligned && readiness.commitmentAligned) {
        // September retest (30 Nov 2026): the Original Group Bootcamp (£297, 4 Oct) has closed.
        // Owner decision: show the £117 complete programme instead.
        renderSelfGuided(container, stages, "private");
        return;
      }
      if (readiness.goalIndex === 1 || readiness.goalIndex === 2) {
        // 3 Dec 2026 (owner decision of 29 Nov): no longer diverted to The Bare Minimum.
        // They keep their score-based Complete Journey recommendation (Bare Minimum stays as the alternative below it).
        renderSelfGuided(container, stages, "private", readinessTransitionHtml(readiness.goalIndex));
        return;
      }
      renderSelfGuided(container, stages, "private");
    }

    if (prior && prior.completed) {
      routeFromReadiness(prior);
      return;
    }

    container.innerHTML =
      resultSummaryHtml(stages) +
      '<div class="divider"></div>' +
      '<span class="og-label">BEFORE WE LOOK AT YOUR RECOMMENDATION</span>' +
      '<p class="result-lede" style="margin-top:0;"><strong>Before I recommend the best way for you to work through it, I need to know two things.</strong></p>' +
      '<div class="fc-label">1 of 2</div>' +
      '<div class="fc-prompt">Which sounds most like what you want now?</div>' +
      '<div class="fc-options" data-yms-readiness-goal role="radiogroup">' +
        READINESS_GOAL_OPTIONS.map(function (text, i) { return optionHtml("ymsReadinessGoal", i, text); }).join("") +
      '</div>' +
      '<div class="fc-label" style="margin-top:24px;">2 of 2</div>' +
      '<div class="fc-prompt"><strong>One more thing.</strong><br><br>The Bootcamp is 12 weeks.<br><br>Your main job is to press play each day, spend around 15 minutes once a week writing Your Mind Story, and complete a short check-in.<br><br><strong>Can you commit to that for 12 weeks?</strong></div>' +
      '<div class="fc-options" data-yms-readiness-commitment role="radiogroup">' +
        READINESS_COMMITMENT_OPTIONS.map(function (text, i) { return optionHtml("ymsReadinessCommitment", i, text); }).join("") +
      '</div>' +
      '<div class="cta-row"><button type="button" class="btn-cta" data-yms-readiness-submit disabled>SHOW ME WHERE I’D START</button></div>';

    var goalIndex = null, commitmentIndex = null;
    var submit = container.querySelector("[data-yms-readiness-submit]");

    function updateSelected(groupSelector, input) {
      var wrap = container.querySelector(groupSelector);
      if (!wrap) return;
      Array.prototype.forEach.call(wrap.querySelectorAll(".fc-option"), function (el) { el.classList.remove("selected"); });
      var label = input.closest(".fc-option");
      if (label) label.classList.add("selected");
    }
    function updateButton() { submit.disabled = goalIndex == null || commitmentIndex == null; }

    container.addEventListener("change", function (e) {
      if (!e.target || e.target.type !== "radio") return;
      if (e.target.name === "ymsReadinessGoal") {
        goalIndex = parseInt(e.target.value, 10);
        updateSelected("[data-yms-readiness-goal]", e.target);
      }
      if (e.target.name === "ymsReadinessCommitment") {
        commitmentIndex = parseInt(e.target.value, 10);
        updateSelected("[data-yms-readiness-commitment]", e.target);
      }
      updateButton();
    });

    submit.addEventListener("click", function () {
      if (goalIndex == null || commitmentIndex == null) return;
      var readiness = {
        completed: true,
        goalIndex: goalIndex,
        commitmentIndex: commitmentIndex,
        goal: READINESS_GOAL_OPTIONS[goalIndex],
        commitment: READINESS_COMMITMENT_OPTIONS[commitmentIndex],
        goalAligned: goalIndex === 0,
        commitmentAligned: commitmentIndex === 0 || commitmentIndex === 1
      };
      data.bootcampReadiness = readiness;
      if (Y.setResultData) Y.setResultData(data);
      if (Y.track) Y.track("quiz_bootcamp_readiness_complete", {
        goal_aligned: readiness.goalAligned,
        commitment_aligned: readiness.commitmentAligned,
        total_score: total,
        qualifying_stage_count: stages.length
      });
      recordJourney("readiness_completed", {
        goal: readiness.goal,
        commitment: readiness.commitment
      });
      routeFromReadiness(readiness);
    });
  }

  Y.qualifyingStagesFromResult = qualifyingStagesFromData;

  Y.mountRecommendationV1 = function (containerId, resultBucketKey) {
    var data = Y.getResultData ? (Y.getResultData() || {}) : {};
    var stages = qualifyingStagesFromData(data);
    var container = document.getElementById(containerId);
    if (!container) return;

    /* If this is a genuinely old session with no score/qualification data,
       preserve the previous renderer rather than pretending the new threshold
       was applied. */
    var hasNewRoutingData = Array.isArray(data.qualifyingStages) || (data.stageScores && typeof data.stageScores === "object");
    if (!hasNewRoutingData) {
      originalMount(containerId, resultBucketKey);
      return;
    }

    if (stages.length === 0) { renderBare(container); return; }
    if (stages.length === 1 && renderSingle(container, stages[0])) return;
    if (stages.length === 2 && renderPair(container, stages)) return;

    var total = totalScoreFromData(data);
    if (stages.length >= 3 && total != null && total >= 15) {
      renderReadinessGate(container, stages, data);
      return;
    }
    if (stages.length >= 3) {
      renderSelfGuided(container, stages, "");
      return;
    }

    originalMount(containerId, resultBucketKey);
  };
})(window);
