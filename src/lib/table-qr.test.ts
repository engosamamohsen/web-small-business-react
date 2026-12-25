import { beforeEach, describe, expect, it, vi } from "vitest";
import { fetchHook } from "@/hooks/fetch-hook";
import { TABLE_COOKIE, askTableQr, readTable, tableLabel } from "./table-qr";

vi.mock("@/hooks/fetch-hook", () => ({ fetchHook: vi.fn() }));
const answers = vi.mocked(fetchHook);
const CODE = "3f2504e0-4f89-41d3-9a0c-0305e82c3301";
const API = "https://admin-shop.example/api/";

describe("table QR code", () => {
    beforeEach(() => answers.mockReset());

    it("opens the menu only when the server says the code works", async () => {
        answers.mockResolvedValue({ data: { status: true, active: true, table: "5" }, status: 200, ok: true });
        expect(await askTableQr(CODE, API)).toEqual({ state: "active", table: null });
        expect(answers).toHaveBeenCalledWith(expect.objectContaining({ url: `v1/table-qr/${CODE}`, baseUrl: API }));
    });

    it.each([
        ["the store is not ready", { data: { status: true, active: false }, status: 200, ok: true }],
        ["the server did not answer", { data: null, status: 0, ok: false }],
        ["the answer is not what we know", { data: "<html>", status: 200, ok: true }],
    ])("stays closed when %s", async (_, answer) => {
        answers.mockResolvedValue(answer);
        expect(await askTableQr(CODE, API)).toEqual({ state: "off" });
    });

    it("an unknown code is unknown, and a badly written one never reaches the server", async () => {
        answers.mockResolvedValue({ data: null, status: 404, ok: false });
        expect(await askTableQr(CODE, API)).toEqual({ state: "unknown" });
        answers.mockClear();
        for (const bad of [undefined, "", "5", "../product", `${CODE}/x`]) expect(await askTableQr(bad, API)).toEqual({ state: "unknown" });
        expect(answers).not.toHaveBeenCalled();
    });

    it("remembers the table only when the store takes orders from it", async () => {
        answers.mockResolvedValue({ data: { active: true, can_order: true, table: "5", service: 12 }, status: 200, ok: true });
        expect(await askTableQr(CODE, API)).toEqual({ state: "active", table: { code: CODE, name: "5", service: 12 } });
    });

    it("reads the table back, and ignores a cookie that is not ours", () => {
        const cookie = (value?: string) => ({ get: (key: string) => (key === TABLE_COOKIE && value ? { value } : undefined) }) as never;
        expect(readTable(cookie(JSON.stringify({ code: CODE, name: "5", service: 12 })))).toEqual({ code: CODE, name: "5", service: 12 });
        for (const bad of [undefined, "x", "null", '{"code":"5"}', "[]"]) expect(readTable(cookie(bad))).toBeNull();
        expect(readTable(cookie(JSON.stringify({ code: CODE, name: "5", service: 900 })))?.service).toBe(0);
    });

    it("names the table once", () => {
        expect([tableLabel("5"), tableLabel("طاولة 5"), tableLabel("Table 5"), tableLabel("")]).toEqual(["طاولة 5", "طاولة 5", "Table 5", "طاولتك"]);
    });
});
