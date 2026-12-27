/* Pricing engine for the Email & Newsletter Cost Calculator.
   Works in the browser (window.EmailCalc) and in Node (module.exports). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.EmailCalc = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var MIN_SUBS = 1;
  var MAX_SUBS = 250000;

  function clampSubs(n) {
    n = Math.round(Number(n));
    if (!isFinite(n) || n < MIN_SUBS) return MIN_SUBS;
    if (n > MAX_SUBS) return MAX_SUBS;
    return n;
  }

  function tierFor(plan, subs) {
    for (var i = 0; i < plan.tiers.length; i++) {
      var t = plan.tiers[i];
      if (t.upTo === null || subs <= t.upTo) return t;
    }
    return null;
  }

  function priceOf(tier, billing) {
    return billing === "annual" ? tier.annualMonthly : tier.monthly;
  }

  function meets(plan, filters) {
    if (filters.freeOnly && !plan.free) return false;
    if (filters.monetization && !plan.monetization) return false;
    if (filters.automations && !plan.automations) return false;
    return true;
  }

  /* Cheapest qualifying plan for one platform at a subscriber count. */
  function quotePlatform(platform, subs, billing, filters) {
    filters = filters || {};
    var best = null;
    var coveredByAnyPlan = false;
    for (var i = 0; i < platform.plans.length; i++) {
      var plan = platform.plans[i];
      var tier = tierFor(plan, subs);
      if (!tier) continue;
      coveredByAnyPlan = true;
      if (!meets(plan, filters)) continue;
      var price = priceOf(tier, billing);
      if (!best || price < best.price - 1e-9) {
        best = { plan: plan, tier: tier, price: price };
      }
    }
    var result = {
      id: platform.id,
      name: platform.name,
      available: !!best,
      enterpriseNote: platform.enterpriseNote
    };
    if (!best) {
      result.reason = coveredByAnyPlan
        ? "No plan matches the selected filters"
        : "Custom / enterprise pricing at this list size";
      return result;
    }
    result.plan = best.plan.name;
    result.planId = best.plan.id;
    result.isFree = !!best.plan.free;
    result.price = best.price;
    result.monthlyPrice = best.tier.monthly;
    result.annualMonthly = best.tier.annualMonthly;
    result.annualTotal = best.tier.annualTotal != null ? best.tier.annualTotal : Math.round(best.tier.annualMonthly * 12 * 100) / 100;
    result.tierUpTo = best.tier.upTo;
    result.yearlyCost = billing === "annual" ? result.annualTotal : Math.round(best.tier.monthly * 12 * 100) / 100;
    return result;
  }

  function compare(pricing, subs, billing, filters) {
    subs = clampSubs(subs);
    billing = billing === "annual" ? "annual" : "monthly";
    filters = filters || {};
    var quotes = pricing.platforms.map(function (p) { return quotePlatform(p, subs, billing, filters); });

    var avail = quotes.filter(function (q) { return q.available; });
    var cheapest = null;
    avail.forEach(function (q) { if (!cheapest || q.price < cheapest.price - 1e-9) cheapest = q; });
    var cheapestIds = cheapest ? avail.filter(function (q) { return Math.abs(q.price - cheapest.price) < 1e-9; }).map(function (q) { return q.id; }) : [];

    /* Best free tier: $0 plan that covers this list with the largest free allowance. */
    var bestFree = null;
    pricing.platforms.forEach(function (p) {
      p.plans.forEach(function (plan) {
        if (!plan.free) return;
        var tier = tierFor(plan, subs);
        if (!tier) return;
        var cap = tier.upTo === null ? Infinity : tier.upTo;
        if (!bestFree || cap > bestFree.cap) bestFree = { id: p.id, name: p.name, cap: cap, plan: plan.name };
      });
    });

    /* Best creator/newsletter fit: cheapest option whose plan includes paid newsletters.
       Tie-break: newsletter-native platforms first (beehiiv, then Kit), never commission. */
    var nativeOrder = { beehiiv: 0, kit: 1 };
    var creatorCandidates = [];
    pricing.platforms.forEach(function (p) {
      var q = quotePlatform(p, subs, billing, { monetization: true, automations: filters.automations });
      if (q.available) creatorCandidates.push(q);
    });
    creatorCandidates.sort(function (a, b) {
      if (Math.abs(a.price - b.price) > 1e-9) return a.price - b.price;
      var ao = nativeOrder[a.id] != null ? nativeOrder[a.id] : 5;
      var bo = nativeOrder[b.id] != null ? nativeOrder[b.id] : 5;
      return ao - bo;
    });
    var creator = creatorCandidates[0] || null;

    quotes.sort(function (a, b) {
      if (a.available !== b.available) return a.available ? -1 : 1;
      if (!a.available) return 0;
      return a.price - b.price;
    });

    return {
      subs: subs,
      billing: billing,
      quotes: quotes,
      cheapestIds: cheapestIds,
      cheapestPrice: cheapest ? cheapest.price : null,
      bestFree: bestFree,
      creator: creator
    };
  }

  function money(n) {
    if (n == null) return "—";
    var rounded = Math.round(n * 100) / 100;
    var s = rounded % 1 === 0 ? rounded.toFixed(0) : rounded.toFixed(2);
    var parts = s.split(".");
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return "$" + parts.join(".");
  }

  return { compare: compare, quotePlatform: quotePlatform, tierFor: tierFor, clampSubs: clampSubs, money: money, MIN_SUBS: MIN_SUBS, MAX_SUBS: MAX_SUBS };
});
