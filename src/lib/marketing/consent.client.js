// Respects a refusal that the page already carries (docs/marketing-events.md). First script of the tags, before any pasted code.
// No question to the visitor and no setting: it only listens to Google's consent command, sent by the merchant's own consent
// tool, and to the browser's Global Privacy Control. Where nobody refused, every company gets what it always got.
// Full-line comments are removed before it is printed. __CFG__ = { c: companies with a saved ID, ga: saved Google Analytics IDs }
(function (w, d, cfg) {
  var NEEDS = { meta: "ad_storage", tiktok: "ad_storage", clarity: "analytics_storage" }, KEY = "ct_refused";
  var HOSTS = {
    meta: /^(https?:)?\/\/(connect\.facebook\.net\/(signals\/|[\w-]+\/fbevents)|www\.facebook\.com\/(tr\b|privacy_sandbox))/,
    tiktok: /^(https?:)?\/\/[\w.-]*analytics[\w.-]*\.tiktokw?\.(com|us)\//,
    clarity: /^(https?:)?\/\/([\w-]+\.)*clarity\.ms\//,
  };
  // What the tags collect by themselves (clicks, page details) is not kept for later
  var AUTOMATIC = /[?&]ev=(SubscribedButtonClick|Microdata)|\/pixel\/(act|perf|inter)/;
  var gpc = !!(w.navigator && w.navigator.globalPrivacyControl), settled = false, stored = [], listening = false;
  var said = { ad_storage: {}, analytics_storage: {} }, at = {};
  function safely(install) { try { install(); } catch (e) { /* a broken tag never stops the shop or the other tags */ } }
  if (gpc) cfg.ga.forEach(function (id) { w["ga-disable-" + id] = true; });
  // Google Analytics reads Google's consent command by itself
  if (!cfg.c.length) return;
  cfg.c.forEach(function (c) { at[c] = { shut: false, started: false, first: [], events: [], kept: [], recent: [] }; });

  // ----- What was said -----
  // Last explicit choice, else the choice made earlier in this tab (a tool may speak late on the next page), else the default.
  // A default for some countries only counts as a refusal until Google, which knows the country, has worked it out.
  try { stored = JSON.parse(w.sessionStorage.getItem(KEY) || "[]"); } catch (e) { /* storage is off */ }
  function google() { var t = w.google_tag_data; return t && t.ics && t.ics.entries ? t.ics : null; }
  function refused(c) {
    var s = said[NEEDS[c]];
    if (gpc) return true;
    if (s.choice) return s.choice === "denied";
    if (stored.indexOf(NEEDS[c]) >= 0) return true;
    return s.start === "denied" || (!!s.region && !google());
  }
  function choose(type, value) {
    said[type].choice = value;
    var rest = stored.filter(function (t) { return t !== type; });
    stored = value === "denied" ? rest.concat(type) : rest;
    try { if (stored.length) w.sessionStorage.setItem(KEY, JSON.stringify(stored)); else w.sessionStorage.removeItem(KEY); } catch (e) { /* storage is off */ }
  }
  function command(c) {
    if (!c || c[0] !== "consent" || !c[2]) return false;
    Object.keys(said).forEach(function (type) {
      var v = c[2][type];
      if (v !== "denied" && v !== "granted") return;
      if (c[1] === "update") choose(type, v);
      else if (c[1] === "default") { if (!c[2].region) said[type].start = v; else if (v === "denied") said[type].region = true; }
    });
    return true;
  }
  // Consent tools inside Tag Manager tell Google directly, without the data layer
  function ask() {
    var ics = google(); if (!ics) return;
    Object.keys(said).forEach(function (type) {
      var e = ics.entries[type] || {};
      if (e.update !== undefined) choose(type, e.update ? "granted" : "denied");
      else if (e.default !== undefined) said[type].start = e.default ? "granted" : "denied";
    });
    if (!listening && ics.addListener) { listening = true; ics.addListener(Object.keys(said), function () { safely(ask); apply(); }); }
  }

  // ----- A wall for requests that a running tag still makes after a refusal -----
  function closed(url) {
    for (var c in at) if (at[c].shut && HOSTS[c].test(String(url))) return c;
    return "";
  }
  // Kept for a later yes; never after Global Privacy Control, which stays for the whole page. Clarity's recording is
  // not kept at all: it is stopped, and begins again after a yes.
  function keep(c, url, go, script) { if (!gpc && at[c].kept.length < 100 && (script || c !== "clarity") && !AUTOMATIC.test(url)) at[c].kept.push(go); }
  function sentClarity(url) { if (at.clarity && /clarity\.ms\/collect/.test(url)) at.clarity.recent = []; }
  safely(function () {
    var P = w.HTMLImageElement.prototype, src = Object.getOwnPropertyDescriptor(P, "src");
    Object.defineProperty(P, "src", { configurable: true, enumerable: src.enumerable, get: src.get, set: function (v) {
      // eslint-disable-next-line @typescript-eslint/no-this-alias
      var c = closed(v), img = this;
      if (c) keep(c, String(v), function () { src.set.call(img, v); }); else src.set.call(img, v);
    } });
  });
  safely(function () {
    var P = w.Navigator.prototype, real = P.sendBeacon;
    P.sendBeacon = function (url, body) {
      // eslint-disable-next-line @typescript-eslint/no-this-alias
      var c = closed(url), nav = this;
      if (!c) { sentClarity(String(url)); return real.apply(nav, arguments); }
      keep(c, String(url), function () { real.call(nav, url, body); });
      return true;
    };
  });
  safely(function () {
    var real = w.fetch;
    w.fetch = function (input, options) {
      var url = String((input && input.url) || input), c = closed(url);
      if (!c) return real.apply(this, arguments);
      return new Promise(function (done) { keep(c, url, function () { done(real.call(w, input, options)); }); });
    };
  });
  safely(function () {
    var P = w.XMLHttpRequest.prototype, open = P.open, send = P.send;
    P.open = function (method, url) { this.ctUrl = String(url); return open.apply(this, arguments); };
    P.send = function (body) {
      // eslint-disable-next-line @typescript-eslint/no-this-alias
      var url = this.ctUrl || "", c = closed(url), request = this;
      if (!c) { sentClarity(url); return send.apply(request, arguments); }
      keep(c, url, function () { send.call(request, body); });
    };
  });
  safely(function () {
    var P = w.HTMLFormElement.prototype, real = P.submit;
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    P.submit = function () { var f = this, url = f.getAttribute("action") || "", c = closed(url); if (c) keep(c, url, function () { real.call(f); }); else real.call(f); };
  });
  safely(function () {
    ["insertBefore", "appendChild"].forEach(function (m) {
      var real = w.Node.prototype[m];
      w.Node.prototype[m] = function (n) {
        var c = n && n.nodeName === "SCRIPT" && n.src ? closed(n.src) : "";
        // Clarity records for one project per page, the first: another one waits until the saved one has started
        if (at.clarity && !at.clarity.started && n && n.nodeName === "SCRIPT" && /clarity\.ms\/tag\//.test(n.src)) { c = "clarity"; n.async = false; }
        if (!c) return real.apply(this, arguments);
        keep(c, n.src, function () { d.head.append(n); }, true);
        return n;
      };
    });
  });

  // ----- Starting, stopping and starting again -----
  function run(list, c) { while (list.length && !at[c].shut) { var f = list.shift(); if (c === "clarity" && list === at[c].events) at[c].recent.push(f); safely(f); } }
  function flow(c) {
    var a = at[c];
    if (!settled || a.shut) return;
    if (!a.started) {
      a.started = true;
      // The merchant's own fbq("consent", …) calls count before anything else that waits in Meta's list
      if (c === "meta") safely(function () {
        var q = !w.fbq.callMethod && w.fbq.queue, choices = q ? q.filter(function (x) { return x[0] === "consent"; }) : [];
        if (choices.length) { for (var i = q.length; i--;) if (q[i][0] === "consent") q.splice(i, 1); q.unshift(choices.pop()); }
      });
    }
    run(a.first, c); run(a.kept, c); run(a.events, c);
  }
  function stopClarity() { if (w.clarity && w.clarity.v) { at.clarity.again = true; w.clarity("stop"); } }
  function shut(c) {
    var a = at[c]; a.shut = true;
    if (c !== "clarity" || !a.started) return;
    // Its last events were not uploaded yet, and now never will be: they wait for a yes like the later ones
    a.events = a.recent.concat(a.events); a.recent = [];
    safely(stopClarity);
    safely(function () {
      var parts = w.location.hostname.split(".");
      ["_clck", "_clsk"].forEach(function (name) { for (var i = -1; i < parts.length; i++) d.cookie = name + "=; Max-Age=0; Path=/" + (i < 0 ? "" : "; Domain=" + parts.slice(i).join(".")); });
    });
  }
  function apply() {
    cfg.c.forEach(function (c) {
      var a = at[c];
      if (refused(c)) { if (!a.shut) shut(c); return; }
      if (a.shut && c === "clarity" && a.started) {
        // Clarity may have started by itself meanwhile; what it recorded then is thrown away before the wall opens
        safely(stopClarity);
        setTimeout(function () {
          if (refused(c) || !a.shut) return;
          a.shut = false;
          if (a.again) { a.again = false; safely(function () { w.clarity("start", { projectId: cfg.clarity }); }); }
          flow(c);
        }, 50);
        return;
      }
      a.shut = false; flow(c);
    });
  }
  // Runs f now, or keeps it until this company may get it. "first" = its start and page view, before any event.
  w.ctGate = function (c, f, first) { if (!at[c]) return safely(f); at[c][first ? "first" : "events"].push(f); if (at[c].started || first) flow(c); };

  // ----- Listening -----
  var layer = w.dataLayer = w.dataLayer || [], push = layer.push;
  Array.prototype.forEach.call(layer, command);
  layer.push = function () {
    var i, heard = false;
    // Before anyone else hears it, so nothing can slip out in between
    for (i = 0; i < arguments.length; i++) if (command(arguments[i])) heard = true;
    if (heard) apply();
    return push.apply(layer, arguments);
  };
  // Nothing starts before the page is read to its end and Tag Manager has run (or failed to load): either may hold a refusal
  var loaded = [];
  function settle() {
    if (!settled) {
      if (d.readyState === "loading") return;
      var gtm = Array.prototype.slice.call(d.querySelectorAll('script[src*="/gtm.js"],script[src*="id=GTM-"]'));
      if (gtm.some(function (s) { return loaded.indexOf(s) < 0; })) return;
      settled = true;
    }
    safely(ask); apply();
  }
  function later() { setTimeout(settle, 0); }
  ["load", "error"].forEach(function (what) { d.addEventListener(what, function (e) {
    var s = e.target;
    if (s && s.nodeName === "SCRIPT" && s.src && (/googletagmanager\.com/.test(s.src) || /\/gtm\.js|id=GTM-/.test(s.src))) { loaded.push(s); safely(ask); apply(); later(); }
  }, true); });
  d.addEventListener("DOMContentLoaded", later);
  apply();
  // eslint-disable-next-line no-undef
})(window, document, __CFG__);
