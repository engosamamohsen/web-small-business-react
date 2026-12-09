// ─── IndexNow key file (SG1, docs/seo-growth-plan.md in the Laravel repo) ───────────────────────────────────
//
// IndexNow (Bing, Yandex and the other participating engines) checks https://{host}/{key}.txt on every host we
// notify about. One platform key is set in the storefront's server .env as INDEXNOW_KEY (the same value as the
// Laravel INDEXNOW_KEY). Every store host (subdomain or live custom domain) answers that one path with the key;
// every other *.txt answers 404. No key configured → always 404.

const KEY_PATTERN = /^[A-Za-z0-9-]{8,128}$/;

/** The configured key, or null when missing/invalid. */
export function indexNowKey(env: Record<string, string | undefined> | undefined = typeof process !== "undefined" ? process.env : undefined): string | null {
    const key = (env?.INDEXNOW_KEY ?? "").trim();
    return KEY_PATTERN.test(key) ? key : null;
}

/** The body for /{requested}.txt, or null for 404. */
export function indexNowKeyFile(requested: string | undefined, key: string | null): string | null {
    if (!key || !requested) return null;
    return requested === key ? key : null;
}
