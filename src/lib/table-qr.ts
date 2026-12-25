// Table QR codes (docs/table-qr.md): the server alone knows whether a code works right now.
import type { AstroCookies } from "astro";
import { fetchHook } from "@/hooks/fetch-hook";

/** Where a working code goes; the source shows in the store's reports. */
export const TABLE_MENU = "/?utm_source=table_qr&utm_medium=print";

/** The table this browser sits at, for one visit: the cart then sends its order to the cashier. */
export const TABLE_COOKIE = "ct_table";
export const TABLE_HOURS = 4;
/** /table/leave: forget the table and order as usual. */
export const LEAVE_TABLE = "leave";

export interface StoreTable {
    code: string;
    name: string;
    /** Percent added to a table bill, as the cashier does. */
    service: number;
}

/**
 * `unknown`: no such code. `off`: a real table that can't be served now, or no clear answer. `active`: opens the menu,
 * and `table` is set only when the store also takes orders from it.
 */
export type TableQrAnswer = { state: "active"; table: StoreTable | null } | { state: "off" | "unknown" };

const CODE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export async function askTableQr(code: string | undefined, baseUrl: string | undefined): Promise<TableQrAnswer> {
    if (!code || !CODE.test(code)) return { state: "unknown" };
    const answer = await fetchHook<{ active?: boolean; can_order?: boolean; table?: string; service?: number }>({
        url: `v1/table-qr/${code}`,
        baseUrl,
        timeoutMs: 8000,
    });
    if (answer.status === 404) return { state: "unknown" };
    if (!answer.ok || answer.data?.active !== true) return { state: "off" };
    const { can_order, table, service } = answer.data;
    return { state: "active", table: can_order === true ? { code, name: String(table ?? ""), service: rate(service) } : null };
}

const rate = (value: unknown): number => {
    const n = Number(value);
    return Number.isFinite(n) && n > 0 && n <= 100 ? n : 0;
};

/** The table in the cookie, or null. The code is checked again by the server when the order arrives. */
export function readTable(cookies: Pick<AstroCookies, "get">): StoreTable | null {
    try {
        const saved = JSON.parse(cookies.get(TABLE_COOKIE)?.value ?? "null");
        if (!saved || !CODE.test(saved.code)) return null;
        return { code: saved.code, name: String(saved.name ?? "").slice(0, 60), service: rate(saved.service) };
    } catch {
        return null;
    }
}

/** "طاولة 5" for a table named "5"; a name that already says it stays as it is. */
export function tableLabel(name: string): string {
    const n = name.trim();
    if (!n) return "طاولتك";
    return /طاول|ترابيز|table/i.test(n) ? n : `طاولة ${n}`;
}
