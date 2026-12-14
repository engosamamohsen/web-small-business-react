import { describe, expect, it, vi } from "vitest";
import { siteVerificationBody, siteVerificationFile, siteVerificationFileName } from "./site-verification";

const API = "https://admin-emand.cashierthru.com/api/";
const NAME = "google1a2b3c4d5e6f7a8b.html";

describe("siteVerificationFileName", () => {
    it("accepts only Google's file names", () => {
        expect(siteVerificationFileName("google1a2b3c4d5e6f7a8b")).toBe(NAME);
        for (const bad of [undefined, "", "index", "google", "google12", "Google1a2b3c4d5e6f7a8b", "google1a2b3c4d../x", "googl1a2b3c4d5e6f7a8b"]) {
            expect(siteVerificationFileName(bad)).toBeNull();
        }
    });
});

describe("siteVerificationFile", () => {
    const answer = (status: number, body: string) => vi.fn(async () => new Response(body, { status }));

    it("serves exactly Google's line when the store has the file", async () => {
        const fetchImpl = answer(200, `${siteVerificationBody(NAME)}\n`);
        expect(await siteVerificationFile({ apiBase: API, name: NAME, fetchImpl })).toBe(`google-site-verification: ${NAME}`);
        expect(fetchImpl).toHaveBeenCalledWith(`${API}v1/site-verification?file=${NAME}`, expect.anything());
    });

    it("is a 404 for an unknown file, an error or anything else in the answer", async () => {
        expect(await siteVerificationFile({ apiBase: API, name: NAME, fetchImpl: answer(404, "Not found") })).toBeNull();
        expect(await siteVerificationFile({ apiBase: API, name: NAME, fetchImpl: answer(500, "") })).toBeNull();
        expect(await siteVerificationFile({ apiBase: API, name: NAME, fetchImpl: answer(200, "<script>x</script>") })).toBeNull();
        const failing = vi.fn(async () => { throw new Error("down"); });
        expect(await siteVerificationFile({ apiBase: API, name: NAME, fetchImpl: failing as unknown as typeof fetch })).toBeNull();
    });
});
