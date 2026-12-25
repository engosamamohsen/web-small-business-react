import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import ListFilters from "@/components/Themed/ListFilters";
import ProductFilters from "./ProductFilters";

vi.mock("@/components/Themed/themed.css", () => ({}));

const brands = [{ id: 7, name: "Toshiba" }, { id: 9, name: "Carrier" }];

describe("brand filter above the products", () => {
    for (const [name, Filters] of [["Classic", ProductFilters], ["themes", ListFilters]] as const) {
        it(`${name}: offers the brands and keeps the chosen one`, () => {
            const html = renderToStaticMarkup(<Filters brands={brands} filters={{ brand: "9" }} total={3} />);
            expect(html).toContain('id="filter-brand"');
            expect(html).toMatch(/<option value="9" selected="">Carrier<\/option>/);
        });

        it(`${name}: no brands (or an older API) = no brand filter`, () => {
            expect(renderToStaticMarkup(<Filters total={3} />)).not.toContain("filter-brand");
        });
    }
});
