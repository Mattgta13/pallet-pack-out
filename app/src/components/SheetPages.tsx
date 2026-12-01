import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';

/** Letter page width at 96 px per inch. */
const PAGE_W = 8.5 * 96;

/**
 * The spec sheet pages as they print, scaled down to fit the column on screen.
 * Printing always uses full size (the print stylesheet resets the zoom).
 */
export function SheetPages({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => setScale(Math.min(1, el.clientWidth / PAGE_W));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={ref} className="sheets">
      <div className="sheets-zoom" style={{ zoom: scale }}>{children}</div>
    </div>
  );
}
