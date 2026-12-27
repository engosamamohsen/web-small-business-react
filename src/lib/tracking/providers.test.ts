import { describe, it, expect } from "vitest";
import { isPrivatePage, itemsForPage, knownItems, headHtml, bodyStartHtml, bodyEndHtml, debugItems, validId } from "./providers";

const meta = { ref: "a1", type: "meta_pixel", id: "123456789012" };
const gsc = { ref: "a2", type: "google_search_console", id: "abcDEF123_-abcDEF123_-xyz" };
const ga = { ref: "a3", type: "google_analytics", id: "G-ABC1234" };
const headCode = { ref: "c1", type: "custom", placement: "head" as const, code: "<meta name=\"x\" content=\"1\">" };
const footCode = { ref: "c2", type: "custom", placement: "body" as const, code: "<div id=\"chat\"></div>", name: "Chat" };

describe("validId", () => {
  it("rejects IDs that could break out of the inline script", () => {
    expect(validId("meta_pixel", "123456'); alert(1);//")).toBeNull();
    expect(validId("meta_pixel", " 123456789 ")).toBe("123456789");
    expect(validId("unknown_service", "123456789")).toBeNull();
  });
});

describe("knownItems", () => {
  it("skips unknown types, bad IDs and empty custom code", () => {
    const items = knownItems([
      meta,
      { ref: "x", type: "snapchat_pixel", id: "abc" },
      { ref: "y", type: "meta_pixel", id: "nope" },
      { ref: "z", type: "custom", code: "  " },
      footCode,
    ]);
    expect(items.map((i) => i.ref)).toEqual(["a1", "c2"]);
  });

  it("keeps the merchant's own Google tags", () => {
    expect(knownItems([ga, meta])).toEqual([ga, meta]);
  });
});

describe("private pages", () => {
  const gtm = { ref: "a4", type: "google_tag_manager", id: "GTM-ABC1234" };
  const pasted = (code: string) => ({ ref: "p", type: "custom", placement: "body" as const, code });

  it("knows the pages with a customer's details", () => {
    for (const path of ["/shop/checkout", "/shop/checkout/", "/shop/cart", "/order/12", "/booking/abc", "/user/profile", "/auth/reset-password", "/track/CT1"])
      expect(isPrivatePage(path, "basic"), path).toBe(true);
    for (const path of ["/", "/product/5-tea", "/products/tea", "/services", "/book", "/reviews", "/trackers"])
      expect(isPrivatePage(path, "basic"), path).toBe(false);
    // Full e-commerce: the cart is only a list, the checkout is the next page
    expect(isPrivatePage("/shop/cart", "premium")).toBe(false);
    expect(isPrivatePage("/shop/checkout", "premium")).toBe(true);
  });

  it("loads no Google tag there, and keeps the merchant's other tags", () => {
    const all = [meta, gsc, ga, gtm, footCode, pasted("<script async src='https://www.googletagmanager.com/gtag/js?id=AW-1'></script>"), pasted("<script>gtag ('event','x')</script>")];
    expect(itemsForPage(all, "/shop/cart", "basic")).toEqual([meta, gsc, footCode]);
    const html = [headHtml, bodyStartHtml, bodyEndHtml].map((f) => f(itemsForPage(all, "/shop/checkout", "premium"))).join("");
    expect(html).not.toMatch(/googletagmanager|gtag|GTM-|G-ABC/);
    expect(itemsForPage(all, "/", "basic")).toBe(all);
  });
});

describe("page parts", () => {
  const items = knownItems([meta, gsc, ga, headCode, footCode]);

  it("puts verification tags and header code in <head>", () => {
    const head = headHtml(items);
    expect(head).toContain(`<meta name="google-site-verification" content="${gsc.id}" />`);
    expect(head).toContain('data-ct-ref="c1"');
    expect(head).toContain(headCode.code);
    expect(head).not.toContain(footCode.code);
    expect(head).not.toContain("<script");
  });

  it("puts noscript fallbacks at the start of <body>", () => {
    expect(bodyStartHtml(items)).toContain(`facebook.com/tr?id=${meta.id}`);
  });

  it("puts loaders, footer code and the manifest at the end of <body>", () => {
    const end = bodyEndHtml(items);
    expect(end).toContain(`fbq('init','${meta.id}')`);
    expect(end).toContain(`gtag/js?id=${ga.id}`);
    expect(end).toContain(footCode.code);
    expect(end).not.toContain(headCode.code);
    const manifest = end.match(/id="ct-tracking-manifest">(.*?)<\/script>/)![1];
    expect(JSON.parse(manifest).map((m: { ref: string }) => m.ref)).toEqual(["a1", "a2", "a3", "c1", "c2"]);
  });

  it("keeps a ref from closing the manifest script", () => {
    const end = bodyEndHtml([{ ...footCode, ref: "</script><b>" }]);
    expect(end.match(/<\/script>/g)).toHaveLength(1);
  });

  it("gives the test panel a label and probe per item", () => {
    const debug = debugItems(items);
    expect(debug.find((d) => d.ref === "c2")).toMatchObject({ label: "Chat", probe: { selector: '[data-ct-ref="c2"]' } });
    expect(debug.find((d) => d.ref === "a1")?.probe.send).toEqual(["facebook.com/tr"]);
  });
});
