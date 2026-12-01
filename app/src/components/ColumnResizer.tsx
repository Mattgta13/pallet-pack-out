import { useEffect, useRef, useState } from 'react';

const KEY = 'ppo.inputWidth.v1';
export const INPUT_W_DEFAULT = 400;
const MIN = 300;
/** Always leave this much room for the spec sheet. */
const SHEET_MIN = 360;

const clamp = (w: number) => Math.round(Math.max(MIN, Math.min(w, window.innerWidth - SHEET_MIN)));

/** Width of the input column, remembered in this browser. */
export function useInputWidth() {
  const [w, setW] = useState(() => {
    try { const v = Number(localStorage.getItem(KEY)); return v > 0 ? v : INPUT_W_DEFAULT; } catch { return INPUT_W_DEFAULT; }
  });
  useEffect(() => {
    try { localStorage.setItem(KEY, String(w)); } catch { /* ignore */ }
  }, [w]);
  // Keep it on screen when the window shrinks.
  useEffect(() => {
    const fit = () => setW((cur) => clamp(cur));
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);
  return [w, (v: number) => setW(clamp(v))] as const;
}

/** Drag handle between the input column and the spec sheet. Double-click resets it. */
export function ColumnResizer({ width, onWidth }: { width: number; onWidth: (w: number) => void }) {
  const drag = useRef<{ x: number; w: number } | null>(null);
  const [active, setActive] = useState(false);
  return (
    <div
      className={active ? 'col-resizer active' : 'col-resizer'}
      role="separator"
      aria-orientation="vertical"
      aria-label="Drag to resize the input fields"
      aria-valuenow={width}
      tabIndex={0}
      title="Drag to resize · double-click to reset"
      onPointerDown={(e) => {
        drag.current = { x: e.clientX, w: width };
        setActive(true);
        e.currentTarget.setPointerCapture(e.pointerId);
        e.preventDefault();
      }}
      onPointerMove={(e) => {
        if (drag.current) onWidth(drag.current.w + e.clientX - drag.current.x);
      }}
      onPointerUp={() => { drag.current = null; setActive(false); }}
      onPointerCancel={() => { drag.current = null; setActive(false); }}
      onDoubleClick={() => onWidth(INPUT_W_DEFAULT)}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') onWidth(width - 20);
        else if (e.key === 'ArrowRight') onWidth(width + 20);
        else return;
        e.preventDefault();
      }}
    >
      <span className="grip" />
    </div>
  );
}
