/** Scrolls smoothly to a section, `top` px below the top edge (the sticky header). */
export const scrollToProducts = ({ elementId, top = 0 }: { elementId: string; top?: number }) => {
  const element = document.getElementById(elementId);
  if (!element) return;

  const elementPosition = element.getBoundingClientRect().top + window.scrollY;
  window.scrollTo({
    top: elementPosition - top,
    behavior: "smooth",
  });
};
