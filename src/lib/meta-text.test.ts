import { describe, expect, it } from "vitest";
import { LONG_TITLE_MAX, TITLE_MAX, clampDescription, productMetaDescription, productMetaTitle, shortenTitle } from "./meta-text";

const ROKA = "ROKA’S KITCHEN";
const EMAND = "Emand Construction";

describe("product page title", () => {
    it("adds the store's name to a short product name (rokas)", () => {
        expect(productMetaTitle("كيلو فلفل", ROKA)).toBe("كيلو فلفل | ROKA’S KITCHEN");
        expect(productMetaTitle("3 قطع شيش طاووق + أرز + سلطة", ROKA)).toBe("3 قطع شيش طاووق + أرز + سلطة | ROKA’S KITCHEN");
    });

    it("keeps a name that fits but leaves no room for the store", () => {
        const name = "مفتاح ستارة شنايدر ميلوز مفرد، 10 أمبير، أبيض"; // 45 characters
        expect(productMetaTitle(name, EMAND)).toBe(name);
    });

    it("shortens a long name to 65 characters, keeping what it is and the part that tells variants apart", () => {
        const names = [
            "ماسورة كهرباء بيت الهندسة UPVC، رأس و ذيل قطر داخلي 150.6 مم، قطر خارجي 160 مم، رمادي - 6 متر بالجوان",
            "لفة خرطوم مقاوم للحريق بيت الهندسة بولي ايثلين، قطر داخلي 11.7 مم، قطر خارجي 16 مم، طول اللفة 50 متر، برتقالى",
            "كشاف واجهه ستورم ليد، 500 وات، بولي كاربونيت، إضاءات مختلفة - ضمان 60 شهر - اللون - وورم",
            "قاطع تيار كهرباء كيون ثلاثي، 6 كيلو، MCB - شدة التيار - 63 أمبير",
        ];
        for (const name of names) {
            const title = productMetaTitle(name, EMAND);
            expect(title.length).toBeLessThanOrEqual(LONG_TITLE_MAX);
            expect(title.startsWith(name.split("،")[0])).toBe(true);
            expect(title).not.toMatch(/[\s،,\-|(]$/u);
        }
        expect(productMetaTitle(names[0], EMAND)).toBe("ماسورة كهرباء بيت الهندسة UPVC، قطر خارجي 160 مم - 6 متر بالجوان");
        expect(productMetaTitle(names[2], EMAND)).toBe("كشاف واجهه ستورم ليد، 500 وات، بولي كاربونيت - ضمان 60 شهر - وورم");
        expect(productMetaTitle(names[3], EMAND)).toBe("قاطع تيار كهرباء كيون ثلاثي، 6 كيلو، MCB - شدة التيار - 63 أمبير");
    });

    it("keeps the numbers that tell variants apart (amps, breaking capacity, diameter)", () => {
        const a = productMetaTitle("قاطع تيار كهربائي منيتشر (MCB) هاجر أحادي، 10 كيلو - شدة التيار - 20 أمبير", EMAND);
        const b = productMetaTitle("قاطع تيار كهربائي منيتشر (MCB) هاجر أحادي، 6 كيلو - شدة التيار - 20 أمبير", EMAND);
        expect(a).toBe("قاطع تيار كهربائي منيتشر (MCB) هاجر أحادي، 10 كيلو - 20 أمبير");
        expect(b).not.toBe(a);
        const pipe = productMetaTitle("جلبة كهرباء نهاية UPVC بيت الهندسة بالجوان، رمادي - القطر - 250 مم", EMAND);
        expect(pipe).toContain("250 مم");
        expect(pipe.length).toBeLessThanOrEqual(LONG_TITLE_MAX);
    });

    it("cuts a long name with no separator at a whole word", () => {
        const name = "حوض فوق سطح افقى دائرى روكا بولا مقاس اثنين واربعين في اثنين واربعين سنتيمتر ابيض لامع";
        const title = shortenTitle(name);
        expect(title.length).toBeLessThanOrEqual(TITLE_MAX);
        expect(name.length).toBeGreaterThan(TITLE_MAX);
        expect(name.startsWith(title)).toBe(true);
        expect(name[title.length]).toBe(" ");
    });

    it("works without a store name or a product name", () => {
        expect(productMetaTitle("كيلو ممبار", null)).toBe("كيلو ممبار");
        expect(productMetaTitle(null, ROKA)).toBe("تفاصيل المنتج | ROKA’S KITCHEN");
        expect(productMetaTitle(undefined, undefined)).toBe("تفاصيل المنتج");
    });
});

describe("product page description", () => {
    const base = { storeName: EMAND, categoryName: "شيبورد", food: false };

    it("passes a clean description on unchanged (rokas, emandbuild specs)", () => {
        const roka = "محشي باذنجان بيتي من روكا كيتشن في حدائق القبة. اطلبه جاهز للطهي في البيت أو مطهي وجاهز للتقديم.";
        expect(productMetaDescription({ description: roka, name: "محشي باذنجان", storeName: ROKA, food: true })).toBe(roka);
        const html = "<p>كيلو ممبار بيتي من روكا كيتشن في حدائق القبة.</p><p>اختاره جاهز للطهي والتحمير في البيت، أو مطهي وجاهز للأكل.</p>";
        expect(productMetaDescription({ description: html, name: "كيلو ممبار", storeName: ROKA, food: true })).toBe(
            "كيلو ممبار بيتي من روكا كيتشن في حدائق القبة. اختاره جاهز للطهي والتحمير في البيت، أو مطهي وجاهز للأكل.",
        );
    });

    it("removes emoji, a leading heading and bullets", () => {
        const text =
            "⭐ المميزات الأساسية: • 🏗️ جودة كناوف الألمانية — يتميز بتصنيع هندسي دقيق يضمن المتانة العالية. • 📏 مقاس 60×60 سم";
        expect(productMetaDescription({ ...base, description: text, name: "باب كشف كناوف 60*60 سم" })).toBe(
            "جودة كناوف الألمانية — يتميز بتصنيع هندسي دقيق يضمن المتانة العالية. مقاس 60×60 سم",
        );
        const specs = "قاطع تيار ABB ثنائي.\r\n\r\nالمواصفات:\r\n• الماركة: ABB\r\n• كود المنتج: 2CDS272001R0064\r\n• شدة التيار: 6 أمبير";
        expect(productMetaDescription({ ...base, description: specs, name: "قاطع تيار ABB ثنائي" })).toBe(
            "قاطع تيار ABB ثنائي. المواصفات: الماركة: ABB، كود المنتج: 2CDS272001R0064، شدة التيار: 6 أمبير",
        );
    });

    it("removes the longer heading emandbuild.com uses too", () => {
        const text = "⭐ المميزات والمواصفات الأساسية: ⚡ لوحة كهرباء هاجر Golf للتوزيع الكهربائي الخارجي — مصممة لتوفير توزيع آمن ومنظم للطاقة.";
        expect(productMetaDescription({ ...base, description: text, name: "لوحة كهرباء هاجر Golf" })).toBe(
            "لوحة كهرباء هاجر Golf للتوزيع الكهربائي الخارجي — مصممة لتوفير توزيع آمن ومنظم للطاقة.",
        );
        expect(productMetaDescription({ ...base, description: "المواصفات والمميزات الأساسية: مسطرة تراك صن لايت 3 متر من الألومنيوم بلون أسود مطفي.", name: "مسطرة تراك" })).toBe(
            "مسطرة تراك صن لايت 3 متر من الألومنيوم بلون أسود مطفي.",
        );
    });

    it("writes a short factual sentence when the text only repeats the name", () => {
        const name = "بديل الشيبورد 122×280 سم - كود 949";
        expect(productMetaDescription({ ...base, description: `${name} — متوفر لدى ${EMAND}.`, name })).toBe(
            `${name} من ${EMAND} في قسم شيبورد. تسوّق أونلاين واطلب بسهولة.`,
        );
        expect(productMetaDescription({ ...base, description: "", name, categoryName: null })).toBe(
            `${name} من ${EMAND}. تسوّق أونلاين واطلب بسهولة.`,
        );
        expect(productMetaDescription({ description: null, name: "كيلو كرنب", storeName: ROKA, categoryName: "المحاشي", food: true })).toBe(
            "كيلو كرنب من ROKA’S KITCHEN، من قسم المحاشي. اطلبه أونلاين بسهولة.",
        );
    });

    it("keeps the old fallback when there is neither text nor name", () => {
        expect(productMetaDescription({ description: null, name: null, storeName: ROKA, food: true })).toBe("عرض تفاصيل ومواصفات المنتج");
    });

    it("still fits search results after the page clamps it", () => {
        const long = "عازل أسطح سايبس. ".repeat(20);
        expect(clampDescription(productMetaDescription({ ...base, description: long, name: "عازل" })).length).toBeLessThanOrEqual(155);
    });
});
