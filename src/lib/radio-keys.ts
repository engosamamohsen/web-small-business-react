/**
 * Keyboard rules for our own role="radio" elements (address, payment method, stars), the same as native
 * radio buttons: Tab reaches the group once, arrows move and pick, Enter or Space picks.
 */
type KeyEventLike = { key: string; currentTarget: HTMLElement; preventDefault: () => void };

const NEXT = new Set(["ArrowDown", "ArrowRight"]);
const PREVIOUS = new Set(["ArrowUp", "ArrowLeft"]);

/** The index an arrow key moves to, or null for any other key. In RTL the left arrow goes to the next item. */
export function nextRadioIndex(key: string, index: number, count: number, rtl: boolean): number | null {
  if (count < 1) return null;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  const flip = rtl && (key === "ArrowLeft" || key === "ArrowRight");
  const step = NEXT.has(key) ? 1 : PREVIOUS.has(key) ? -1 : 0;
  if (!step) return null;
  return (index + (flip ? -step : step) + count) % count;
}

export function onRadioKeyDown(event: KeyEventLike): void {
  const current = event.currentTarget;
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    current.click();
    return;
  }
  const group = current.closest<HTMLElement>('[role="radiogroup"]');
  if (!group) return;
  const radios = Array.from(group.querySelectorAll<HTMLElement>('[role="radio"]'));
  const next = nextRadioIndex(event.key, radios.indexOf(current), radios.length, getComputedStyle(group).direction === "rtl");
  if (next === null) return;
  event.preventDefault();
  radios[next].focus();
  radios[next].click();
}

/** Only the picked item is a Tab stop; with nothing picked, the first one is. */
export function radioTabIndex(isSelected: boolean, isFirst: boolean, hasSelection: boolean): 0 | -1 {
  return isSelected || (!hasSelection && isFirst) ? 0 : -1;
}
