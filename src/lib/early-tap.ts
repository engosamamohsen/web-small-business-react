/**
 * Buttons are drawn by the server before their code arrives (about 0.3 s on a good phone, a second on a slow one). A tap in
 * that gap used to be lost. Layout.astro prints EARLY_TAP_SCRIPT before the page: it remembers the tap and pulses the
 * button, and the button takes its own tap as soon as it works. Mark the button with data-early-tap and give it the ref.
 * A form's send button is held back too: without its code the browser would reload the page and lose what was typed.
 * Choices where only one counts (sizes, a group of radios) share a name, data-early-tap="size": the last one tapped wins.
 */

/** A tap older than this is dropped: the shopper has moved on. */
export const EARLY_TAP_MS = 10_000;

interface EarlyTaps {
    ready: WeakSet<Element>;
    waiting: Map<Element, { at: number; pulse?: { cancel(): void } }>;
}

export const EARLY_TAP_SCRIPT = `(function(){var t=window.__ctTaps={ready:new WeakSet(),waiting:new Map()};document.addEventListener("click",function(e){var b=e.target&&e.target.closest&&e.target.closest("[data-early-tap]");if(!b||b.disabled||t.ready.has(b))return;if(b.form&&b.type==="submit")e.preventDefault();if(t.waiting.has(b))return;var g=b.getAttribute("data-early-tap"),p;if(g)t.waiting.forEach(function(v,k){if(k.getAttribute("data-early-tap")===g){v.pulse&&v.pulse.cancel();t.waiting.delete(k)}});try{p=b.animate([{opacity:1},{opacity:.45},{opacity:1}],{duration:700,iterations:${EARLY_TAP_MS / 700}})}catch(x){}t.waiting.set(b,{at:Date.now(),pulse:p})},true)})();`;

/** The button works now: true when a tap was waiting for it. */
export function takeEarlyTap(button: Element, taps: EarlyTaps | undefined, now = Date.now()): boolean {
    if (!taps) return false;
    taps.ready.add(button);
    const tap = taps.waiting.get(button);
    taps.waiting.delete(button);
    tap?.pulse?.cancel();
    return Boolean(tap && now - tap.at < EARLY_TAP_MS);
}

/**
 * Ref for a button (or radio) with data-early-tap. React sets refs in page order while the buttons come alive, so no tap counts
 * twice, and a size picked early is applied before an early "Add to cart".
 */
export function earlyTapRef(button: HTMLElement | null): void {
    if (!button || !takeEarlyTap(button, (window as unknown as { __ctTaps?: EarlyTaps }).__ctTaps)) return;
    // After this render is finished, so the button's handler sees a page that is ready
    setTimeout(() => {
        if (!button.isConnected) return;
        // The browser already ticked the radio: untick it, or this click would change nothing and React would not hear of it
        if (button instanceof HTMLInputElement && button.type === "radio") button.checked = false;
        button.click();
    }, 0);
}
