// Draws the menu panel on a page that was printed without it, for the phone tab bar (src/lib/category/menu-here.ts).
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import type { CategoryType } from "@/lib/types";
import type { SubcategoryDisplay } from "@/lib/category/menu-layout";
import MenuDrawer from "./MenuDrawer";
import "./menu.css";

export function drawMenu(categories: CategoryType[], subDisplay: SubcategoryDisplay): void {
  const place = document.body.appendChild(document.createElement("div"));
  // At once, so the panel is there (closed) to receive the open event and slides in like on the home page
  flushSync(() => createRoot(place).render(<MenuDrawer categories={categories} subDisplay={subDisplay} inPlace={false} />));
  place.getBoundingClientRect();
}
