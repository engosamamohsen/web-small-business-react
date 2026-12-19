// One sender per destination, in stores with Tag Manager (docs/marketing-events.md). First script of the tags, before any pasted code.
// The IDs saved in the dashboard get their page views and shop events straight from the shop. Here Tag Manager (and pasted code) is kept
// from sending the SAME events to the SAME IDs again. Its own IDs and all its other events pass untouched.
// This prevents mistakes; it is not a security wall: every script of a page can change the page.
// Full-line comments are removed before it is printed. __CFG__ = oneSender() in one-sender.ts
(function (w, cfg) {
  var own = {};
  function has(list, x) { return list.indexOf(x) >= 0; }
  function list(args) { return Array.prototype.slice.call(args); }
  function fixed(o, name, get, set) { Object.defineProperty(o, name, { configurable: true, enumerable: true, get: get, set: set || function () {} }); }
  function safely(install) { try { install(); } catch (e) { /* that company works as it would without this script */ } }

  // Google Analytics runs on its own channel (ctLayer). Whichever script asks Google for an ID first keeps it, so a container
  // holding the same ID could take it away and the shop's events would be lost: such a request is not made.
  if (cfg.ga.length) safely(function () {
    ["insertBefore", "appendChild"].forEach(function (m) {
      var real = w.Node.prototype[m];
      w.Node.prototype[m] = function (n) {
        if (n && n.nodeName === "SCRIPT" && n.src) {
          var u = /^https:\/\/www\.googletagmanager\.com\/gtag\/(?:js|destination)\?(.*)$/.exec(n.src), q = u && new URLSearchParams(u[1]);
          if (q && has(cfg.ga, q.get("id")) && q.get("l") !== "ctLayer") return n;
        }
        return real.apply(this, arguments);
      };
    });
    // Consent choices given on the normal data layer count for our channel too
    var layer = w.dataLayer = w.dataLayer || [], push = layer.push;
    w.ctLayer = w.ctLayer || [];
    function consent(c) { if (c && (c[0] === "consent" || (c[0] === "set" && c[1] === "ads_data_redaction"))) w.ctLayer.push(c); }
    layer.forEach(consent);
    layer.push = function () { list(arguments).forEach(consent); return push.apply(layer, arguments); };
  });

  // Meta: fbq("track") goes to every pixel on the page, so a container's events would also reach the saved pixel
  if (cfg.meta.length && !w.fbq) safely(function () {
    var others = [];
    function raw() { if (f.callMethod) f.callMethod.apply(f, arguments); else f.queue.push(arguments); }
    function f(what, a, b) {
      var rest = list(arguments), single = /^trackSingle(Custom)?$/.test(what), stop = has(cfg.names.meta, single ? b : a);
      if (what === "init" || what === "addPixelId") { if (has(cfg.meta, String(a))) return; others.push(String(a)); }
      if (single && stop && has(cfg.meta, String(a))) return;
      if ((what === "track" || what === "trackCustom") && stop) { others.forEach(function (id) { raw.apply(null, [what === "track" ? "trackSingle" : "trackSingleCustom", id].concat(rest.slice(1))); }); return; }
      raw.apply(null, rest);
    }
    f.push = f; f.loaded = true; f.version = "2.0"; f.queue = [];
    w.fbq = f; if (!w._fbq) w._fbq = f;
    own.meta = raw;
  });

  // TikTok: the same with ttq.track(). Its script replaces the functions and then sets _mounted, so they are covered again there.
  if (cfg.tiktok.length && !w.ttq) safely(function () {
    var q = w.ttq = [], load, real = {}, early = {}, mounted;
    w.TiktokAnalyticsObject = "ttq";
    q._i = {}; q._t = {}; q._o = {};
    q.methods = ["page", "track", "identify", "instances", "debug", "on", "off", "once", "ready", "alias", "group", "enableCookie", "disableCookie", "holdConsent", "revokeConsent", "grantConsent"];
    q.setAndDefer = function (t, e) { t[e] = function () { t.push([e].concat(list(arguments))); }; };
    q.methods.forEach(function (m) { q.setAndDefer(q, m); });
    q.instance = function (id) { var t = q._i[id] || []; q.methods.forEach(function (m) { q.setAndDefer(t, m); }); return t; };
    load = function (id, options) {
      var url = "https://analytics.tiktok.com/i18n/pixel/events.js", s = w.document.createElement("script"), first = w.document.getElementsByTagName("script")[0];
      q._i[id] = []; q._i[id]._u = url; q._t[id] = +new Date(); q._o[id] = options || {};
      s.async = true; s.src = url + "?sdkid=" + id + "&lib=ttq"; first.parentNode.insertBefore(s, first);
    };
    // TikTok marks a pixel with _init when it can send. Our events wait for that apart from its own list: that list can
    // come back through instance() below, where they would be stopped (another pixel was ready first).
    own.load = function (id) {
      var ready; load(id); early[id] = [];
      fixed(q._i[id], "_init", function () { return ready; }, function (v) {
        ready = v;
        setTimeout(function () { early[id].splice(0).forEach(function (x) { own.tiktok(id).track.apply(null, x); }); }, 0);
      });
    };
    function track(name, data, options) {
      if (!has(cfg.names.tiktok, name)) return real.track.apply(q, arguments);
      var to = options && options.pixel_code, rest = list(arguments);
      (to ? [to] : Object.keys(q._i)).forEach(function (id) { if (!has(cfg.tiktok, id)) { var t = real.instance.call(q, id); t.track.apply(t, rest); } });
    }
    function instance(id) {
      var t = real.instance.call(q, id);
      return !has(cfg.tiktok, String(id)) ? t : new Proxy(t, { get: function (o, k) {
        var v = o[k];
        return typeof v !== "function" ? v : function (name) { if (k !== "track" || !has(cfg.names.tiktok, name)) return v.apply(o, arguments); };
      } });
    }
    function cover() {
      real.track = q.track; real.instance = q.instance;
      fixed(q, "track", function () { return track; }); fixed(q, "instance", function () { return instance; });
    }
    cover();
    fixed(q, "_mounted", function () { return mounted; }, function (v) { mounted = v; cover(); });
    fixed(q, "load", function () { return function (id) { if (!has(cfg.tiktok, String(id))) return load.apply(q, arguments); }; }, function (v) { load = v; });
    own.tiktok = function (id) {
      return { track: function () {
        if (!q._i[id]._init) return early[id].push(arguments);
        var t = real.instance.call(q, id);
        t.track.apply(t, arguments);
      } };
    };
  });

  // Clarity: one project per page. The saved one starts once and gets each shop event once.
  if (cfg.clarity.length && !w.clarity) safely(function () {
    var real, started = false, early = [];
    // c.v is set by Clarity while it runs. Until then our events wait apart from c.q: Clarity sends that list through c()
    // again, where they would be stopped.
    function raw() { if (real && c.v) real.apply(w, arguments); else early.push(arguments); }
    function c(what, a) {
      if (what === "event" && has(cfg.names.clarity, a)) return;
      // Only counted once Clarity is there: what waits in c.q passes here a second time
      if (what === "start" && real && a && has(cfg.clarity, a.projectId)) { if (started) return; started = true; }
      if (real) return real.apply(w, arguments);
      (c.q = c.q || []).push(arguments);
    }
    fixed(w, "clarity", function () { return c; }, function (v) {
      if (v === c) return;
      // Also when Clarity stops and starts again by itself, for example after a consent choice
      // A list of its own each time: the old one may still be being read, and must not be filled again meanwhile
      real = v; started = false; delete c.v; c.q = [];
      setTimeout(function () { if (c.v) early.splice(0).forEach(function (x) { real.apply(w, x); }); }, 0);
    });
    own.clarity = raw;
  });

  // Picked up and removed by the shop's own scripts, before any container has started
  w.ctOwn = own;
  // eslint-disable-next-line no-undef
})(window, __CFG__);
