/* UI layer: renders calculator results and wires affiliate links from data/affiliate-links.json (via assets/data.js). */
(function () {
  "use strict";
  var C = window.EmailCalc;
  var P = window.PRICING_DATA;
  var L = window.AFFILIATE_LINKS;

  function linkFor(id) {
    var e = L && L.links && L.links[id];
    if (!e) return { href: "#", placeholder: true };
    var placeholder = !e.url || e.url.indexOf("PLACEHOLDER_SWAP_AFTER_APPROVAL") !== -1;
    return { href: placeholder ? e.fallback : e.url, placeholder: placeholder };
  }

  function wireStaticLinks() {
    var anchors = document.querySelectorAll("a[data-affiliate]");
    for (var i = 0; i < anchors.length; i++) {
      var a = anchors[i];
      var l = linkFor(a.getAttribute("data-affiliate"));
      a.setAttribute("href", l.href);
      a.setAttribute("rel", l.placeholder ? "nofollow noopener" : "sponsored nofollow noopener");
      a.setAttribute("target", "_blank");
    }
  }

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function fmtN(n) { return Number(n).toLocaleString("en-US"); }

  function initCalculator(rootEl) {
    var slider = rootEl.querySelector("[data-subs-slider]");
    var number = rootEl.querySelector("[data-subs-number]");
    var billingBtns = rootEl.querySelectorAll("[data-billing]");
    var filterInputs = rootEl.querySelectorAll("[data-filter]");
    var results = rootEl.querySelector("[data-results]");
    var highlights = rootEl.querySelector("[data-highlights]");
    var summary = rootEl.querySelector("[data-summary]");
    var state = { subs: Number(rootEl.getAttribute("data-default-subs") || 5000), billing: "monthly", filters: {} };

    function render() {
      var r = C.compare(P, state.subs, state.billing, state.filters);
      state.subs = r.subs;
      var per = state.billing === "annual" ? "/mo, billed annually" : "/mo";
      if (summary) summary.textContent = "Showing the cheapest qualifying plan for " + fmtN(r.subs) + " subscribers, " + (state.billing === "annual" ? "annual" : "monthly") + " billing.";

      var cheapestNames = r.quotes.filter(function (q) { return r.cheapestIds.indexOf(q.id) !== -1; }).map(function (q) { return q.name; });
      var hl = "";
      hl += '<div class="hl"><div class="k">Cheapest fit</div><div class="v">' + (cheapestNames.length ? esc(cheapestNames.join(" & ")) : "No match") + '</div><div class="d">' + (r.cheapestPrice != null ? C.money(r.cheapestPrice) + esc(per) : "Try removing a filter") + "</div></div>";
      hl += '<div class="hl"><div class="k">Best free tier</div><div class="v">' + (r.bestFree ? esc(r.bestFree.name) : "None at this size") + '</div><div class="d">' + (r.bestFree ? "Free up to " + fmtN(r.bestFree.cap) + " subscribers" : "Every free plan here tops out below " + fmtN(r.subs) + " subscribers") + "</div></div>";
      hl += '<div class="hl"><div class="k">Best creator / newsletter fit</div><div class="v">' + (r.creator ? esc(r.creator.name + " " + r.creator.plan) : "No match") + '</div><div class="d">' + (r.creator ? C.money(r.creator.price) + esc(per) + " · includes paid newsletters" : "No plan with paid newsletters matches") + "</div></div>";
      if (highlights) highlights.innerHTML = hl;

      var html = "";
      r.quotes.forEach(function (q) {
        var isCheap = r.cheapestIds.indexOf(q.id) !== -1;
        var l = linkFor(q.id);
        html += '<article class="card' + (isCheap ? " cheapest" : "") + '" data-platform="' + q.id + '">';
        html += '<div class="card-top"><h3>' + esc(q.name) + '</h3><div class="badges">';
        if (isCheap) html += '<span class="badge good">Cheapest fit</span>';
        if (q.available && q.isFree) html += '<span class="badge free">Free plan</span>';
        if (r.bestFree && r.bestFree.id === q.id) html += '<span class="badge free">Best free tier</span>';
        if (r.creator && r.creator.id === q.id) html += '<span class="badge">Creator pick</span>';
        html += "</div></div>";
        if (q.available) {
          html += '<div class="price" data-price="' + q.price + '">' + C.money(q.price) + "<small>" + esc(per) + "</small></div>";
          html += '<div class="meta">Plan: <strong>' + esc(q.plan) + "</strong>" + (q.tierUpTo ? " · tier up to " + fmtN(q.tierUpTo) + " subscribers" : " · unlimited contacts") + "</div>";
          html += '<div class="meta">' + (state.billing === "annual" ? "About " + C.money(q.annualTotal) + " per year" : C.money(q.yearlyCost) + " per year if kept monthly") + "</div>";
        } else {
          html += '<div class="price">—</div><div class="meta">' + esc(q.reason) + ". " + esc(q.enterpriseNote || "") + "</div>";
        }
        html += '<a class="btn' + (isCheap ? "" : " secondary") + '" href="' + esc(l.href) + '" target="_blank" rel="' + (l.placeholder ? "nofollow noopener" : "sponsored nofollow noopener") + '">See ' + esc(q.name) + " pricing</a>";
        html += "</article>";
      });
      if (results) results.innerHTML = html;
    }

    function setSubs(v, fromSlider) {
      var n = C.clampSubs(v);
      state.subs = n;
      if (slider && !fromSlider) slider.value = Math.min(Number(slider.max), n);
      if (slider && fromSlider) slider.value = v;
      if (number) number.value = n;
      render();
    }

    if (slider) slider.addEventListener("input", function () { setSubs(slider.value, true); });
    if (number) number.addEventListener("change", function () { setSubs(number.value, false); });
    for (var i = 0; i < billingBtns.length; i++) {
      billingBtns[i].addEventListener("click", function (e) {
        state.billing = e.currentTarget.getAttribute("data-billing");
        for (var j = 0; j < billingBtns.length; j++) billingBtns[j].setAttribute("aria-pressed", String(billingBtns[j] === e.currentTarget));
        render();
      });
    }
    for (var k = 0; k < filterInputs.length; k++) {
      filterInputs[k].addEventListener("change", function (e) {
        state.filters[e.currentTarget.getAttribute("data-filter")] = e.currentTarget.checked;
        render();
      });
    }
    setSubs(state.subs, false);
  }

  function initTierTables() {
    var tables = document.querySelectorAll("[data-tier-table]");
    for (var i = 0; i < tables.length; i++) {
      var t = tables[i];
      var ids = t.getAttribute("data-tier-table").split(",");
      var sizes = t.getAttribute("data-sizes").split(",").map(Number);
      var billing = t.getAttribute("data-billing-mode") || "monthly";
      var html = "<thead><tr><th>Subscribers</th>";
      ids.forEach(function (id) {
        var p = P.platforms.filter(function (x) { return x.id === id; })[0];
        html += "<th>" + esc(p.name) + "</th>";
      });
      html += "</tr></thead><tbody>";
      sizes.forEach(function (s) {
        var r = C.compare(P, s, billing, {});
        html += "<tr><td>" + fmtN(s) + "</td>";
        ids.forEach(function (id) {
          var q = r.quotes.filter(function (x) { return x.id === id; })[0];
          html += "<td>" + (q.available ? C.money(q.price) + ' <span class="note">' + esc(q.plan) + "</span>" : '<span class="note">Custom</span>') + "</td>";
        });
        html += "</tr>";
      });
      html += "</tbody>";
      t.innerHTML = html;
    }
  }

  document.addEventListener("DOMContentLoaded", function () {
    wireStaticLinks();
    var stamps = document.querySelectorAll("[data-verified-stamp]");
    for (var i = 0; i < stamps.length; i++) stamps[i].textContent = P.verifiedLabel;
    var calcs = document.querySelectorAll("[data-calculator]");
    for (var j = 0; j < calcs.length; j++) initCalculator(calcs[j]);
    initTierTables();
  });
})();
