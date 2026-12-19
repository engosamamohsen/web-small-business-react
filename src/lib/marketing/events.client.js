// Standard shop events for the store's tags (docs/marketing-events.md). Last script of every page that carries tags.
// Pages without tags (cart, checkout) leave their events in this tab; the next page with tags sends them, once.
// Full-line comments are removed before it is printed. __CFG__ = eventSettings() in page-events.ts
(function (w, d, cfg) {
  var QUEUE = "ct_events", SENT = "ct_sent", MAX_AGE = 1800000, own = cfg.own;
  // Direct lines to the companies, past one-sender.client.js (stores with Tag Manager)
  var line = w.ctOwn || {}; try { delete w.ctOwn; } catch (e) { w.ctOwn = undefined; }
  // Waits for a company that may not get anything (yet): consent.client.js
  var gate = w.ctGate, gpc = w.navigator && w.navigator.globalPrivacyControl; try { delete w.ctGate; } catch (e) { w.ctGate = undefined; }
  function to(company, send) { if (gate) gate(company, send); else safely(send); }
  var META = { view_item: "ViewContent", add_to_cart: "AddToCart", remove_from_cart: "RemoveFromCart", begin_checkout: "InitiateCheckout", whatsapp_order_initiated: "WhatsApp Order Initiated", purchase: "Purchase" };
  // TikTok has no standard "removed from cart" event
  var TIKTOK = { view_item: "ViewContent", add_to_cart: "AddToCart", begin_checkout: "InitiateCheckout", whatsapp_order_initiated: "WhatsAppOrderInitiated", purchase: "CompletePayment" };
  function has(list, x) { return list.indexOf(x) >= 0; }
  function money(v) { v = Math.round(Number(v) * 100) / 100; return isFinite(v) && v >= 0 ? v : 0; }
  function uid() { try { return w.crypto.randomUUID(); } catch (e) { return Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 12); } }
  function safely(send) { try { send(); } catch (e) { /* a broken tag never stops the shop or the other tags */ } }

  // Only these fields ever leave; anything else in an event is dropped here. A purchase is value + currency + random id.
  function clean(e) {
    var buy = e.name === "purchase", items = buy ? [] : (e.items || []).slice(0, 50).map(function (i) {
      return { item_id: String(i.id).replace(/\D/g, "").slice(0, 12), item_name: String(i.name || "").slice(0, 100), price: money(i.price), quantity: Math.max(1, Math.round(Number(i.qty)) || 1) };
    }).filter(function (i) { return i.item_id; });
    var sum = items.reduce(function (s, i) { return s + i.price * i.quantity; }, 0);
    return { name: e.name, id: /^[\w-]{8,40}$/.test(e.id || "") ? e.id : uid(), value: money(buy ? e.value : sum), items: items };
  }

  // Each event goes out once in this browser, also when a tab was duplicated while events were still waiting
  function first(id) {
    try {
      var sent = JSON.parse(w.localStorage.getItem(SENT) || "[]");
      if (has(sent, id)) return false;
      w.localStorage.setItem(SENT, JSON.stringify(sent.concat(id).slice(-60)));
    } catch (e) { /* storage is off */ }
    return true;
  }

  function track(raw) {
    if (!raw || !Object.prototype.hasOwnProperty.call(META, raw.name)) return;
    var e = clean(raw), name = e.name;
    if (!first(e.id)) return;
    var ga = { currency: "EGP", value: e.value };
    if (name === "purchase") ga.transaction_id = e.id; else ga.items = e.items;

    if (cfg.layer && !has(own.layer, name)) safely(function () {
      w.dataLayer = w.dataLayer || [];
      w.dataLayer.push({ ecommerce: null });
      w.dataLayer.push({ event: name, ct_schema: "1", ct_source: "cashierthru", event_id: e.id, ecommerce: JSON.parse(JSON.stringify(ga)) });
    });
    // For the merchant's own pasted code: a copy, so a listener cannot change what the others get
    safely(function () { d.dispatchEvent(new CustomEvent("ct:event", { detail: JSON.parse(JSON.stringify({ name: name, event_id: e.id, ecommerce: ga })) })); });

    if (cfg.ga.length && !gpc && !has(own.ga, name)) safely(function () {
      (function () { w[cfg.channel].push(arguments); })("event", name, Object.assign({ send_to: cfg.ga }, ga));
    });
    if (!has(own.meta, name)) cfg.meta.forEach(function (id) { to("meta", function () {
      var x = { currency: "EGP", value: e.value };
      if (e.items.length) {
        x.content_type = "product";
        x.content_ids = e.items.map(function (i) { return i.item_id; });
        x.contents = e.items.map(function (i) { return { id: i.item_id, quantity: i.quantity, item_price: i.price }; });
      }
      (line.meta || w.fbq)(name === "remove_from_cart" || name === "whatsapp_order_initiated" ? "trackSingleCustom" : "trackSingle", id, META[name], x, { eventID: e.id });
    }); });
    if (TIKTOK[name] && !has(own.tiktok, name)) cfg.tiktok.forEach(function (id) { to("tiktok", function () {
      var x = { currency: "EGP", value: e.value };
      if (e.items.length) x.contents = e.items.map(function (i) { return { content_id: i.item_id, content_type: "product", content_name: i.item_name, quantity: i.quantity, price: i.price }; });
      (line.tiktok ? line.tiktok(id) : w.ttq.instance(id)).track(TIKTOK[name], x, { event_id: e.id });
    }); });
    if (cfg.clarity) to("clarity", function () { (line.clarity || w.clarity)("event", name); });
  }

  function waiting() {
    var list = [];
    try { list = JSON.parse(w.sessionStorage.getItem(QUEUE) || "[]"); w.sessionStorage.removeItem(QUEUE); } catch (e) { /* storage is off */ }
    if (Array.isArray(list)) list.forEach(function (e) { if (e && Date.now() - e.at < MAX_AGE) track(e); });
  }

  // WhatsApp orders become a purchase only after the store accepted them. Their keys wait in this browser; the server
  // gives the same answer every time, so an answer lost while the customer opens another page is simply asked again.
  // Asked when a page opens or is shown again, then every minute while it is visible.
  var WAITING = "ct_waiting", ASKED = "ct_asked", asks = 0, timer;
  function orders() { try { var l = JSON.parse(w.localStorage.getItem(WAITING) || "[]"); return Array.isArray(l) ? l : []; } catch (e) { return []; } }
  function keep(l) { try { if (l.length) w.localStorage.setItem(WAITING, JSON.stringify(l)); else w.localStorage.removeItem(WAITING); } catch (e) { /* storage is off */ } }
  // One tab at a time takes orders off the list, and only the tab that took a confirmed one sends it
  function finish(answers) {
    var kept = orders(), mine = kept.filter(function (o) { return answers[o.k]; });
    if (!mine.length) return;
    keep(kept.filter(function (o) { return !answers[o.k]; }));
    mine.forEach(function (o) { var a = answers[o.k]; if (a.status === "confirmed" && a.event_id) track({ name: "purchase", id: a.event_id, value: a.value }); });
  }
  function ask() {
    clearTimeout(timer);
    var now = Date.now(), list = orders().filter(function (o) { return o && typeof o.k === "string" && now - o.at < 2592000000; }).slice(-5);
    if (!cfg.api || !list.length || asks >= 30 || d.visibilityState === "hidden") return;
    timer = setTimeout(ask, 60000);
    try { if (now - Number(w.localStorage.getItem(ASKED) || 0) < 5000) { clearTimeout(timer); timer = setTimeout(ask, 5000); return; } w.localStorage.setItem(ASKED, String(now)); } catch (e) { return; }
    asks++;
    w.fetch(cfg.api, { method: "POST", credentials: "omit", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ keys: list.map(function (o) { return o.k; }) }) })
      .then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (a) {
        var answers = {};
        list.forEach(function (o, i) { if (a.orders[i] && a.orders[i].status !== "waiting") answers[o.k] = a.orders[i]; });
        var locks = w.navigator && w.navigator.locks;
        if (locks) return locks.request(WAITING, function () { finish(answers); });
        finish(answers);
      })
      .catch(function () { /* asked again later */ });
  }

  w.ctTrack = track;
  // The cart's events first (they happened before this page), then this page's own
  waiting();
  (w.ctQ || []).forEach(track);
  w.ctQ = { push: track };
  // Back from the cart to a page the browser kept in memory: this script does not run again
  w.addEventListener("pageshow", function (e) { if (e.persisted) { waiting(); ask(); } });
  d.addEventListener("visibilitychange", ask);
  ask();
  // eslint-disable-next-line no-undef
})(window, document, __CFG__);
