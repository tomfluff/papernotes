import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useStore } from '@/app/store';
import { useSettings } from '@/app/settings';
import { Icon } from '@/app/icons';
import { toggleSelect } from '@/app/actions';
import { placeMenu } from '@/app/PaperMenu';
import { applyPageColors, commentAt, createView, drawLens, pdfView, setMarkerClick, showDocument, syncMarkers, V } from './viewerCore';
import { lens as lensControl, useLens } from './lens';
import { GROUPS, useOverflow, type Group } from './useOverflow';

function openFromPage(id: string) {
  toggleSelect(id, { scrollPdf: false, focusCard: true });
  if (useStore.getState().sheet === 'peek') useStore.setState({ sheet: 'half' });
}

const ZOOMS: [string, string][] = [
  ['page-width', 'Fit width'], ['page-fit', 'Whole page'], ['0.75', '75%'], ['1', '100%'], ['1.5', '150%'],
  ['2', '200%'], ['3', '300%'], ['4', '400%'], ['6', '600%'],
];

export function Viewer() {
  const doc = useStore((s) => s.doc);
  const pageMode = useSettings((s) => s.pageMode);
  const theme = useSettings((s) => s.theme);
  const lensOn = useLens((s) => s.on);
  const lensZoom = useSettings((s) => s.lensZoom);
  const lensShape = useSettings((s) => s.lensShape);
  const showNumbers = useSettings((s) => s.showNumbers);
  const setSettings = useSettings((s) => s.set);
  const containerRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const regionRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const moreRef = useRef<HTMLButtonElement>(null);
  const lensRef = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState<{ value: string; custom: string }>({ value: 'page-width', custom: '' });
  const [find, setFind] = useState('');
  const [findCount, setFindCount] = useState('');

  // The viewer itself: created once for this container, given the document, wired to the store.
  useEffect(() => {
    const { eventBus } = createView(containerRef.current!, innerRef.current!);
    setMarkerClick(openFromPage);
    const onPage = ({ pageNumber }: { pageNumber: number }) => setPage(pageNumber);
    const onScale = ({ scale, presetValue }: { scale: number; presetValue?: string }) => {
      const match = ZOOMS.find(([v]) => v === (presetValue || String(scale)));
      setZoom(match ? { value: match[0], custom: '' } : { value: 'custom', custom: `${Math.round(scale * 100)}%` });
    };
    const onFind = ({ matchesCount: m, state }: { matchesCount?: { current: number; total: number }; state?: number }) => {
      if (state === V.FindState?.NOT_FOUND) setFindCount('Not found');
      else if (m?.total) setFindCount(`${m.current} of ${m.total}`);
    };
    eventBus.on('pagechanging', onPage);
    eventBus.on('scalechanging', onScale);
    eventBus.on('updatefindmatchescount', onFind);
    eventBus.on('updatefindcontrolstate', onFind);
    const unsub = useStore.subscribe((s, prev) => { if (s.currentId !== prev.currentId || s.replies !== prev.replies) syncMarkers(); });
    return () => {
      eventBus.off('pagechanging', onPage);
      eventBus.off('scalechanging', onScale);
      eventBus.off('updatefindmatchescount', onFind);
      eventBus.off('updatefindcontrolstate', onFind);
      unsub();
    };
  }, []);

  useEffect(() => { showDocument(doc); }, [doc]);
  // After the theme or page mode changes, the CSS variables are in place on the next frame.
  useEffect(() => { requestAnimationFrame(applyPageColors); }, [pageMode, theme]);

  // Ctrl + wheel zooms the PDF only; Alt + wheel changes the lens power while the lens is on.
  useEffect(() => {
    const c = containerRef.current!;
    const wheel = (e: WheelEvent) => {
      const v = pdfView()?.viewer;
      if (!v) return;
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        v.updateScale({ steps: e.deltaY < 0 ? 1 : -1, origin: [e.clientX, e.clientY] });
      } else if (e.altKey && useLens.getState().on) {
        e.preventDefault();
        lensControl.zoomBy(e.deltaY < 0 ? 0.5 : -0.5);
      }
    };
    // Keep a preset zoom (fit width, whole page) true when the panel or window changes size.
    const ro = new ResizeObserver(() => {
      const v = pdfView()?.viewer;
      const s = v?.currentScaleValue;
      if (v && typeof s === 'string' && isNaN(+s) && useStore.getState().doc) v.currentScaleValue = s;
    });
    ro.observe(c);
    c.addEventListener('wheel', wheel, { passive: false });
    return () => { c.removeEventListener('wheel', wheel); ro.disconnect(); };
  }, []);

  // The lens follows the pointer and redraws when its power or shape changes.
  useEffect(() => {
    lensControl.redraw = () => {
      const p = useLens.getState().pointer;
      if (p && lensRef.current && regionRef.current) drawLens(p, lensRef.current, regionRef.current);
    };
    if (!lensOn && lensRef.current) lensRef.current.hidden = true;
    else lensControl.redraw();
  }, [lensOn, lensZoom, lensShape]);

  const viewer = () => pdfView()?.viewer;
  const runFind = (type: string, findPrevious = false, query = find) => {
    if (!query) setFindCount('');
    pdfView()?.eventBus.dispatch('find', {
      source: null, type, query, caseSensitive: false, entireWord: false, highlightAll: true, findPrevious, matchDiacritics: false,
    });
  };
  const numPages = doc?.numPages ?? 0;

  const { targets, buttonLabels, font } = useSettings();
  const { measuring, over } = useOverflow(barRef, `${targets} ${buttonLabels} ${font} ${numPages}`);

  const groups: Record<Group, ReactNode> = {
    pages: (
      <div key="pages" data-group="pages" className="group" role="group" aria-label="Pages">
        <button type="button" className="tb" aria-label="Previous page" title="Previous page" onClick={() => viewer()?.previousPage()}><Icon name="left" /></button>
        <label className="pagebox">
          Page
          <input
            type="number" min={1} max={numPages} value={page} inputMode="numeric"
            onChange={(e) => { const n = +e.target.value; setPage(n); if (n >= 1 && n <= numPages) viewer()!.currentPageNumber = n; }}
          />
          <span>of {numPages || '–'}</span>
        </label>
        <button type="button" className="tb" aria-label="Next page" title="Next page" onClick={() => viewer()?.nextPage()}><Icon name="right" /></button>
      </div>
    ),
    zoom: (
      <div key="zoom" data-group="zoom" className="group" role="group" aria-label="Zoom">
        <button type="button" className="tb" aria-label="Zoom out" title="Zoom out (−)" onClick={() => viewer()?.decreaseScale()}><Icon name="minus" /></button>
        <label className="visually-hidden" htmlFor="zoomSelect">Zoom</label>
        <select id="zoomSelect" value={zoom.value} onChange={(e) => { if (e.target.value !== 'custom') viewer()!.currentScaleValue = e.target.value; }}>
          {ZOOMS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          <option value="custom" hidden disabled>{zoom.custom || '–'}</option>
        </select>
        <button type="button" className="tb" aria-label="Zoom in" title="Zoom in (+)" onClick={() => viewer()?.increaseScale()}><Icon name="plus" /></button>
      </div>
    ),
    view: (
      <div key="view" data-group="view" className="group" role="group" aria-label="View">
        <button type="button" className="tb lens-btn" aria-pressed={lensOn} title="Magnifying lens follows the pointer (L)" onClick={() => lensControl.toggle()}>
          <Icon name="lens" /> <span className="lbl">Lens</span>
        </button>
        <button type="button" className="tb" aria-label={`${showNumbers ? 'Hide' : 'Show'} comment numbers`}
          title={`${showNumbers ? 'Hide' : 'Show'} the comment numbers on the pages (N)`} onClick={() => setSettings({ showNumbers: !showNumbers })}>
          <Icon name={showNumbers ? 'eye' : 'eye-off'} /> <span className="lbl">Numbers</span>
        </button>
      </div>
    ),
    lens: (lensOn || measuring) && (
      <div key="lens" data-group="lens" className="group lens-tools" role="group" aria-label="Lens">
        <button type="button" className="tb" aria-label="Less lens magnification" title="Less magnification ( [ or Alt+wheel )" onClick={() => lensControl.zoomBy(-0.5)}><Icon name="minus" /></button>
        <output className="lens-zoom" aria-live="polite">{lensZoom}×</output>
        <button type="button" className="tb" aria-label="More lens magnification" title="More magnification ( ] or Alt+wheel )" onClick={() => lensControl.zoomBy(0.5)}><Icon name="plus" /></button>
        <label className="visually-hidden" htmlFor="lensShapeNow">Lens shape</label>
        <select id="lensShapeNow" value={lensShape} onChange={(e) => setSettings({ lensShape: e.target.value as typeof lensShape })}>
          <option value="circle">Circle</option><option value="square">Square</option><option value="strip">Wide strip</option>
        </select>
      </div>
    ),
    find: (
      <form key="find" data-group="find" className="group find" role="search" aria-label="Find in PDF" onSubmit={(e) => { e.preventDefault(); runFind('again'); }}>
        <label className="visually-hidden" htmlFor="findInput">Find in PDF</label>
        <input
          id="findInput" type="search" placeholder="Find in PDF" autoComplete="off" value={find}
          onChange={(e) => { setFind(e.target.value); runFind('', false, e.target.value); }}
          onKeyDown={(e) => { if (e.key === 'Enter' && e.shiftKey) { e.preventDefault(); runFind('again', true); } }}
        />
        <span className="muted" aria-live="polite">{find ? findCount : ''}</span>
        <button type="button" className="tb" aria-label="Previous match" title="Previous match" onClick={() => runFind('again', true)}><Icon name="up" /></button>
        <button type="submit" className="tb" aria-label="Next match" title="Next match"><Icon name="down" /></button>
      </form>
    ),
  };
  const inMore = GROUPS.filter((g) => over.includes(g) && groups[g]);

  return (
    <section className="viewer-region" aria-label="PDF document">
      <div ref={barRef} className="toolbar" role="toolbar" aria-label="Pages, zoom and find">
        {GROUPS.filter((g) => !over.includes(g)).map((g) => groups[g])}
        {(measuring || inMore.length > 0) && (
          <div data-group="more">
            <button ref={moreRef} type="button" className="tb" popoverTarget="tool-menu" aria-label="More tools" title="More tools">
              <Icon name="menu" /> <span className="lbl">More</span>
            </button>
            <div id="tool-menu" popover="auto" className="popover tool-menu" role="group" aria-label="More tools"
              onBeforeToggle={(e) => { if (e.newState === 'open') placeMenu(moreRef.current!, e.currentTarget); }}>
              {inMore.map((g) => groups[g])}
            </div>
          </div>
        )}
      </div>
      <div className="viewer-wrap" ref={regionRef}>
        <div
          id="viewerContainer" ref={containerRef} tabIndex={0} aria-label="PDF pages"
          onClick={(e) => {
            if ((e.target as HTMLElement).closest('.cmark, a') || !getSelection()?.isCollapsed) return;
            const id = commentAt(e.clientX, e.clientY);
            if (id) openFromPage(id);
          }}
          onPointerMove={(e) => {
            e.currentTarget.classList.toggle('on-comment', !!commentAt(e.clientX, e.clientY));
            if (!useLens.getState().on) return;
            useLens.setState({ pointer: { clientX: e.clientX, clientY: e.clientY } });
            drawLens(e, lensRef.current!, regionRef.current!);
          }}
          onPointerLeave={() => { if (lensRef.current) lensRef.current.hidden = true; }}
        >
          <div ref={innerRef} className="pdfViewer" />
        </div>
        <div ref={lensRef} className="lens" hidden aria-hidden="true"><canvas /><canvas /></div>
      </div>
    </section>
  );
}
