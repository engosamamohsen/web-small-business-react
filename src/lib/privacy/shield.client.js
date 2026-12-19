// Privacy shield: runs in the browser, first in <head>, before any tracking tag (docs/privacy-shield.md).
// Tags read the address bar, document.referrer and clicked links by themselves, so cleaning our own events is not
// enough: these three are cleaned for every tag at once. Full-line comments are removed before it is printed.
// __CFG__ = { p: private paths (regex source), ads: which companies' tags this page has, s: code of the search words the
// server took from its own cookie (search-cookie.ts), "" when none, own: Google Analytics has its own channel (one-sender.ts) }
(function (w, d, cfg) {
  var loc = w.location, H = w.History.prototype, realReplace = H.replaceState, PRIVATE = new RegExp(cfg.p, "i");
  var ARABIC = "٠١٢٣٤٥٦٧٨٩", PERSIAN = "۰۱۲۳۴۵۶۷۸۹";

  // Digits that form a phone: Egyptian mobiles, numbers with 0, 00 or + in front, Arab
  // mobiles with their country code, or a 14-digit Egyptian national number. Dates, years, prices and advertising campaign numbers are none of these.
  function phone(digits, groups, plus) {
    if (plus && /^\d{8,15}$/.test(digits)) return true;
    if (groups[0].length > 1 && /^0\d{8,14}$/.test(digits)) return true;
    for (var i = 0; i < groups.length; i++) if (groups.length > 1 && /^(19|20)\d\d$/.test(groups[i])) return false;
    return /^((20)?1[0125]\d{8}|(966|971|970)5\d{8}|965[569]\d{7}|974[3567]\d{7}|973[36]\d{7}|968[79]\d{7}|96[27]7\d{8}|9647\d{9}|9639\d{8}|961\d{7,8}|249[19]\d{8}|2189\d{8}|213[567]\d{8}|212[67]\d{8}|[23]\d{13})$/.test(digits);
  }

  // A phone number or an email, also when encoded, written with Arabic digits, or split by spaces, dots or dashes
  function personal(v) {
    v = String(v);
    for (var i = 0; i < 3 && /%[0-9a-f]{2}/i.test(v); i++) { try { v = decodeURIComponent(v); } catch (e) { break; } }
    v = v.toLowerCase().replace(/[٠-٩]/g, function (c) { return ARABIC.indexOf(c); }).replace(/[۰-۹]/g, function (c) { return PERSIAN.indexOf(c); });
    if (/[@＠]/.test(v) || /(gmail|googlemail|hotmail|outlook|yahoo|ymail|icloud|protonmail)\.[a-z]/.test(v)) return true;
    var runs = v.slice(0, 300).match(/\+?\(?\d+([\s._()/+*,:~|\u200b-\u200f\u2010-\u2015\u2060\ufeff-]+\d+)*/g) || [];
    for (var r = 0; r < runs.length; r++) {
      var groups = runs[r].match(/\d+/g);
      for (var from = 0; from < groups.length; from++) for (var to = from + 1, digits = ""; to <= groups.length && digits.length < 16; to++) {
        digits += groups[to - 1];
        if (phone(digits, groups.slice(from, to), !from && runs[r].charAt(0) === "+")) return true;
      }
    }
    return false;
  }

  // The only parameters that may stay in the address. [pattern, 1 = also refuse phones and emails]. A category starts
  // with its database number ("12-name"), which is not part of the name that is checked.
  // Keep the names the same as SHOP_PARAMS in shield.ts. Any other name is dropped; search words (q) are kept for the shop.
  // gad_campaignid is Google's own campaign number: 2 = refuse it only when it is a phone with its country code.
  // "find=1" only says that this is a search page: the words themselves are hidden.
  var ITEM = /^[1-9]\d{0,8}(-[^/?#]{0,150})?$/, NUMBER = /^\d{1,9}(\.\d{1,2})?$/, WORD = /^[a-z_-]{1,20}$/i, LABEL = /^.{1,100}$/;
  var SAFE = { category: [ITEM, 1], sub_category: [ITEM, 1], page: [NUMBER], limit: [NUMBER], min_price: [NUMBER], max_price: [NUMBER], sort: [WORD], view: [WORD], offer: [NUMBER], lang: [WORD], branch: [NUMBER], ct_debug: [NUMBER], theme_preview: [WORD], utm_source: [LABEL, 1], utm_medium: [LABEL, 1], utm_campaign: [LABEL, 1], utm_content: [LABEL, 1], utm_term: [LABEL, 1], utm_id: [LABEL, 1], gad_campaignid: [/^[1-9]\d{5,19}$/, 2], find: [/^1$/] };
  function safe(rule, v) {
    if (!rule[0].test(v)) return false;
    return !rule[1] || (rule[1] === 2 && v.length === 10) || !personal(rule[0] === ITEM ? v.replace(/^\d+/, "") : v);
  }

  // Same as searchCode() in search-cookie.ts
  function code(text) { for (var h = 5381, i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0; return text ? h.toString(36) : ""; }

  function split(href) {
    var u; try { u = new URL(href, loc.href); } catch (e) { return null; }
    if (u.origin !== loc.origin) return null;
    var out = new URLSearchParams(), kept = {}, n = 0, shop = 0;
    u.searchParams.forEach(function (v, k) {
      var rule = Object.prototype.hasOwnProperty.call(SAFE, k) && SAFE[k];
      if (k === "find" && u.searchParams.get("q")) return;
      if (rule && safe(rule, v)) out.append(k, v); else { n++; if (k === "q" || (rule && !/^(utm_|gad_|find$)/.test(k))) { kept[k] = v; shop++; } }
    });
    if (kept.q) out.append("find", "1");
    var q = out.toString(), hash = u.hash && /^#[A-Za-z][\w-]{0,40}$/.test(u.hash) && !personal(u.hash) ? u.hash : "";
    return { url: u.pathname + (n ? (q ? "?" + q : "") : u.search) + hash, kept: shop ? kept : null, removed: n, same: !n && hash === u.hash, query: u.searchParams };
  }

  // 1. A reloaded (or returned to) search page whose words were taken out of the address. Normally the server already
  //    drew the same search from its cookie (search-cookie.ts) and the page goes on. When it did not (another search was
  //    made since), ask for this one again: the rest of the page is turned into hidden text, so no tag runs and
  //    nothing is counted twice.
  var drawn = false;
  try {
    // Safari 14 and older have no "navigation" entry: the old number says reload (1) or back / forward (2)
    var nav = w.performance.getEntriesByType("navigation")[0], old = w.performance.navigation, before = (w.history.state && w.history.state.ctKept) || {};
    var returned = nav ? /^(reload|back_forward)$/.test(nav.type) : !!old && (old.type === 1 || old.type === 2);
    var again = new URL(loc.href), taken = again.searchParams.has("q") ? "" : cfg.s;
    drawn = !!taken && !!before.q && code(before.q) === taken;
    var missing = Object.keys(before).filter(function (k) { return !again.searchParams.has(k) && !(drawn && k === "q"); });
    // "/?find=1" opened by itself (a copied link) is the plain page, not this browser's last search
    if (taken && !before.q) { again.searchParams.delete("find"); loc.replace(again.href); d.write("<plaintext hidden>"); return; }
    if ((returned && missing.length) || (taken && !drawn)) {
      again.searchParams.delete("find");
      Object.keys(before).forEach(function (k) { if (!again.searchParams.has(k)) again.searchParams.set(k, before[k]); });
      loc.replace(again.href); d.write("<plaintext hidden>"); return;
    }
  } catch (e) { /* go on with the page as it is */ }

  // 2. The address bar, now and after every in-page change
  var now = split(loc.href);
  if (now && drawn) now.kept = Object.assign({}, now.kept, before);
  var last = {}, moving = null, here = function () { return loc.pathname + loc.search; }, at = "";
  // Every entry we know gets a ctKept (empty when nothing is hidden), so an entry without any state is a new one that
  // the browser made for an in-page "#" link: it gets the hidden words of the page it belongs to.
  function plainState(state) { return state === null || state === undefined || (typeof state === "object" && !Array.isArray(state)); }
  if (now && plainState(w.history.state)) realReplace.call(w.history, Object.assign({}, w.history.state, { ctKept: now.kept || {} }), "", now.same ? loc.href : now.url);
  else if (now && !now.same) realReplace.call(w.history, w.history.state, "", now.url);
  last = (now && now.kept) || {}; at = here();
  var words = last.q || "";
  function moved() {
    var state = w.history.state;
    // Back to a step with other search words than this page was loaded with (after "Clear"): load that search
    var asked = state !== null ? (state.ctKept || {}).q || "" : words;
    if (asked !== words) {
      if (!asked) { loc.reload(); return; }
      var full = new URL(loc.href); full.searchParams.delete("find");
      Object.keys(state.ctKept).forEach(function (k) { full.searchParams.set(k, state.ctKept[k]); });
      loc.replace(full.href); return;
    }
    if (moving) moving(loc.pathname + loc.search);
    if (state === null && here() === at) realReplace.call(w.history, { ctKept: last }, "");
    else { last = (state && state.ctKept) || {}; at = here(); }
  }
  w.addEventListener("popstate", moved); w.addEventListener("hashchange", moved);
  ["pushState", "replaceState"].forEach(function (name) {
    var real = H[name];
    H[name] = function (state, title, url) {
      var stay = url === undefined || url === null, part = stay ? null : split(String(url));
      if (stay && plainState(state)) return real.call(this, Object.assign({ ctKept: last }, state), title);
      if (!part) return real.apply(this, arguments);
      // A tag that rewrites the same address with the same state does not lose the hidden words
      var target = new URL(part.url, loc.href), kept = part.kept || (state && state.ctKept && target.pathname + target.search === here() && state.ctKept) || {};
      if (part.kept || plainState(state)) state = Object.assign({}, plainState(state) ? state : null, { ctKept: kept });
      if (moving) moving(part.url);
      var done = real.call(this, state, title, part.same ? url : part.url);
      last = kept; at = here();
      return done;
    };
  });

  // 3. The previous page: other sites and phone apps by name only, our private pages never, our other pages cleaned
  var ref = ""; try {
    var r = new URL(d.referrer);
    if (!/^https?:$/.test(r.protocol)) ref = /^(android|ios)-app:$/.test(r.protocol) && /^[\w.-]{1,150}$/.test(r.host) && !r.username && !personal(r.host) ? r.protocol + "//" + r.host + "/" : "";
    else ref = r.origin !== loc.origin || PRIVATE.test(decodeURIComponent(r.pathname)) ? r.origin + "/" : r.origin + split(r.href).url;
  } catch (e) { ref = ""; }
  try { Object.defineProperty(d, "referrer", { configurable: true, get: function () { return ref; } }); } catch (e) { /* old browser */ }

  // 4. Clicked links. While tags look at the click, a WhatsApp / phone / email link shows only its company and a link of
  //    the shop shows its cleaned address. The real address is back before the browser follows it.
  var CONTACT = /^\s*(https?:\/\/(wa\.me|(api|web|chat)\.whatsapp\.com|m\.me)\b|tel:|mailto:|sms:|whatsapp:)/i;
  // "https://wa.me/", "tel:": click rules of the merchant keep working, the number and the message do not leave
  function company(href) {
    var m = /^\s*(https?:\/\/[^/?#]+)(\/send\b)?|^\s*([a-z]+:)/i.exec(href);
    if (m[1]) return m[1].toLowerCase() + (m[2] ? "/send" : "/");
    return m[3].toLowerCase() === "whatsapp:" ? "whatsapp://send" : m[3].toLowerCase();
  }
  function guard(e) {
    var a = e.target && e.target.closest && e.target.closest("a[href]"); if (!a) return;
    var href = a.getAttribute("href"), shown = null;
    if (CONTACT.test(href)) shown = company(href); else { var part = split(href); if (part && part.removed) shown = part.url; }
    if (shown === null) return;
    a.setAttribute("href", shown);
    function back() { w.removeEventListener(e.type, back); if (a.getAttribute("href") === shown) a.setAttribute("href", href); }
    // Last listener of the click, or the moment a handler stops it
    w.addEventListener(e.type, back);
    ["stopPropagation", "stopImmediatePropagation"].forEach(function (m) { var stop = e[m]; e[m] = function () { back(); return stop.call(e); }; });
    setTimeout(back, 0);
  }
  w.addEventListener("click", guard, true); w.addEventListener("auxclick", guard, true);

  // 5. Ad click numbers leave the address, and each is handed only to the company that made it, the way that company's
  //    own tag stores it (cookie names and formats as written by the tags themselves). This host only, 90 days.
  //    Never when the browser asks not to share (Global Privacy Control), and taken back while the merchant's own consent
  //    tool says ad_storage "denied" (Google's consent command, which such tools send).
  if (now && !(w.navigator && w.navigator.globalPrivacyControl)) {
    var id = function (k) { var v = now.query.get(k); return v && /^(?=.*[A-Za-z])[\w.-]{10,500}$/.test(v) ? v : ""; };
    var ms = Date.now(), sec = Math.floor(ms / 1000), cookies = [], g = "", tiktok = cfg.ads.tiktok && id("ttclid") ? id("ttclid") + "." + ms : "";
    if (cfg.ads.google) {
      if (id("gclid")) cookies.push(["_gcl_aw", "GCL." + sec + "." + id("gclid")]);
      if (id("wbraid")) cookies.push(["_gcl_gb", "GCL." + sec + "." + id("wbraid")]);
      if (id("gbraid")) cookies.push(["_gcl_ag", "2.1.k" + id("gbraid") + "$i" + sec]);
      g = ["gclid", "gbraid", "wbraid"].filter(id).map(function (k) { return k + "=" + id(k); }).join("&");
    }
    if (cfg.ads.meta && id("fbclid")) cookies.push(["_fbc", "fb." + (loc.hostname.split(".").length - 1) + "." + ms + "." + id("fbclid")]);
    if (tiktok) cookies.push(["ttclid", tiktok]);
    // Withdrawn consent also removes what an earlier page of the visit stored
    var names = (cfg.ads.google ? ["_gcl_aw", "_gcl_gb", "_gcl_ag"] : []).concat(cfg.ads.meta ? "_fbc" : [], cfg.ads.tiktok ? "ttclid" : []);
    if (names.length) {
      var layer = w.dataLayer = w.dataLayer || [], given = true, push = layer.push;
      // Google Analytics takes the page's address from this command. Other companies' tags do not read it.
      var tell = function (path) { [w.dataLayer, cfg.own && (w.ctLayer = w.ctLayer || [])].forEach(function (to) { if (to) (function () { to.push(arguments); })("set", { page_location: loc.origin + path }); }); };
      var write = function (name, value) { d.cookie = name + "=" + value + "; Max-Age=" + (value ? 7776000 : 0) + "; Path=/; SameSite=Lax" + (loc.protocol === "https:" ? "; Secure" : ""); };
      var hand = function () {
        cookies.forEach(function (c) { write(c[0], given ? c[1] : ""); });
        // TikTok's tag reads this visit's click from here before it looks at the address
        if (tiktok) try { if (given) w.sessionStorage.setItem("tt_adInfo", JSON.stringify({ callback: tiktok })); else w.sessionStorage.removeItem("tt_adInfo"); } catch (e) { /* storage is off */ }
        var path = now.url.split("#")[0];
        if (g) tell(given ? path + (path.indexOf("?") < 0 ? "?" : "&") + g : path);
      };
      // The next in-page address is told without the click number: the visit is already attributed
      if (g) moving = function (path) { tell(path.split("#")[0]); g = ""; };
      layer.push = function () {
        for (var i = 0; i < arguments.length; i++) {
          var c = arguments[i], to = c && c[0] === "consent" && c[2] && !c[2].region && c[2].ad_storage;
          if (to && (to === "granted") !== given) { given = !given; hand(); }
          if (to === "denied" && c[1] === "update") names.forEach(function (name) { write(name, ""); });
        }
        return push.apply(layer, arguments);
      };
      hand();
    }
  }
  // eslint-disable-next-line no-undef
})(window, document, __CFG__);
