import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import BookingWizard from "./BookingWizard";
import type { BookingCatalog } from "@/lib/booking/types";

const catalog: BookingCatalog = {
    categories: [{ id: 1, name: "شعر" }],
    services: [{ id: 7, category_id: 1, name: "قص شعر", price: 150, sale_price: null, duration_minutes: 30, branch_ids: [1] }],
    settings: { slot_step_minutes: 30, max_days_ahead: 14, min_notice_minutes: 60, cancel_until_minutes: 120, auto_confirm: false, branches: [{ id: 1, name: "فرع المعادي" }] },
};

describe("booking confirm: the order line (T3)", () => {
    it("sits once right under the confirm button, with no checkbox added", () => {
        const html = renderToString(
            <BookingWizard catalog={catalog} initialServiceIds={[7]} initialBranchId={1} initialDate={null} now="2026-12-13T08:00:00.000Z" />,
        );
        expect(html.match(/data-policy-notice/g)).toHaveLength(1);
        expect(html).toContain('data-policy-notice="booking"');
        expect(html).toContain("بتأكيد حجزك، فإنك توافق على ");
        const confirm = html.indexOf('type="submit"');
        const notice = html.indexOf("data-policy-notice");
        expect(confirm).toBeGreaterThan(0);
        expect(notice).toBeGreaterThan(confirm);
        // nothing between the button's end and the line but the line itself
        expect(html.slice(html.indexOf("</button>", confirm), notice)).not.toMatch(/<input|<button/);
        expect(html).not.toMatch(/type="checkbox"[^>]*(terms|privacy)/i);
        expect(html).toContain('href="/terms"');
        expect(html).toContain('href="/privacy"');
    });
});
