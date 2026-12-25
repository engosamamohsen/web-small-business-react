// The service picker of the Glow and Barber home pages: category tabs, the running total, and (Glow) the
// chosen service's photo in the opening. The form works without it: it is a plain GET form to /book.
import { t } from "@/lib/booking/strings";
import { formatDuration, formatMoney } from "@/lib/booking/totals";

export function initServicePicker(): void {
    const form = document.querySelector<HTMLFormElement>("[data-sp]");
    if (!form || form.dataset.ready) return;
    form.dataset.ready = "1";
    const boxes = Array.from(form.querySelectorAll<HTMLInputElement>('input[name="service"]'));
    const groups = Array.from(form.querySelectorAll<HTMLElement>("[data-sp-group]"));
    const tabs = Array.from(form.querySelectorAll<HTMLButtonElement>("[data-sp-tab]"));
    const sum = form.querySelector<HTMLElement>("[data-sp-sum]")!;
    const bar = form.querySelector<HTMLElement>("[data-sp-bar]")!;
    const stage = document.querySelector<HTMLElement>("[data-sp-stage]");
    const empty = sum.textContent ?? "";

    const open = (index: number) => {
        groups.forEach((g, i) => (g.hidden = i !== index));
        tabs.forEach((b, i) => b.setAttribute("aria-pressed", String(i === index)));
    };

    const total = () => {
        const chosen = boxes.filter((b) => b.checked);
        const add = (key: "price" | "minutes") => chosen.reduce((n, b) => n + (Number(b.dataset[key]) || 0), 0);
        bar.toggleAttribute("data-on", chosen.length > 0);
        if (!chosen.length) {
            sum.textContent = empty;
            return;
        }
        const price = document.createElement("strong");
        price.textContent = formatMoney(Math.round(add("price") * 100) / 100);
        const rest = document.createElement("span");
        rest.textContent = `${t.servicesCount(chosen.length)}، ${formatDuration(add("minutes"))}`;
        sum.replaceChildren(price, rest);
    };

    // The photo of the service just ticked covers the opening photo; with nothing ticked the opening photo is back.
    let shown = "";
    const show = (src: string) => {
        if (!stage || src === shown) return;
        shown = src;
        const old = Array.from(stage.querySelectorAll<HTMLElement>("[data-sp-swap]"));
        const leave = () => old.forEach((el) => { el.removeAttribute("data-on"); setTimeout(() => el.remove(), 500); });
        if (!src) return leave();
        const img = new Image();
        img.alt = "";
        img.dataset.spSwap = "";
        img.onload = () => {
            if (shown !== src) return img.remove();
            void img.offsetWidth;
            img.setAttribute("data-on", "");
            leave();
        };
        img.onerror = () => img.remove();
        stage.append(img);
        img.src = src;
    };

    if (tabs.length) {
        form.classList.add("has-tabs");
        form.querySelector<HTMLElement>("[data-sp-tabs]")!.hidden = false;
        tabs.forEach((b, i) => b.addEventListener("click", () => open(i)));
        open(0);
    }
    form.addEventListener("change", (e) => {
        total();
        const box = e.target as HTMLInputElement;
        const last = box.checked ? box : boxes.filter((b) => b.checked && b.dataset.photo).pop();
        if (!boxes.some((b) => b.checked)) show("");
        else if (last?.dataset.photo) show(last.dataset.photo);
    });
    // Back from /book: the browser may restore the ticks after this runs
    window.addEventListener("pageshow", total);
    total();
}
