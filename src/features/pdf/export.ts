// Exporters. Each takes the same context object and returns { blob, filename }.
import { commentLabel, type PdfComment } from './comments';

export type Status = 'open' | 'done' | 'partial' | 'willdo' | 'wontdo' | 'discuss' | 'noted';
export const STATUSES: [Status, string][] = [
  ['open', 'To do'], ['done', 'Done'], ['partial', 'Partly done'], ['willdo', 'Will do'],
  ['wontdo', 'Won’t do'], ['discuss', 'Discuss'], ['noted', 'Noted, no change'],
];
export const statusLabel = (s: string) => (STATUSES.find(([k]) => k === s) ?? STATUSES[0]!)[1];
// Acrobat-style review states written into the PDF export.
const REVIEW_STATE: Partial<Record<Status, string>> = { done: 'Completed', partial: 'Accepted', willdo: 'Accepted', wontdo: 'Rejected', noted: 'Accepted' };

export interface Reply { text: string; status: Status; updated?: string }
export type Replies = Record<string, Reply>;
export const EMPTY_REPLY: Reply = { text: '', status: 'open' };

export type Format = 'html' | 'docx' | 'pdf' | 'md' | 'csv' | 'json';
export interface ExportContext {
  items: PdfComment[];
  replies: Replies;
  name: string;
  docTitle: string;
  fileName: string;
  fingerprint: string;
  context: 'both' | 'excerpt' | 'image';
  pt: number;
  getCrop: (c: PdfComment) => Promise<HTMLCanvasElement>;
  getPdfBytes: () => Promise<Uint8Array>;
  progress?: (i: number, n: number) => void;
}
interface Out { blob: Blob; filename: string }

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!);
const fmtDate = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '');
const excerptLabel = (c: PdfComment) => (c.excerptKind === 'highlighted' ? 'Highlighted text' : 'Text near the note');

const rows = (ctx: ExportContext) => ctx.items.map((c) => ({ c, mine: { ...EMPTY_REPLY, ...ctx.replies[c.id] } }));
const cropUrl = async (ctx: ExportContext, c: PdfComment) => (await ctx.getCrop(c)).toDataURL('image/png');
const wantImage = (ctx: ExportContext) => ctx.context !== 'excerpt';
const wantExcerpt = (ctx: ExportContext) => ctx.context !== 'image';
const base = (ctx: ExportContext) => `${ctx.fileName.replace(/\.pdf$/i, '')}-replies`;

export function exportReview(fmt: Format, ctx: ExportContext): Promise<Out> {
  return { html, md, csv, json, docx, pdf }[fmt](ctx);
}

function summary(ctx: ExportContext): [string, number][] {
  const counts: Partial<Record<Status, number>> = {};
  for (const { mine } of rows(ctx)) counts[mine.status] = (counts[mine.status] || 0) + 1;
  return STATUSES.filter(([k]) => counts[k]).map(([k, label]) => [label, counts[k]!]);
}

/* ---- Web page report: one self-contained file, readable at any size ---- */
async function html(ctx: ExportContext): Promise<Out> {
  const R = rows(ctx);
  const sections: string[] = [];
  for (const [i, { c, mine }] of R.entries()) {
    ctx.progress?.(i + 1, R.length);
    const img = wantImage(ctx) ? await cropUrl(ctx, c) : null;
    sections.push(`
<section id="c${c.n}" class="item s-${mine.status}">
  <h2>#${c.n} · Page ${c.page} <span class="status">${esc(statusLabel(mine.status))}</span></h2>
  <p class="meta">${esc(c.author)} · ${esc(commentLabel(c))} · ${esc(fmtDate(c.date))}</p>
  ${c.text ? `<blockquote class="comment"><p>${esc(c.text)}</p></blockquote>` : ''}
  ${wantExcerpt(ctx) && c.excerpt ? `<p class="label">${excerptLabel(c)}</p><blockquote class="excerpt"><p>${esc(c.excerpt)}</p></blockquote>` : ''}
  ${img ? `<figure><img src="${img}" alt="${esc(`Page ${c.page}, the area of comment ${c.n}: ${c.excerpt}`)}"><figcaption>Page ${c.page}, comment marked</figcaption></figure>` : ''}
  ${c.replies.map((r) => `<p class="earlier"><b>${esc(r.author)}:</b> ${esc(r.text)}</p>`).join('')}
  <div class="reply"><h3>Reply from ${esc(ctx.name)}</h3>${mine.text ? `<p>${esc(mine.text).replace(/\n/g, '<br>')}</p>` : '<p class="none">No reply yet.</p>'}</div>
</section>`);
  }
  const toc = R.map(({ c, mine }) => `<tr><td><a href="#c${c.n}">#${c.n}</a></td><td>${c.page}</td><td>${esc((c.text || c.excerpt).slice(0, 110))}</td><td>${esc(statusLabel(mine.status))}</td></tr>`).join('');
  const px = Math.round((ctx.pt || 12) * 1.333);
  const doc = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Replies to comments: ${esc(ctx.docTitle)}</title>
<style>
:root { color-scheme: light dark; --bg:#fff; --fg:#14181f; --muted:#55606e; --line:#aab3c0; --accent:#7b2cbf; --soft:#f5f7f9; }
@media (prefers-color-scheme: dark) { :root { --bg:#0d0f13; --fg:#f2f4f7; --muted:#a7b0bd; --line:#4b5563; --accent:#d27cf7; --soft:#21262f; } }
html { font-size: ${px}px; }
body { margin: 0 auto; max-width: 52rem; padding: 1rem 1.25rem 4rem; background: var(--bg); color: var(--fg);
  font-family: "Atkinson Hyperlegible Next", "Atkinson Hyperlegible", Verdana, system-ui, sans-serif; line-height: 1.55; }
h1 { font-size: 1.8rem; line-height: 1.2; } h2 { font-size: 1.35rem; margin: 0; } h3 { font-size: 1rem; margin: 0 0 .25rem; }
.tools { position: sticky; top: 0; background: var(--bg); padding: .5rem 0; border-bottom: 1px solid var(--line); display: flex; gap: .5rem; flex-wrap: wrap; align-items: center; }
button, select { font: inherit; min-height: 2.75rem; min-width: 2.75rem; padding: 0 .8rem; border: 1px solid var(--line); border-radius: 8px; background: var(--soft); color: var(--fg); }
:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
table { border-collapse: collapse; width: 100%; } th, td { border-bottom: 1px solid var(--line); padding: .35rem .5rem; text-align: left; vertical-align: top; }
a { color: var(--accent); }
.item { border: 1px solid var(--line); border-left: 6px solid var(--accent); border-radius: 12px; padding: .8rem 1rem; margin: 1.25rem 0; }
.item.s-done { border-left-color: #1a7f57; } .item.s-wontdo { border-left-color: #8a8a8a; }
.status { font-size: .85em; border: 1px solid var(--line); border-radius: 999px; padding: 0 .5em; margin-left: .4em; white-space: nowrap; }
.meta, .label, figcaption, .none { color: var(--muted); margin: .25rem 0; }
blockquote { margin: .4rem 0; padding: .1rem .9rem; border-left: 4px solid var(--line); background: var(--soft); }
blockquote.comment { font-weight: 600; border-left-color: var(--accent); }
img { max-width: 100%; height: auto; border: 1px solid var(--line); background: #fff; }
figure { margin: .6rem 0; }
.reply { margin-top: .6rem; padding: .6rem .9rem; border: 2px solid var(--accent); border-radius: 8px; }
.reply p { margin: 0; }
@media print { .tools { display: none; } .item { break-inside: avoid; } }
</style></head>
<body>
<header>
<h1>Replies to comments</h1>
<p><b>${esc(ctx.docTitle)}</b><br>Replies by ${esc(ctx.name)} · exported ${esc(fmtDate(new Date().toISOString()))} · ${R.length} comments</p>
</header>
<div class="tools" role="group" aria-label="Reading options">
  <button type="button" onclick="z(-1)" aria-label="Smaller text">A−</button>
  <button type="button" onclick="z(1)" aria-label="Larger text">A+</button>
  <label>Show <select onchange="f(this.value)"><option value="">All</option>${summary(ctx).map(([l]) => `<option>${esc(l)}</option>`).join('')}</select></label>
</div>
<h2 style="margin-top:1rem">Overview</h2>
<p>${summary(ctx).map(([l, n]) => `${esc(l)}: ${n}`).join(' · ')}</p>
<table><thead><tr><th scope="col">#</th><th scope="col">Page</th><th scope="col">Comment</th><th scope="col">Decision</th></tr></thead><tbody>${toc}</tbody></table>
<main>${sections.join('')}</main>
<script>
let s = ${px};
function z(d){ s = Math.min(48, Math.max(12, s + d * 2)); document.documentElement.style.fontSize = s + 'px'; }
function f(v){ for (const el of document.querySelectorAll('.item')) el.hidden = v && el.querySelector('.status').textContent !== v; }
</script>
</body></html>`;
  return { blob: new Blob([doc], { type: 'text/html' }), filename: `${base(ctx)}.html` };
}

/* ---- Markdown ---- */
async function md(ctx: ExportContext): Promise<Out> {
  const R = rows(ctx);
  const out = [`# Replies to comments: ${ctx.docTitle}`, '', `Replies by ${ctx.name} · exported ${fmtDate(new Date().toISOString())}`, '',
    summary(ctx).map(([l, n]) => `- ${l}: ${n}`).join('\n'), ''];
  for (const [i, { c, mine }] of R.entries()) {
    ctx.progress?.(i + 1, R.length);
    out.push(`## #${c.n} · Page ${c.page} · ${statusLabel(mine.status)}`, '');
    out.push(`**${c.author}** (${commentLabel(c)}, ${fmtDate(c.date)}): ${c.text || '_highlight with no note_'}`, '');
    if (wantExcerpt(ctx) && c.excerpt) out.push(`> ${excerptLabel(c)}: “${c.excerpt}”`, '');
    if (wantImage(ctx)) out.push(`![Page ${c.page}, around comment ${c.n}](${await cropUrl(ctx, c)})`, '');
    for (const r of c.replies) out.push(`- **${r.author}:** ${r.text}`);
    out.push(`**Reply (${ctx.name}):** ${mine.text || '_none yet_'}`, '');
  }
  return { blob: new Blob([out.join('\n')], { type: 'text/markdown' }), filename: `${base(ctx)}.md` };
}

/* ---- CSV (UTF-8 with BOM so Excel reads it) ---- */
async function csv(ctx: ExportContext): Promise<Out> {
  const q = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const head = ['Number', 'Page', 'Author', 'Date', 'Type', 'Comment', 'Context', 'Earlier replies', 'Decision', 'My reply', 'Updated', 'Comment ID'];
  const lines = rows(ctx).map(({ c, mine }) => [c.n, c.page, c.author, c.date, commentLabel(c), c.text, c.excerpt,
    c.replies.map((r) => `${r.author}: ${r.text}`).join(' | '), statusLabel(mine.status), mine.text, mine.updated, c.id].map(q).join(','));
  return { blob: new Blob(['\ufeff' + [head.map(q).join(','), ...lines].join('\r\n')], { type: 'text/csv' }), filename: `${base(ctx)}.csv` };
}

/* ---- Review file: opens in this app next to the same PDF ---- */
export const REVIEW_APP = 'papernotes';
/** Files from the plain-JS prototype carry 'paper-review'; they open the same way. */
export const isReviewFile = (b: unknown): b is ReviewFile =>
  !!b && typeof b === 'object' && ['papernotes', 'paper-review'].includes((b as ReviewFile).app) && Array.isArray((b as ReviewFile).comments);
export interface ReviewFile {
  app: string; version: number; reviewer: string; exportedAt: string;
  pdf: { fileName: string; fingerprint: string; title: string };
  comments: { id: string; reply: string; status: Status; updatedAt: string | null }[];
}
async function json(ctx: ExportContext): Promise<Out> {
  const bundle = {
    app: REVIEW_APP, version: 1, reviewer: ctx.name, exportedAt: new Date().toISOString(),
    pdf: { fileName: ctx.fileName, fingerprint: ctx.fingerprint, title: ctx.docTitle },
    comments: rows(ctx).map(({ c, mine }) => ({
      id: c.id, n: c.n, page: c.page, type: c.type, author: c.author, date: c.date, text: c.text,
      excerpt: c.excerpt, excerptKind: c.excerptKind, replies: c.replies.map((r) => ({ author: r.author, text: r.text, date: r.date })),
      reply: mine.text, status: mine.status, updatedAt: mine.updated || null,
    })),
  };
  return { blob: new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' }), filename: `${base(ctx)}.review.json` };
}

/* ---- Word ---- */
async function docx(ctx: ExportContext): Promise<Out> {
  const D = await import('docx');
  const size = (ctx.pt || 12) * 2;
  type Run = InstanceType<typeof D.TextRun> | InstanceType<typeof D.ImageRun>;
  const P = (text: string | Run[], opts: Record<string, unknown> = {}) =>
    new D.Paragraph({ spacing: { after: 120 }, ...opts, children: Array.isArray(text) ? text : [new D.TextRun(String(text))] });
  const children = [
    P('Replies to comments', { heading: D.HeadingLevel.TITLE }),
    P([new D.TextRun({ text: ctx.docTitle, bold: true })]),
    P(`Replies by ${ctx.name} · exported ${fmtDate(new Date().toISOString())}`),
    P(summary(ctx).map(([l, n]) => `${l}: ${n}`).join(' · ')),
  ];
  const R = rows(ctx);
  for (const [i, { c, mine }] of R.entries()) {
    ctx.progress?.(i + 1, R.length);
    children.push(P(`#${c.n} · Page ${c.page} · ${statusLabel(mine.status)}`, { heading: D.HeadingLevel.HEADING_2, spacing: { before: 360, after: 120 } }));
    children.push(P([new D.TextRun({ text: `${c.author} (${commentLabel(c)}, ${fmtDate(c.date)}): `, bold: true }), new D.TextRun(c.text || 'Highlight with no note.')]));
    if (wantExcerpt(ctx) && c.excerpt) {
      children.push(P([new D.TextRun({ text: `${excerptLabel(c)}: `, bold: true }), new D.TextRun({ text: `“${c.excerpt}”`, italics: true })],
        { indent: { left: 567 }, border: { left: { style: D.BorderStyle.SINGLE, size: 18, color: '7B2CBF', space: 8 } } }));
    }
    if (wantImage(ctx)) {
      const canvas = await ctx.getCrop(c);
      const data = new Uint8Array(await (await new Promise<Blob>((r) => canvas.toBlob((b) => r(b!), 'image/png'))).arrayBuffer());
      const w = 600, hgt = Math.round((w * canvas.height) / canvas.width);
      children.push(P([new D.ImageRun({ type: 'png', data, transformation: { width: w, height: hgt },
        altText: { name: `comment-${c.n}`, title: `Page ${c.page}`, description: `Page ${c.page}, the area of comment ${c.n}: ${c.excerpt}` } })]));
    }
    for (const r of c.replies) children.push(P([new D.TextRun({ text: `${r.author}: `, bold: true }), new D.TextRun(r.text)]));
    children.push(P([new D.TextRun({ text: `Reply (${ctx.name}): `, bold: true, color: '7B2CBF' }), new D.TextRun(mine.text || 'No reply yet.')]));
  }
  const document_ = new D.Document({
    creator: ctx.name, title: `Replies to comments: ${ctx.docTitle}`,
    styles: { default: { document: { run: { size, font: 'Arial' } } } },
    sections: [{ children }],
  });
  return { blob: await D.Packer.toBlob(document_), filename: `${base(ctx)}.docx` };
}

/* ---- PDF with the replies written in as threaded replies ---- */
export const pdfDate = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, '0');
  const off = -d.getTimezoneOffset();
  return `D:${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}${off >= 0 ? '+' : '-'}${p(Math.floor(Math.abs(off) / 60))}'${p(Math.abs(off) % 60)}'`;
};
async function pdf(ctx: ExportContext): Promise<Out> {
  const L = await import('pdf-lib');
  const out = await L.PDFDocument.load(await ctx.getPdfBytes(), { updateMetadata: false });
  const pages = out.getPages();
  const now = L.PDFString.of(pdfDate(new Date()));
  const T = (s: string) => L.PDFHexString.fromText(s);
  const add = (page: (typeof pages)[number], dict: Record<string, unknown>) =>
    page.node.addAnnot(out.context.register(out.context.obj(dict as Parameters<typeof out.context.obj>[0])));
  let n = 0;
  for (const { c, mine } of rows(ctx)) {
    const m = /^(\d+)R(\d*)$/.exec(c.id);
    if (!m || (!mine.text && mine.status === 'open')) continue;
    const parent = L.PDFRef.of(+m[1]!, +(m[2] || 0));
    const page = pages[c.page - 1]!;
    const body = [mine.status !== 'open' ? `Decision: ${statusLabel(mine.status)}` : '', mine.text].filter(Boolean).join('\n');
    add(page, { Type: 'Annot', Subtype: 'Text', Rect: c.rect, Contents: T(body), T: T(ctx.name), IRT: parent, RT: 'R',
      M: now, CreationDate: now, Name: 'Comment', F: 28, C: [0.48, 0.17, 0.75], Open: false, NM: T(`reply-${c.id}-${Date.now()}`) });
    const state = REVIEW_STATE[mine.status];
    if (state) add(page, { Type: 'Annot', Subtype: 'Text', Rect: c.rect, Contents: T(`${state} set by ${ctx.name}`), T: T(ctx.name),
      IRT: parent, StateModel: T('Review'), State: T(state), M: now, F: 30, Name: 'Comment' });
    n++;
  }
  if (!n) throw new Error('No replies or decisions to write yet.');
  return { blob: new Blob([(await out.save()) as BlobPart], { type: 'application/pdf' }), filename: `${base(ctx)}.pdf` };
}
