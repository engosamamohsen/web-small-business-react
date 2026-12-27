import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import BookingWizard from "./BookingWizard";
import { t } from "@/lib/booking/strings";
import type { BookingCatalog } from "@/lib/booking/types";

// Step 3 (docs/whatsapp-booking-reminders.md): the customer's own WhatsApp reminder opt-in.
const base: BookingCatalog = {
    categories: [{ id: 1, name: "شعر" }],
    services: [{ id: 7, category_id: 1, name: "قص شعر", price: 150, sale_price: null, duration_minutes: 30, branch_ids: [1] }],
    settings: { slot_step_minutes: 30, max_days_ahead: 14, min_notice_minutes: 60, cancel_until_minutes: 120, auto_confirm: false, branches: [{ id: 1, name: "فرع المعادي" }] },
};

const render = (whatsapp_reminders?: boolean) =>
    renderToString(
        <BookingWizard
            catalog={{ ...base, settings: { ...base.settings, whatsapp_reminders } }}
            initialServiceIds={[7]}
            initialBranchId={1}
            initialDate={null}
            now="2026-12-22T08:00:00.000Z"
        />,
    );

describe("booking: WhatsApp reminder opt-in", () => {
    it("shows an unticked box with its Arabic label when the store sends reminders", () => {
        const html = render(true);
        const box = html.match(/<input[^>]*id="bk-remind"[^>]*>/)?.[0] ?? "";
        expect(box).toContain('type="checkbox"');
        expect(box).not.toMatch(/\schecked/);
        expect(html).toContain(t.reminderOptIn);
        expect(t.reminderOptIn).toBe("ذكّرني بموعدي على واتساب");
        expect(html).toContain('for="bk-remind"');
    });

    it("is not there when the store does not send reminders or the API is older", () => {
        for (const value of [false, undefined]) {
            const html = render(value);
            expect(html).not.toContain('id="bk-remind"');
            expect(html).not.toContain(t.reminderOptIn);
        }
    });
});
