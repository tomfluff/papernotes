import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';

/** Toolbar groups in the order shown. */
export const GROUPS = ['pages', 'zoom', 'view', 'lens', 'find'] as const;
export type Group = (typeof GROUPS)[number];
/** Who keeps a place in the row first. Lens controls come last and always count, also while the lens is off:
    turning it on never moves another button. */
const PRIORITY: Group[] = ['zoom', 'pages', 'view', 'find', 'lens'];

/** Keeps the toolbar on one row: `over` holds the groups that do not fit. `key` names whatever changes the widths of
    the groups themselves; then they are all laid out once, before painting, and measured. */
export function useOverflow(bar: RefObject<HTMLElement | null>, key: string): { measuring: boolean; over: string[] } {
  const [over, setOver] = useState<string | null>(null); // null: measuring; a string so equal results do not re-render
  const widths = useRef<Record<string, number>>({});

  const fit = () => {
    const el = bar.current!, css = getComputedStyle(el), gap = parseFloat(css.columnGap);
    const cost = (g: string) => (widths.current[g] ? widths.current[g]! + gap : 0);
    let left = el.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight) + gap;
    if (PRIORITY.reduce((sum, g) => sum + cost(g), 0) > left) left -= cost('more');
    setOver(PRIORITY.filter((g) => { const out = cost(g) > left; if (!out) left -= cost(g); return out; }).join(' '));
  };

  useLayoutEffect(() => {
    if (over !== null) return;
    widths.current = Object.fromEntries([...bar.current!.children].map((el) => [(el as HTMLElement).dataset.group!, Math.ceil(el.getBoundingClientRect().width)]));
    fit();
  }, [over]);

  // Settings reach the CSS after this render, so measure on the next frame; fonts can arrive later still.
  useEffect(() => {
    const measure = () => setOver(null);
    const frame = requestAnimationFrame(measure);
    document.fonts.addEventListener('loadingdone', measure);
    return () => { cancelAnimationFrame(frame); document.fonts.removeEventListener('loadingdone', measure); };
  }, [key]);

  useEffect(() => {
    const ro = new ResizeObserver(fit);
    ro.observe(bar.current!);
    return () => ro.disconnect();
  }, []);

  return { measuring: over === null, over: over ? over.split(' ') : [] };
}
