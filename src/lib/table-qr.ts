// Table QR codes (docs/table-qr.md): the server alone knows whether a code works right now.
import { fetchHook } from "@/hooks/fetch-hook";

/** Where a working code goes; the source shows in the store's reports. */
export const TABLE_MENU = "/?utm_source=table_qr&utm_medium=print";

/** `unknown`: no such code. `off`: a real table that can't be served now, or no clear answer. */
export type TableQrAnswer = "active" | "off" | "unknown";

const CODE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export async function askTableQr(code: string | undefined, baseUrl: string | undefined): Promise<TableQrAnswer> {
    if (!code || !CODE.test(code)) return "unknown";
    const answer = await fetchHook<{ active?: boolean }>({ url: `v1/table-qr/${code}`, baseUrl, timeoutMs: 8000 });
    if (answer.status === 404) return "unknown";
    return answer.ok && answer.data?.active === true ? "active" : "off";
}
