import { useLayoutEffect, useState, type RefObject } from 'react';

/**
 * Makes the text in a box as big as it can be before something is cut off, so a short list reads well from
 * the sofa and a long one still fits. `sizes` are in em, the biggest first. Null leaves the text alone.
 * Returns how many pages a box with columns needs when not even the smallest size is small enough.
 */
export function useBiggestText(box: RefObject<HTMLElement | null>, sizes: readonly number[] | null, what: unknown): number {
  const [pages, setPages] = useState(1);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || !sizes) return;
    const fit = () => {
      for (const size of sizes) {
        el.style.fontSize = `${size}em`;
        if (el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1) { setPages(1); return; }
      }
      const gap = parseFloat(getComputedStyle(el).columnGap) || 0;
      setPages(Math.max(1, Math.ceil((el.scrollWidth + gap) / (el.clientWidth + gap) - 0.02)));
    };
    fit();
    // The size of the box around it does not depend on the text.
    const watch = new ResizeObserver(fit);
    watch.observe(el.parentElement!);
    void document.fonts?.ready.then(fit);
    return () => watch.disconnect();
  }, [box, sizes, what]);
  return pages;
}
