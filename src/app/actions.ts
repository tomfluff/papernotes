// Everything that changes the review: opening files, selecting, replying, folding.
import { announce, isReadOnly, replyOf, setState, state, useStore, type ReviewState } from './store';
import { reduceMotion } from './settings';
import { extractComments, openPdf, outlineWithCounts, renderCrop } from '@/features/pdf/pdf';
import { matchesQuery, type PdfComment } from '@/features/pdf/comments';
import { isReviewFile, statusLabel, type Replies, type Reply } from '@/features/pdf/export';
import { flash, scrollToComment, showDocument } from '@/features/viewer/viewerCore';
import { stopSpeech } from '@/features/comments/speech';
import { getFile, identify, listPapers, putPaper, removePaper, removeReplies, savedReplies, saveReplies, setActivePaper, type Paper } from './papers';

/* ---------------- context images ---------------- */
const crops = new Map<string, Promise<HTMLCanvasElement>>();
export function getCrop(c: PdfComment) {
  if (!crops.has(c.id)) crops.set(c.id, renderCrop(state().doc!, c));
  return crops.get(c.id)!;
}

/* ---------------- files ---------------- */
/** Opens a PDF and keeps it, with its replies, in this browser's list of papers. */
export async function loadPdf(src: Blob | string, fileName: string): Promise<boolean> {
  if (state().loading) return false;
  stopSpeech();
  setState({ loading: `Opening ${fileName}…` });
  try {
    let file = src;
    if (typeof file === 'string') {
      const r = await fetch(file);
      if (!r.ok) throw new Error(`the server answered ${r.status}`);
      file = await r.blob();
    }
    const doc = await openPdf({ data: new Uint8Array(await file.arrayBuffer()) });
    const old = state().doc;
    const [permanent, version] = doc.fingerprints;
    const fingerprint = permanent ?? fileName;
    const { known, id } = identify(await listPapers(), fingerprint, version ?? null, file.size);
    const meta = await doc.getMetadata().catch(() => null);
    const docTitle = known?.name ?? (((meta?.info as { Title?: string } | undefined)?.Title || '').trim() || fileName.replace(/\.pdf$/i, ''));
    const { list, all, byId } = await extractComments(doc);
    crops.clear();
    setState({
      doc, fileName, fingerprint, paperId: id, docTitle, list, all, byId, outline: null,
      replies: savedReplies(id), ownReplies: null, readOnlyNote: '',
      currentId: null, collapsed: new Set(), query: '', filter: 'all', filtered: list, tab: 'comments', loading: '',
    });
    lastId = null;
    document.title = `${docTitle} — PaperNotes`;
    void old?.loadingTask.destroy();
    void outlineWithCounts(doc, list).then((outline) => { if (state().doc === doc) setState({ outline }); }, () => setState({ outline: [] }));
    announce(`Opened ${docTitle}: ${doc.numPages} pages, ${list.length} comments.`);
    try {
      await putPaper({ id, fingerprint, version: version ?? null, size: file.size, name: docTitle, fileName, comments: list.length, openedAt: Date.now() }, known ? undefined : file);
      setActivePaper(id);
    } catch (e) {
      alert(`This browser could not keep a copy of the PDF (${(e as Error).message}). You can work on it now, but will have to choose the file again next time.`);
    }
    await refreshPapers();
    return true;
  } catch (e) {
    setState({ loading: '' });
    alert(`Could not open ${fileName}: ${(e as Error).message}`);
    return false;
  }
}

/* ---------------- papers kept in this browser ---------------- */
export const refreshPapers = async () => setState({ papers: await listPapers() });

export async function openPaper(p: Paper) {
  const file = await getFile(p.id).catch(() => undefined);
  if (!file) return alert(`The stored copy of “${p.name}” is missing. Open ${p.fileName} from your computer again; your replies are still here.`);
  await loadPdf(file, p.fileName);
}

export async function renamePaper(id: string, name: string) {
  const p = state().papers.find((x) => x.id === id);
  if (!p) return;
  await putPaper({ ...p, name });
  if (state().paperId === id) { setState({ docTitle: name }); document.title = `${name} — PaperNotes`; }
  await refreshPapers();
  announce(`Renamed to ${name}.`);
}

export async function deletePaper(id: string) {
  const name = state().papers.find((x) => x.id === id)?.name;
  await removePaper(id);
  if (state().paperId === id) {
    clearTimeout(saveTimer);
    stopSpeech();
    const { doc } = state();
    showDocument(null);
    setActivePaper(null);
    setState({ doc: null, paperId: '', fingerprint: '', docTitle: '', replies: {}, ownReplies: null, readOnlyNote: '', currentId: null });
    document.title = 'PaperNotes';
    void doc?.loadingTask.destroy();
  }
  removeReplies(id);
  await refreshPapers();
  announce(`Deleted ${name}.`);
}

export async function openFile(file: File) {
  if (/\.json$/i.test(file.name) || file.type === 'application/json') {
    try { return importReview(JSON.parse(await file.text())); } catch { return alert('This file could not be read as a review file.'); }
  }
  if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') return alert('Open a PDF, or a review file (.json) exported from PaperNotes.');
  await loadPdf(file, file.name);
}

export function importReview(bundle: unknown) {
  if (!isReviewFile(bundle)) return alert('This is not a review file from PaperNotes.');
  const s = state();
  if (!s.doc) return alert(`Open the PDF first (${bundle.pdf?.fileName || 'the paper'}), then open the review file.`);
  if (bundle.pdf?.fingerprint !== s.fingerprint &&
      !confirm(`This review was made for a different copy of the PDF (“${bundle.pdf?.fileName}”). Replies may not line up with the comments. Open it anyway?`)) return;
  const note = `Viewing ${bundle.reviewer || 'someone'}’s replies, exported ${new Date(bundle.exportedAt).toLocaleString()}. Read only.`;
  setState({
    ownReplies: s.ownReplies ?? s.replies,
    replies: Object.fromEntries(bundle.comments.map((c) => [c.id, { text: c.reply || '', status: c.status || 'open', updated: c.updatedAt ?? undefined }])),
    readOnlyNote: note,
  });
  refilter();
  announce(note);
}

export function closeReview() {
  const own = state().ownReplies;
  if (!own) return;
  setState({ replies: own, ownReplies: null, readOnlyNote: '' });
  refilter();
  announce('Back to your own replies.');
}

// Save the reader's replies (never someone else's) shortly after each change.
let saveTimer: ReturnType<typeof setTimeout> | undefined;
export function startAutosave() {
  return useStore.subscribe((s, prev) => {
    if (s.replies === prev.replies || isReadOnly(s) || !s.paperId || s.paperId !== prev.paperId) return;
    clearTimeout(saveTimer);
    const { paperId, replies } = s;
    saveTimer = setTimeout(() => saveReplies(paperId, replies), 250);
  });
}

/* ---------------- list: search, filter, fold ---------------- */
function haystack(c: PdfComment, replies: Replies) {
  const r = replyOf(replies, c.id);
  return [c.text, c.excerpt, c.author, `page ${c.page}`, `#${c.n}`, r.text, statusLabel(r.status), ...c.replies.map((x) => `${x.author} ${x.text}`)].join(' \n ').toLowerCase();
}
export function passes(c: PdfComment, s: Pick<ReviewState, 'replies' | 'query' | 'filter'>) {
  const r = replyOf(s.replies, c.id);
  if (s.filter === 'unanswered' && r.text) return false;
  if (s.filter === 'answered' && !r.text) return false;
  if (s.filter.startsWith('s:') && r.status !== s.filter.slice(2)) return false;
  return matchesQuery(haystack(c, s.replies), s.query);
}
export function refilter(patch: Partial<Pick<ReviewState, 'query' | 'filter'>> = {}) {
  const s = { ...state(), ...patch };
  setState({ ...patch, filtered: s.list.filter((c) => passes(c, s)) });
}

export function toggleFold(id: string) {
  const collapsed = new Set(state().collapsed);
  if (!collapsed.delete(id)) collapsed.add(id);
  setState({ collapsed });
}
export function foldAll() {
  const { filtered, collapsed: was } = state();
  const shut = !filtered.every((c) => was.has(c.id));
  const collapsed = new Set(was);
  for (const c of filtered) if (shut) collapsed.add(c.id); else collapsed.delete(c.id);
  setState({ collapsed });
  announce(shut ? 'All comments collapsed.' : 'All comments expanded.');
}

/* ---------------- selection and navigation ---------------- */
/** The last current comment, so Next and Previous carry on from it after it is deselected. */
let lastId: string | null = null;

export interface SelectOptions { scrollPdf?: boolean; scrollList?: boolean; focusCard?: boolean }
export function select(id: string, { scrollPdf = true, scrollList = true, focusCard = false }: SelectOptions = {}) {
  const s = state();
  const c = s.byId.get(id);
  if (!c) return;
  // A comment hidden by the search or filter is shown by clearing them. Folding is left alone.
  if (!s.filtered.includes(c)) setState({ query: '', filter: 'all', filtered: s.list });
  setState({ currentId: id, tab: 'comments' });
  lastId = id;
  requestAnimationFrame(() => {
    const el = document.getElementById(`card-${id}`);
    if (scrollList) el?.scrollIntoView({ block: 'nearest', behavior: reduceMotion() ? 'auto' : 'smooth' });
    if (focusCard) el?.querySelector<HTMLElement>('.num')?.focus({ preventScroll: true });
  });
  if (scrollPdf) scrollToComment(c);
  flash(id);
}

/** Selects a comment, or deselects it when it is already current and its card is showing. Moves nothing when deselecting. */
export function toggleSelect(id: string, options?: SelectOptions) {
  const { currentId, tab, sheet, byId } = state();
  if (id !== currentId || tab !== 'comments' || sheet === 'peek') return select(id, options);
  setState({ currentId: null });
  announce(`Comment ${byId.get(id)?.n} deselected.`);
}

export function step(dir: 1 | -1) {
  const { filtered, currentId } = state();
  if (!filtered.length) return;
  let i = filtered.findIndex((c) => c.id === (currentId ?? lastId));
  i = i < 0 ? (dir > 0 ? 0 : filtered.length - 1) : i + dir;
  if (i < 0 || i >= filtered.length) return announce(dir > 0 ? 'Last comment.' : 'First comment.');
  const c = filtered[i]!;
  select(c.id, { focusCard: true });
  announce(`Comment ${c.n}, page ${c.page}. ${c.text || c.excerpt}`);
}

export function focusReply() {
  const { currentId, filtered } = state();
  const id = currentId || filtered[0]?.id;
  if (!id) return;
  if (id !== currentId) select(id);
  requestAnimationFrame(() => document.getElementById(`reply-${id}`)?.focus());
}

export function setReply(id: string, patch: Partial<Reply>) {
  const s = state();
  if (isReadOnly(s)) return;
  setState({ replies: { ...s.replies, [id]: { ...replyOf(s.replies, id), ...patch, updated: new Date().toISOString() } } });
  if (patch.status) announce(`Decision: ${statusLabel(patch.status)}`);
}

/** Spoken summary of a comment, for read aloud. */
export function spokenText(c: PdfComment, r: Reply) {
  return [
    `Comment ${c.n}, page ${c.page}.`,
    c.text ? `${c.author} wrote: ${c.text}.` : 'A highlight with no note.',
    c.excerpt ? `${c.excerptKind === 'highlighted' ? 'Highlighted text' : 'Nearby text'}: ${c.excerpt}.` : '',
    ...c.replies.map((x) => `Reply from ${x.author}: ${x.text}.`),
    r.text ? `Your reply: ${r.text}.` : '',
    r.status !== 'open' ? `Decision: ${statusLabel(r.status)}.` : '',
  ].join(' ');
}
