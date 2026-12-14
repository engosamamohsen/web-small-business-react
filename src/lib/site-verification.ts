// ─── Google Search Console "HTML file" (docs/site-verification-file.md in the Laravel repo) ─────────────────
//
// Google checks https://{store address}/google….html for one line: "google-site-verification: google….html".
// The super admin adds the file on the store's page; the store API answers GET v1/site-verification?file= with
// that line, or 404. This route only passes a well-formed name through and the line back, nothing else.

const FILE_PATTERN = /^google[a-z0-9]{6,64}\.html$/;

/** The requested file name (path segment + ".html"), or null when it can't be Google's file. */
export function siteVerificationFileName(segment: string | undefined): string | null {
    if (!segment) return null;
    const name = `${segment}.html`;
    return FILE_PATTERN.test(name) ? name : null;
}

/** The exact body Google expects for this file. */
export function siteVerificationBody(name: string): string {
    return `google-site-verification: ${name}`;
}

export interface SiteVerificationRequest {
    apiBase: string;
    name: string;
    fetchImpl?: typeof fetch;
    timeoutMs?: number;
}

/** The body to serve, or null for 404 (unknown file, API error or an unexpected answer). */
export async function siteVerificationFile(req: SiteVerificationRequest): Promise<string | null> {
    const doFetch = req.fetchImpl ?? fetch;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), req.timeoutMs ?? 8000);
    try {
        const res = await doFetch(`${req.apiBase}v1/site-verification?file=${encodeURIComponent(req.name)}`, {
            headers: { Accept: "text/html" },
            signal: controller.signal,
        });
        if (!res.ok) return null;
        const body = (await res.text()).trim();
        const expected = siteVerificationBody(req.name);
        return body === expected ? expected : null;
    } catch {
        return null;
    } finally {
        clearTimeout(timer);
    }
}
