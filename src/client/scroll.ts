/**
 * Scroll state on <html> for CSS (global.css): `data-scrolled` while the
 * page is scrolled under the top app bar, and `data-scroll="down"` while
 * scrolling down, which shrinks the phone FAB to its icon. Scrolling up or
 * reaching the top clears it.
 */

/** Pixels of movement that count as a direction change, so jitter doesn't flip it. */
const SLACK = 8;

let last = 0;

function update(): void {
  const root = document.documentElement;
  const y = Math.max(0, scrollY);
  root.toggleAttribute("data-scrolled", y > 0);
  if (y === 0) delete root.dataset.scroll;
  else if (y - last > SLACK) root.dataset.scroll = "down";
  else if (last - y > SLACK) delete root.dataset.scroll;
  else return;
  last = y;
}

export function startScroll(): void {
  addEventListener("scroll", update, { passive: true });
  // A page swap replaces <html>'s attributes; set them for the new page.
  document.addEventListener("astro:page-load", () => {
    last = Math.max(0, scrollY);
    delete document.documentElement.dataset.scroll;
    update();
  });
}
