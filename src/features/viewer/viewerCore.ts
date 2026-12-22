// The PDF.js page viewer, the comment markers drawn on its pages, and the lens.
// PDF.js owns the page DOM, so markers are plain DOM inside each page, not React.
import { pdfjsAsset, pdfjsLib, type PDFDocumentProxy } from '@/features/pdf/pdf';
import { hexColour, type PdfComment } from '@/features/pdf/comments';
import { replyOf, state } from '@/app/store';
import { inkOn, settingsNow } from '@/app/settings';

// pdf_viewer.mjs reads the library from this global when it loads.
(globalThis as { pdfjsLib?: unknown }).pdfjsLib = pdfjsLib;
export const V = await import('pdfjs-dist/web/pdf_viewer.mjs');

export type PdfView = {
  container: HTMLDivElement;
  viewer: InstanceType<typeof V.PDFViewer>;
  eventBus: InstanceType<typeof V.EventBus>;
  linkService: InstanceType<typeof V.PDFLinkService>;
};
let view: PdfView | null = null;
export const pdfView = () => view;

/** One viewer per container element; a second call for the same element (React StrictMode) reuses it. */
export function createView(container: HTMLDivElement, inner: HTMLDivElement): PdfView {
  if (view?.container === container) return view;
  const eventBus = new V.EventBus();
  const linkService = new V.PDFLinkService({ eventBus });
  const findController = new V.PDFFindController({ eventBus, linkService });
  const viewer = new V.PDFViewer({
    container, viewer: inner, eventBus, linkService, findController,
    annotationMode: pdfjsLib.AnnotationMode.ENABLE, textLayerMode: 1, supportsPinchToZoom: true,
    imageResourcesPath: pdfjsAsset('images/'),
  });
  linkService.setViewer(viewer);
  eventBus.on('pagesinit', () => { if (!viewer.currentScaleValue || viewer.currentScaleValue === 'auto') viewer.currentScaleValue = 'page-width'; });
  eventBus.on('pagerendered', ({ source }: { source: PageView }) => drawMarkers(source));
  view = { container, viewer, eventBus, linkService };
  appliedPageColors = 'null'; // a new viewer starts with the PDF's own colours
  return view;
}

export function showDocument(doc: PDFDocumentProxy | null) {
  if (!view) return;
  view.viewer.setDocument(doc as PDFDocumentProxy);
  view.linkService.setDocument(doc);
}

/** "Use theme colours" re-renders the pages with PDF.js's high-contrast page colours. */
let appliedPageColors = 'null';
export function applyPageColors() {
  if (!view) return;
  const cs = getComputedStyle(document.documentElement);
  const want = settingsNow().pageMode === 'theme'
    ? { background: cs.getPropertyValue('--page-bg').trim() || cs.getPropertyValue('--surface').trim(), foreground: cs.getPropertyValue('--ink').trim() }
    : null;
  const key = JSON.stringify(want);
  if (key === appliedPageColors) return;
  appliedPageColors = key;
  const { viewer, eventBus } = view;
  (viewer as unknown as { pageColors: unknown }).pageColors = want;
  const doc = state().doc;
  if (!doc) return;
  const { currentPageNumber: page, currentScaleValue: scale } = viewer;
  viewer.setDocument(doc);
  eventBus.on('pagesinit', () => { viewer.currentScaleValue = scale; viewer.currentPageNumber = page; }, { once: true });
}

export function scrollToComment(c: PdfComment) {
  view?.viewer.scrollPageIntoView({
    pageNumber: c.page,
    destArray: [null, { name: 'XYZ' }, Math.max(c.view[0], c.region[0] - 48), c.region[3] + 72, null],
    allowNegativeOffset: true,
  });
}

/* ---------------- markers ---------------- */
interface PageView { id: number; div: HTMLDivElement }
let onMarkerClick: (id: string) => void = () => {};
export const setMarkerClick = (fn: (id: string) => void) => { onMarkerClick = fn; };

const pct = (c: PdfComment, x: number, y: number) => {
  const [x0, y0, x1, y1] = c.view;
  return { left: `${((x - x0) / (x1 - x0)) * 100}%`, top: `${((y1 - y) / (y1 - y0)) * 100}%` };
};

function drawMarkers(pageView: PageView) {
  const p = pageView.id;
  const { all, list, replies } = state();
  let layer = pageView.div.querySelector<HTMLDivElement>(':scope > .commentLayer');
  if (!layer) {
    layer = document.createElement('div');
    layer.className = 'commentLayer';
    pageView.div.append(layer);
  }
  layer.replaceChildren();
  for (const c of all) {
    if (c.page !== p || c.inReplyTo) continue;
    for (const b of c.boxes) {
      const tl = pct(c, b[0] - 2, b[3] + 2), br = pct(c, b[2] + 2, b[1] - 2);
      const box = document.createElement('div');
      box.className = 'cbox';
      box.dataset.id = c.linkedTo || c.id;
      box.style.cssText = `left:${tl.left};top:${tl.top};width:calc(${br.left} - ${tl.left});height:calc(${br.top} - ${tl.top})`;
      layer.append(box);
    }
  }
  for (const c of list) {
    if (c.page !== p) continue;
    const anchor = c.type === 'Text' || !c.boxes.length
      ? pct(c, (c.rect[0] + c.rect[2]) / 2, (c.rect[1] + c.rect[3]) / 2)
      : pct(c, c.boxes[0]![0] - 12, (c.boxes[0]![1] + c.boxes[0]![3]) / 2);
    const answered = !!replyOf(replies, c.id).text;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `cmark${answered ? ' answered' : ''}${c.boxes.length ? ' on-text' : ''}`;
    b.dataset.id = c.id;
    b.style.left = anchor.left;
    b.style.top = anchor.top;
    const bg = hexColour(c);
    if (bg) { b.style.setProperty('--mk-bg', bg); b.style.setProperty('--mk-fg', inkOn(bg)); }
    b.setAttribute('aria-label', `Comment ${c.n}${answered ? ', replied' : ''}: ${(c.text || c.excerpt).slice(0, 80)}`);
    b.title = c.text || c.excerpt;
    b.textContent = String(c.n);
    b.addEventListener('click', () => onMarkerClick(c.id));
    layer.append(b);
  }
  syncMarkers();
}

/** The comment whose highlighted text is under the pointer; the smallest one where highlights overlap.
    Tested by position so the highlight never blocks selecting the text beneath it. */
export function commentAt(x: number, y: number): string | undefined {
  return [...document.querySelectorAll<HTMLElement>('.cbox')]
    .map((el) => ({ el, r: el.getBoundingClientRect() }))
    .filter(({ r }) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom)
    .sort((a, b) => a.r.width * a.r.height - b.r.width * b.r.height)[0]?.el.dataset.id;
}

/** Current and replied states, without redrawing. */
export function syncMarkers() {
  const { currentId, replies } = state();
  for (const el of document.querySelectorAll<HTMLElement>('.cmark, .cbox')) {
    el.classList.toggle('current', el.dataset.id === currentId);
    if (el.classList.contains('cmark')) el.classList.toggle('answered', !!replyOf(replies, el.dataset.id!).text);
  }
}

export function flash(id: string) {
  for (const el of document.querySelectorAll<HTMLElement>(`.cbox[data-id="${CSS.escape(id)}"]`)) {
    el.classList.remove('flash');
    void el.offsetWidth;
    el.classList.add('flash');
  }
}

/* ---------------- lens ---------------- */
// ponytail: the lens enlarges the already-rendered page canvas, so at high lens power on a
// low page zoom it gets soft; re-rendering the region at lens resolution is the upgrade path.
export function drawLens(e: { clientX: number; clientY: number }, lens: HTMLDivElement, region: HTMLElement): void {
  const canvas = document.elementFromPoint(e.clientX, e.clientY)?.closest('.page')?.querySelector<HTMLCanvasElement>('.canvasWrapper canvas');
  if (!canvas) { lens.hidden = true; return; }
  const s = settingsNow();
  const cr = canvas.getBoundingClientRect(), rr = region.getBoundingClientRect();
  const size = s.lensSize, zoom = s.lensZoom, dpr = devicePixelRatio || 1, k = canvas.width / cr.width;
  const [w, hgt] = s.lensShape === 'strip' ? [Math.min(size * 2.5, rr.width - 16), Math.round(size * 0.45)] : [size, size];
  lens.dataset.shape = s.lensShape;
  Object.assign(lens.style, { width: `${w}px`, height: `${hgt}px`, left: `${e.clientX - rr.left - w / 2}px`, top: `${e.clientY - rr.top - hgt / 2}px` });
  lens.hidden = false;
  const [page, marks] = lens.querySelectorAll('canvas') as unknown as [HTMLCanvasElement, HTMLCanvasElement];
  for (const c of [page, marks]) { c.width = w * dpr; c.height = hgt * dpr; }
  const ctx = page.getContext('2d')!;
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, page.width, page.height);
  ctx.imageSmoothingQuality = 'high';
  const sw = (w / zoom) * k, sh = (hgt / zoom) * k;
  ctx.drawImage(canvas, (e.clientX - cr.left) * k - sw / 2, (e.clientY - cr.top) * k - sh / 2, sw, sh, 0, 0, page.width, page.height);
  // Comment markers, drawn on their own layer so page filters (inverted, warm) don't recolour them.
  const m = marks.getContext('2d')!;
  m.scale(dpr, dpr);
  const toLens = (x: number, y: number) => [(x - e.clientX) * zoom + w / 2, (y - e.clientY) * zoom + hgt / 2] as const;
  const ring = getComputedStyle(document.documentElement).getPropertyValue('--ring');
  for (const el of document.querySelectorAll<HTMLElement>('.cmark')) {
    const r = el.getBoundingClientRect();
    const [x, y] = toLens(r.left + r.width / 2, r.top + r.height / 2);
    const rad = (r.height / 2) * zoom;
    if (x < -rad - r.width * zoom || x > w + rad + r.width * zoom || y < -rad || y > hgt + rad) continue;
    const st = getComputedStyle(el), half = (r.width / 2) * zoom;
    if (st.opacity === '0') continue;
    m.beginPath();
    m.roundRect(x - half, y - rad, half * 2, rad * 2, rad);
    m.fillStyle = st.backgroundColor; m.fill();
    m.lineWidth = 2 * zoom; m.strokeStyle = st.borderTopColor; m.stroke();
    if (el.classList.contains('current')) {
      m.lineWidth = 4 * zoom; m.strokeStyle = ring;
      m.beginPath(); m.roundRect(x - half - 4 * zoom, y - rad - 4 * zoom, half * 2 + 8 * zoom, rad * 2 + 8 * zoom, rad + 4 * zoom); m.stroke();
    }
    m.fillStyle = st.color; m.font = `700 ${parseFloat(st.fontSize) * zoom}px system-ui, sans-serif`;
    m.textAlign = 'center'; m.textBaseline = 'middle';
    m.fillText(el.textContent + (el.classList.contains('answered') ? ' ✓' : ''), x, y);
  }
}
