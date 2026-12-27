import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { THEME_KEYS } from "@/themes/registry";
import { applyMode, currentMode, darkModeOn, MODE_BOOT_SCRIPT, MODE_KEY, pickMode, savedMode } from "./color-mode";

const src = (path: string) => readFileSync(fileURLToPath(new URL(`../../../${path}`, import.meta.url)), "utf8");
const CSS = src("src/styles/dark-mode.css");

function memory(): Storage {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) } as unknown as Storage;
}

function fakeRoot() {
    const attrs = new Map<string, string>();
    return {
        attrs,
        el: {
            getAttribute: (k: string) => attrs.get(k) ?? null,
            setAttribute: (k: string, v: string) => void attrs.set(k, v),
            removeAttribute: (k: string) => void attrs.delete(k),
        },
    };
}

afterEach(() => vi.unstubAllGlobals());

describe("which mode a visitor gets", () => {
    it("their own choice first, else the phone's setting", () => {
        expect(pickMode(null, false)).toBe("light");
        expect(pickMode(null, true)).toBe("dark");
        expect(pickMode("light", true)).toBe("light");
        expect(pickMode("dark", false)).toBe("dark");
        expect(pickMode("purple", true)).toBe("dark");
        expect(pickMode("", false)).toBe("light");
    });

    it("is off unless the store printed darkMode: true", () => {
        vi.stubGlobal("window", { __CT_STORE__: {} });
        expect(darkModeOn()).toBe(false);
        vi.stubGlobal("window", { __CT_STORE__: { darkMode: "yes" } });
        expect(darkModeOn()).toBe(false);
        vi.stubGlobal("window", { __CT_STORE__: { darkMode: true } });
        expect(darkModeOn()).toBe(true);
    });

    it("the button draws the mode and remembers it for this store; storage off never breaks the page", () => {
        const root = fakeRoot();
        vi.stubGlobal("document", { documentElement: root.el });
        vi.stubGlobal("localStorage", memory());
        applyMode("dark", true);
        expect(currentMode()).toBe("dark");
        expect(savedMode()).toBe("dark");
        applyMode("light", false);
        expect(currentMode()).toBe("light");
        expect(root.attrs.has("data-mode")).toBe(false);
        expect(savedMode()).toBe("dark");
        vi.stubGlobal("localStorage", { getItem() { throw new Error("off"); }, setItem() { throw new Error("off"); } });
        expect(() => applyMode("dark", true)).not.toThrow();
        expect(savedMode()).toBeNull();
    });
});

describe("the script in <head> (before the first paint)", () => {
    const run = (saved: string | null, systemDark: boolean, storageBroken = false) => {
        const root = fakeRoot();
        const storage = storageBroken ? { getItem() { throw new Error("off"); } } : { getItem: (k: string) => (k === MODE_KEY ? saved : null) };
        const window = { matchMedia: (q: string) => ({ matches: q === "(prefers-color-scheme: dark)" && systemDark }) };
        new Function("window", "document", "localStorage", "matchMedia", MODE_BOOT_SCRIPT)(window, { documentElement: root.el }, storage, window.matchMedia);
        return root.attrs.get("data-mode") ?? "light";
    };

    it("follows the same rules as pickMode", () => {
        for (const saved of [null, "light", "dark", "bad"]) {
            for (const system of [false, true]) expect(run(saved, system)).toBe(pickMode(saved, system));
        }
    });

    it("blocked storage still follows the phone", () => {
        expect(run(null, true, true)).toBe("dark");
        expect(run(null, false, true)).toBe("light");
    });

    it("never throws without matchMedia", () => {
        const root = fakeRoot();
        expect(() => new Function("window", "document", "localStorage", MODE_BOOT_SCRIPT)({}, { documentElement: root.el }, { getItem: () => null })).not.toThrow();
        expect(root.attrs.has("data-mode")).toBe(false);
    });
});

describe("the dark colours (src/styles/dark-mode.css)", () => {
    const rules = CSS.replace(/\/\*[\s\S]*?\*\//g, "");
    const selectors = [...rules.matchAll(/([^{}]+)\{[^{}]*\}/g)].map((m) => m[1].trim()).filter((s) => !s.startsWith("@media"));

    it("changes nothing unless dark mode is on: every rule sits under html[data-mode=\"dark\"] (Classic stays the original)", () => {
        // Split a selector list on its top-level commas only (not the ones inside :is(...))
        const parts = (list: string) => {
            const out: string[] = [];
            let depth = 0, start = 0;
            for (let i = 0; i < list.length; i++) {
                if (list[i] === "(") depth++;
                else if (list[i] === ")") depth--;
                else if (list[i] === "," && depth === 0) { out.push(list.slice(start, i)); start = i + 1; }
            }
            return [...out, list.slice(start)].map((p) => p.trim());
        };
        const loose = selectors.filter((s) => !parts(s).every((part) => part.startsWith('html[data-mode="dark"]') || part.startsWith(".ct-mode-toggle")));
        expect(loose).toEqual([]);
    });

    it("has a dark set for every theme (Classic uses the base set)", () => {
        for (const key of THEME_KEYS.filter((k) => k !== "classic")) {
            expect(rules, key).toContain(`html[data-mode="dark"][data-theme="${key}"] {`);
        }
    });

    // WCAG contrast of the token pairs each theme draws text with
    const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
    const lum = (h: string) => {
        const [r, g, b] = hex(h).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const contrast = (a: string, b: string) => {
        const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
        return (x + 0.05) / (y + 0.05);
    };
    const block = (selector: string) => {
        const m = rules.match(new RegExp(selector.replace(/[[\]"]/g, "\\$&") + "\\s*\\{([^}]*)\\}"));
        return Object.fromEntries([...(m?.[1] ?? "").matchAll(/(--[\w-]+):\s*(#[0-9a-f]{6})/gi)].map((x) => [x[1], x[2].toLowerCase()]));
    };
    const base = block('html[data-mode="dark"]');
    const LIGHT_MAIN: Record<string, string> = { classic: "#fc7643" };

    for (const key of THEME_KEYS) {
        it(`${key}: text is readable (AA) in dark mode`, () => {
            const t = { "--main-color": LIGHT_MAIN[key] ?? "", ...base, ...(key === "classic" ? {} : block(`html[data-mode="dark"][data-theme="${key}"]`)) } as Record<string, string>;
            expect(contrast(t["--t-ink"], t["--t-bg"])).toBeGreaterThanOrEqual(7);
            expect(contrast(t["--t-ink"], t["--t-surface"])).toBeGreaterThanOrEqual(7);
            expect(contrast(t["--t-muted"], t["--t-surface"])).toBeGreaterThanOrEqual(4.5);
            expect(contrast(t["--t-header-ink"], t["--t-header-bg"])).toBeGreaterThanOrEqual(4.5);
            expect(contrast(t["--t-footer-ink"], t["--t-footer-bg"])).toBeGreaterThanOrEqual(4.5);
            // White on the theme's buttons. Classic keeps the store's own orange exactly as in light mode.
            if (key !== "classic" && t["--main-color"]) expect(contrast("#ffffff", t["--main-color"])).toBeGreaterThanOrEqual(4.5);
        });
    }
});

describe("wiring", () => {
    it("prints the head script and the store flag only when the store turned dark mode on", () => {
        const layout = src("src/layouts/Layout.astro");
        expect(layout).toContain('{darkMode && <script is:inline set:html={MODE_BOOT_SCRIPT}></script>}');
        expect(layout).toContain("...(darkMode ? { darkMode: true } : {})");
        expect(layout).toContain('const darkMode = !Astro.isPrerendered && Astro.locals.darkMode === true;');
        expect(src("src/middleware.ts")).toContain("context.locals.darkMode = settings.data?.storefront_dark_mode === true;");
        expect(src("src/themes/ThemeHead.astro")).toContain("MODE_BOOT_SCRIPT");
    });
});
