// PDF.js glue: open a document, read its comments, render a context image for one comment.
import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { countBySection, linkComments, pageComments, readingPos, withoutLineNumbers, type Box, type CommentSet, type OutlineEntry, type PdfComment, type RawAnnotation, type TextItem } from './comments';

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;
export { pdfjsLib };
export type { PDFDocumentProxy };

/** Static PDF.js data (fonts, colour profiles, decoders), copied to public/pdfjs by vite.config.ts. */
export const pdfjsAsset = (p: string) => `${import.meta.env.BASE_URL}pdfjs/${p}`;

export function openPdf(src: { url: string } | { data: Uint8Array }) {
  return pdfjsLib.getDocument({
    ...src,
    wasmUrl: pdfjsAsset('wasm/'),
    iccUrl: pdfjsAsset('iccs/'),
    standardFontDataUrl: pdfjsAsset('standard_fonts/'),
    cMapUrl: pdfjsAsset('cmaps/'),
  }).promise;
}

const SKIP = new Set(['Link', 'Popup', 'Widget']);

export function parsePdfDate(s: string | undefined): string | null {
  const d = s && pdfjsLib.PDFDateString.toDateObject(s);
  return d ? d.toISOString() : null;
}

export async function extractComments(doc: PDFDocumentProxy): Promise<CommentSet> {
  const all: PdfComment[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const anns = (await page.getAnnotations()).filter((a: any) => !SKIP.has(a.subtype));
    if (!anns.length) continue;
    const view = page.view as Box;
    const items: TextItem[] = withoutLineNumbers(
      (await page.getTextContent()).items
        .filter((i): i is typeof i & { str: string; transform: number[]; width: number; height: number } => 'str' in i && !!i.str)
        .map((i) => ({ str: i.str, x: i.transform[4]!, y: i.transform[5]!, w: i.width, h: i.height || Math.abs(i.transform[3]!) })),
      view,
    );
    const raw: RawAnnotation[] = anns.map((a: any) => ({
      id: a.id,
      page: p,
      view,
      type: a.subtype,
      author: a.titleObj?.str || '',
      text: a.contentsObj?.str || '',
      date: parsePdfDate(a.modificationDate || a.creationDate),
      rect: Array.from(a.rect) as Box,
      quadPoints: a.quadPoints ? Array.from(a.quadPoints as ArrayLike<number>) : null,
      color: a.color ? Array.from(a.color as ArrayLike<number>) : null,
      inReplyTo: a.inReplyTo || null,
    }));
    all.push(...pageComments(raw, items));
  }
  return linkComments(all);
}

export interface OutlineNode { title: string; dest: unknown; count?: number; items: OutlineNode[] }

/** The document outline, each section with the number of comments in it. */
export async function outlineWithCounts(doc: PDFDocumentProxy, list: PdfComment[]): Promise<OutlineNode[]> {
  const outline = await doc.getOutline();
  if (!outline?.length) return [];
  const flat: (OutlineEntry & { node: OutlineNode })[] = [];
  const walk = async (items: any[], depth: number): Promise<OutlineNode[]> => {
    const out: OutlineNode[] = [];
    for (const it of items) {
      const node: OutlineNode = { title: it.title, dest: it.dest, items: [] };
      let pos: number | null = null;
      try {
        const d = typeof it.dest === 'string' ? await doc.getDestination(it.dest) : it.dest;
        const page = d ? (await doc.getPageIndex(d[0])) + 1 : null;
        const top = d?.[1]?.name === 'XYZ' ? d[3] : d?.[1]?.name === 'FitH' || d?.[1]?.name === 'FitBH' ? d[2] : null;
        pos = page && readingPos(page, top);
      } catch { /* a broken destination only loses its count */ }
      const entry = { pos, depth, node };
      flat.push(entry);
      if (it.items?.length) node.items = await walk(it.items, depth + 1);
      out.push(node);
    }
    return out;
  };
  const tree = await walk(outline, 0);
  countBySection(flat, list);
  for (const e of flat) e.node.count = e.count;
  return tree;
}

/** Context image: the comment's region across the full text width, with the comment marked. */
export async function renderCrop(doc: PDFDocumentProxy, c: PdfComment, { scale = 2.5, pad = 20, accent = '#d4145a' } = {}) {
  const page = await doc.getPage(c.page);
  const [vx0, vy0, vx1, vy1] = c.view;
  const r = c.region;
  const x0 = Math.max(vx0, Math.min(r[0], vx0 + 54) - pad);
  const x1 = Math.min(vx1, Math.max(r[2], vx1 - 54) + pad);
  const y0 = Math.max(vy0, r[1] - pad), y1 = Math.min(vy1, r[3] + pad);
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil((x1 - x0) * scale);
  canvas.height = Math.ceil((y1 - y0) * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({
    canvas,
    canvasContext: ctx,
    viewport,
    transform: [1, 0, 0, 1, -(x0 - vx0) * scale, -(vy1 - y1) * scale],
    annotationMode: pdfjsLib.AnnotationMode.ENABLE,
  }).promise;
  // Mark the comment so the image stands on its own.
  const toPx = ([a, b, c2, d]: Box): [number, number, number, number] => [(a - x0) * scale, (y1 - d) * scale, (c2 - a) * scale, (d - b) * scale];
  ctx.lineWidth = 3 * (scale / 2);
  ctx.strokeStyle = accent;
  for (const b of [...c.boxes, ...c.linked.flatMap((h) => h.boxes)]) ctx.strokeRect(...toPx([b[0] - 1, b[1] - 1, b[2] + 1, b[3] + 1]));
  if (c.type === 'Text') {
    const [x, y, w, h] = toPx(c.rect);
    const rad = 13 * (scale / 2);
    ctx.fillStyle = accent;
    ctx.beginPath(); ctx.arc(x + w / 2, y + h / 2, rad, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = `bold ${14 * (scale / 2)}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(c.n), x + w / 2, y + h / 2 + 1);
  }
  return canvas;
}
