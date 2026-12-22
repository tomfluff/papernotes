// Pure comment logic: excerpts, linking, numbering. No PDF.js import, so unit tests run in Node.

export type Box = [number, number, number, number];

/** A text run on a page, in PDF points (origin bottom left). */
export interface TextItem { str: string; x: number; y: number; w: number; h: number }

/** One annotation as read from the PDF, before linking. */
export interface RawAnnotation {
  id: string;
  page: number;
  view: Box;
  type: string;
  author: string;
  text: string;
  date: string | null;
  rect: Box;
  quadPoints: number[] | null;
  color: number[] | null;
  inReplyTo: string | null;
}

export interface PdfComment extends Omit<RawAnnotation, 'quadPoints'> {
  boxes: Box[];
  excerpt: string;
  excerptKind: 'highlighted' | 'near';
  region: Box;
  replies: PdfComment[];
  linked: PdfComment[];
  linkedTo?: string;
  /** Number shown on the page and in the list; shared by a note and its linked highlight. */
  n: number;
}

export interface CommentSet { list: PdfComment[]; all: PdfComment[]; byId: Map<string, PdfComment> }

const LINK_DISTANCE = 28; // pt: an empty highlight this close to a note is treated as that note's anchor
// Review-state markers ("Accepted set by …") are hidden bookkeeping, not replies.
const STATE = /^(Accepted|Rejected|Cancelled|Completed|None|Marked|Unmarked) set by /;

const boxOfQuad = (q: number[], i: number): Box => {
  const xs = [q[i]!, q[i + 2]!, q[i + 4]!, q[i + 6]!], ys = [q[i + 1]!, q[i + 3]!, q[i + 5]!, q[i + 7]!];
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
};
export const union = (boxes: Box[]): Box =>
  boxes.reduce((a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]);
const boxDistance = (a: Box, b: Box) => Math.hypot(Math.max(0, a[0] - b[2], b[0] - a[2]), Math.max(0, a[1] - b[3], b[1] - a[3]));
export const tidy = (s: string) => s.replace(/(\w)-\s+([a-z])/g, '$1$2').replace(/\s+/g, ' ').trim().replace(/^[.,;:)\]]\s*/, '');

/** Join text runs left to right, adding a space where the PDF leaves a visible gap instead of a space glyph. */
export function joinRun(items: TextItem[]): string {
  let out = '', end: number | null = null;
  for (const it of [...items].sort((a, b) => a.x - b.x)) {
    if (end != null && it.x - end > it.h * 0.15 && !/\s$/.test(out) && !/^\s/.test(it.str)) out += ' ';
    out += it.str;
    end = it.x + it.w;
  }
  return out;
}

// ponytail: character positions are interpolated across each text run, so an excerpt
// can be off by a character or two at the edges; exact glyph boxes would need the text layer.
export function textInBoxes(items: TextItem[], boxes: Box[]): string {
  const lines: string[] = [];
  for (const [x0, y0, x1, y1] of [...boxes].sort((a, b) => b[1] - a[1])) {
    const parts: TextItem[] = [];
    for (const it of items) {
      const cy = it.y + it.h / 2;
      if (cy < y0 - 1 || cy > y1 + 1) continue;
      const a = Math.max(it.x, x0), b = Math.min(it.x + it.w, x1);
      if (b <= a || !it.w) continue;
      const n = it.str.length, t = it.str;
      let i0 = Math.floor(((a - it.x) / it.w) * n), i1 = Math.ceil(((b - it.x) / it.w) * n);
      const L = (k: number) => /\p{L}/u.test(t[k] || '');
      // rounding outward can catch one letter of the neighbouring word: drop it
      if (i0 > 0 && L(i0 - 1) && L(i0) && !L(i0 + 1)) i0++;
      if (i1 < n && L(i1) && L(i1 - 1) && !L(i1 - 2)) i1--;
      parts.push({ ...it, str: t.slice(i0, i1), x: a, w: b - a });
    }
    lines.push(joinRun(parts));
  }
  return tidy(lines.join(' '));
}

/** Lines of text nearest a sticky note: the closest line plus one above and below. */
export function textNear(items: TextItem[], rect: Box): { text: string; box: Box } {
  const cy = (rect[1] + rect[3]) / 2;
  const lines = new Map<number, TextItem[]>();
  for (const it of items) {
    const key = Math.round(it.y / 3);
    if (!lines.has(key)) lines.set(key, []);
    lines.get(key)!.push(it);
  }
  const sorted = [...lines.values()]
    .map((l) => ({ items: l.sort((a, b) => a.x - b.x), y: l[0]!.y + l[0]!.h / 2 }))
    .sort((a, b) => b.y - a.y);
  if (!sorted.length) return { text: '', box: rect };
  let best = 0;
  sorted.forEach((l, i) => { if (Math.abs(l.y - cy) < Math.abs(sorted[best]!.y - cy)) best = i; });
  const pick = sorted.slice(Math.max(0, best - 1), best + 2);
  const flat = pick.flatMap((l) => l.items);
  return {
    text: tidy(pick.map((l) => joinRun(l.items)).join(' ')),
    box: union(flat.map((i): Box => [i.x, i.y, i.x + i.w, i.y + i.h])),
  };
}

/** Drop manuscript line numbers printed in the margins. */
export const withoutLineNumbers = (items: TextItem[], view: Box) =>
  items.filter((i) => !(/^\s*\d{1,4}\s*$/.test(i.str) && (i.x < view[0] + 95 || i.x > view[2] - 95)));

/** One page's annotations, with their excerpts. */
export function pageComments(anns: RawAnnotation[], items: TextItem[]): PdfComment[] {
  return anns.map(({ quadPoints, ...a }) => {
    const c: PdfComment = { ...a, boxes: [], excerpt: '', excerptKind: 'near', region: a.rect, replies: [], linked: [], n: 0 };
    if (quadPoints) {
      for (let i = 0; i < quadPoints.length; i += 8) c.boxes.push(boxOfQuad(quadPoints, i));
      c.excerpt = textInBoxes(items, c.boxes);
      c.excerptKind = 'highlighted';
      c.region = union(c.boxes);
    } else {
      const near = textNear(items, c.rect);
      c.excerpt = near.text;
      c.region = union([c.rect, near.box]);
    }
    return c;
  });
}

/** Threads replies, links empty highlights to their notes, and numbers the list in reading order. */
export function linkComments(all: PdfComment[]): CommentSet {
  const byId = new Map(all.map((c) => [c.id, c]));
  for (const c of all) if (c.inReplyTo && byId.has(c.inReplyTo) && !STATE.test(c.text)) byId.get(c.inReplyTo)!.replies.push(c);

  // An empty highlight placed right next to a note is that note's anchor text.
  const notes = all.filter((c) => c.type === 'Text' && !c.inReplyTo);
  for (const h of all.filter((c) => c.boxes.length && !c.text && !c.inReplyTo)) {
    let best: PdfComment | null = null, bestD = LINK_DISTANCE;
    for (const n of notes) {
      if (n.page !== h.page) continue;
      const d = boxDistance(h.rect, n.rect);
      if (d < bestD) { best = n; bestD = d; }
    }
    if (best) { best.linked.push(h); h.linkedTo = best.id; }
  }
  for (const n of notes) {
    if (!n.linked.length) continue;
    n.excerpt = n.linked.map((h) => h.excerpt).join(' … ');
    n.excerptKind = 'highlighted';
    n.region = union([n.rect, ...n.linked.map((h) => h.region)]);
  }

  const top = (c: PdfComment) => c.region[3];
  const list = all
    .filter((c) => !c.inReplyTo && !c.linkedTo)
    .sort((a, b) => a.page - b.page || top(b) - top(a) || a.rect[0] - b.rect[0]);
  list.forEach((c, i) => { c.n = i + 1; });
  for (const c of all) if (c.linkedTo) c.n = byId.get(c.linkedTo)!.n;
  return { list, all, byId };
}

/** The comment's own colour from the PDF, as a hex string, or null when it has none. */
export const hexColour = (c: Pick<PdfComment, 'color'>) =>
  c.color && c.color.length === 3 ? `#${c.color.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}` : null;

export function commentLabel(c: PdfComment): string {
  if (c.text) return c.type === 'Highlight' ? 'Highlight with note' : 'Note';
  return 'Highlight only';
}

/** Sections of an outline, flattened in order, each with the reading position where it starts. */
export interface OutlineEntry { pos: number | null; depth: number; count?: number }
/** Reading position: earlier pages first, then top of page first. */
export const readingPos = (page: number, top: number | null | undefined) => page * 1e5 - Math.min(top ?? 99999, 99999);
/** Each section runs from its heading to the next heading at the same or a higher level. */
export function countBySection(flat: OutlineEntry[], list: PdfComment[]): void {
  flat.forEach((it, i) => {
    if (!it.pos) return;
    const end = flat.slice(i + 1).find((x) => x.depth <= it.depth && x.pos)?.pos ?? Infinity;
    it.count = list.filter((c) => { const p = readingPos(c.page, c.region[3]); return p >= it.pos! && p < end; }).length;
  });
}

/** Search: every word must appear somewhere in the comment, its context, its replies or the reader's reply. */
export const matchesQuery = (hay: string, q: string) => !q.trim() || q.trim().toLowerCase().split(/\s+/).every((w) => hay.includes(w));
