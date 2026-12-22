// Writes public/demo/demo-paper.pdf: a short, made-up paper with the kinds of comments PaperNotes
// handles (highlight with note, sticky note, reply, hidden review state, highlight only, and an
// empty highlight anchored to a note), plus an outline. Synthetic on purpose: never put a real or
// unpublished paper in this repository. The e2e tests depend on its comments; update them together.
import { mkdirSync, writeFileSync } from 'node:fs';
import { PDFDocument, PDFHexString, PDFName, PDFNull, PDFString, StandardFonts, rgb } from 'pdf-lib';

const doc = await PDFDocument.create();
doc.setTitle('Reading Comments at Large Text Sizes (PaperNotes demo)');
doc.setAuthor('A. Author');
const font = await doc.embedFont(StandardFonts.Helvetica);
const bold = await doc.embedFont(StandardFonts.HelveticaBold);
const W = 612, H = 792, M = 72, SIZE = 10.5, LEAD = 14.5;
const date = PDFString.of('D:20261201093000Z');

const pages = [];
let page, y;
const lines = []; // { page, text, x, y } for every body line, to place highlights on phrases
function newPage() { page = doc.addPage([W, H]); pages.push(page); y = H - M; }
function heading(t, size = 13) {
  y -= size * 0.6;
  page.drawText(t, { x: M, y, size, font: bold, color: rgb(0.08, 0.09, 0.12) });
  const at = y + size;
  y -= size * 1.2;
  return { page, y: at };
}
function para(text) {
  const words = text.split(' ');
  let line = '';
  const flush = () => {
    // One text run per word, as LaTeX output has, so excerpts cut at word edges.
    let x = M;
    for (const w of line.split(' ')) {
      page.drawText(w, { x, y, size: SIZE, font, color: rgb(0.1, 0.1, 0.12) });
      x += font.widthOfTextAtSize(`${w} `, SIZE);
    }
    lines.push({ page, text: line, x: M, y });
    y -= LEAD;
    line = '';
  };
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (font.widthOfTextAtSize(next, SIZE) > W - 2 * M) flush();
    line = line ? `${line} ${w}` : w;
  }
  if (line) flush();
  y -= LEAD * 0.6;
}

newPage();
page.drawText('Reading Comments at Large Text Sizes', { x: M, y, size: 18, font: bold });
y -= 22;
page.drawText('A. Author  ·  PaperNotes demo paper, not a real study', { x: M, y, size: 10, font, color: rgb(0.35, 0.37, 0.42) });
y -= 30;
heading('Abstract', 11);
para('People with low vision often read co-author comments at high magnification, where a comment and the text it refers to rarely fit on the screen together. We describe a reading tool that shows each comment beside its context and lets the author answer every comment in place. In a small made-up study, authors answered comments faster and missed fewer of them.');
const intro = heading('1 Introduction');
para('Commenting on a shared PDF is the most common way to review a paper draft. Each comment is anchored to a place in the text, but most viewers show comments as small icons or in a narrow margin. At large text sizes, the margin pushes the page off the screen, and the icons are hard to find.');
para('Authors then switch back and forth between the comment and the page. They lose their place, and some comments are never answered. This demo paper exists only to show how PaperNotes lists comments, so its claims are invented.');
para('Our contribution is a reading flow in which the comments lead and the page follows: the author moves from one comment to the next, and the page scrolls to the spot each comment refers to.');

newPage();
const method = heading('2 Method');
para('We built the tool as a web page that reads the comments stored in a PDF. Each comment gets a number, drawn on the page and shown on a card in a side panel. The card holds the comment, the text it points at, a picture of that part of the page, and a box for the reply.');
para('Replies and decisions are saved in the browser. They can be exported as a web page, a Word document, or the PDF itself with the replies written in as threaded replies.');
const participants = heading('2.1 Participants', 11.5);
para('Twelve invented participants took part. All of them read with magnification of at least four times, and all of them had answered co-author comments on a paper in the last year.');
para('Sessions lasted forty minutes. Each participant answered the comments on two short drafts, one in their usual viewer and one in the tool, in a balanced order.');

newPage();
const results = heading('3 Results');
para('With the tool, participants answered all comments in eleven of twelve sessions, compared with five of twelve in their usual viewer. The median time per comment fell from ninety seconds to forty seconds.');
para('Participants said that seeing the highlighted text next to the comment saved them from searching the page. Several asked for the comment text to be larger still, which the tool allows.');
heading('4 Conclusion', 13);
para('Putting the comment first, with its context beside it, made answering comments faster and more complete for readers who use magnification. The numbers here are invented for the demo.');

/* ---------------- annotations ---------------- */
const ctx = doc.context;
const T = (s) => PDFHexString.fromText(s);
function add(pg, dict) {
  const ref = ctx.register(ctx.obj({ Type: 'Annot', M: date, CreationDate: date, F: 4, ...dict }));
  pg.node.addAnnot(ref);
  return ref;
}
/** Quad points over a phrase on the first body line that contains it. */
function phrase(text) {
  const l = lines.find((x) => x.text.includes(text));
  if (!l) throw new Error(`phrase not found: ${text}`);
  const x0 = l.x + font.widthOfTextAtSize(l.text.slice(0, l.text.indexOf(text)), SIZE);
  const x1 = x0 + font.widthOfTextAtSize(text, SIZE);
  const y0 = l.y - 2.5, y1 = l.y + SIZE * 0.85;
  return { page: l.page, rect: [x0, y0, x1, y1], quad: [x0, y1, x1, y1, x0, y0, x1, y0] };
}
const highlight = (p, color, author, contents = '') =>
  add(p.page, { Subtype: 'Highlight', Rect: p.rect, QuadPoints: p.quad, C: color, T: T(author), Contents: T(contents) });
const note = (pg, x, yy, color, author, contents, extra = {}) =>
  add(pg, { Subtype: 'Text', Rect: [x, yy, x + 20, yy + 20], C: color, T: T(author), Contents: T(contents), Name: 'Comment', ...extra });

const yellow = [1, 0.82, 0.2], orange = [1, 0.55, 0.1], green = [0.3, 0.75, 0.35], blue = [0.25, 0.5, 0.95], pink = [0.9, 0.2, 0.55];

// Page 1: a highlight with a note and a reply; a sticky note with a hidden review state.
const h1 = highlight(phrase('rarely fit on the screen together'), yellow, 'Reviewer 1', 'Say how often this happens. Is there a number from prior work?');
add(pages[0], { Subtype: 'Text', Rect: phrase('rarely fit on the screen together').rect, IRT: h1, RT: 'R', T: T('A. Author'), Contents: T('Agreed. I will cite the survey from the related work.'), Name: 'Comment', F: 28 });
const n2 = note(pages[0], W - M + 8, lines.find((l) => l.text.startsWith('Authors then switch'))?.y ?? 400, orange, 'Co-author', 'This paragraph repeats the abstract. Cut it or merge it with the next one.');
add(pages[0], { Subtype: 'Text', Rect: [W - M + 8, 400, W - M + 28, 420], IRT: n2, T: T('Co-author'), Contents: T('Accepted set by Co-author'), StateModel: T('Review'), State: T('Accepted'), F: 30 });

// Page 2: a sticky note anchored by an empty highlight right next to it; a highlight with no note.
const anchor = phrase('saved in the browser');
highlight(anchor, blue, 'Reviewer 2');
note(pages[1], anchor.rect[2] + 4, anchor.rect[1], blue, 'Reviewer 2', 'Which browsers? Mention that clearing site data removes the replies.');
highlight(phrase('at least four times'), green, 'Reviewer 1');

// Page 3: a highlight with a note in pink; a sticky note in the margin.
highlight(phrase('eleven of twelve sessions'), pink, 'Reviewer 1', 'Report the test you used, or say that the numbers are descriptive only.');
note(pages[2], W - M + 8, lines.find((l) => l.text.startsWith('Putting the comment first'))?.y ?? 300, orange, 'Co-author', 'Nice. Maybe end with one sentence on what comes next.');

/* ---------------- outline ---------------- */
const dest = (at) => ctx.obj([at.page.ref, PDFName.of('XYZ'), PDFNull, at.y, PDFNull]);
const outlinesRef = ctx.nextRef();
const refs = [ctx.nextRef(), ctx.nextRef(), ctx.nextRef(), ctx.nextRef()];
const [rIntro, rMethod, rPart, rResults] = refs;
ctx.assign(rIntro, ctx.obj({ Title: T('1 Introduction'), Parent: outlinesRef, Next: rMethod, Dest: dest(intro) }));
ctx.assign(rMethod, ctx.obj({ Title: T('2 Method'), Parent: outlinesRef, Prev: rIntro, Next: rResults, First: rPart, Last: rPart, Count: 1, Dest: dest(method) }));
ctx.assign(rPart, ctx.obj({ Title: T('2.1 Participants'), Parent: rMethod, Dest: dest(participants) }));
ctx.assign(rResults, ctx.obj({ Title: T('3 Results'), Parent: outlinesRef, Prev: rMethod, Dest: dest(results) }));
ctx.assign(outlinesRef, ctx.obj({ Type: 'Outlines', First: rIntro, Last: rResults, Count: 4 }));
doc.catalog.set(PDFName.of('Outlines'), outlinesRef);

mkdirSync(new URL('../public/demo/', import.meta.url), { recursive: true });
writeFileSync(new URL('../public/demo/demo-paper.pdf', import.meta.url), await doc.save());
console.log('wrote public/demo/demo-paper.pdf');
