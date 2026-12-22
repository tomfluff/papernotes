import { useState } from 'react';
import { Modal } from './Modal';
import { Icon } from './icons';
import { useSettings } from './settings';
import { replyOf, state } from './store';
import { getCrop } from './actions';
import { openPicker } from './files';
import { exportReview, type ExportContext, type Format } from '@/features/pdf/export';

const FORMATS: [Format, string, string][] = [
  ['html', 'Web page report', 'One file anyone can open; adjustable text size, light and dark'],
  ['docx', 'Word document', '.docx, for editing or tracked discussion'],
  ['pdf', 'PDF with replies inside', 'Your replies and decisions appear as threaded replies in Acrobat, Preview, Zotero'],
  ['md', 'Markdown', 'Plain text for notes, GitHub, Obsidian'],
  ['csv', 'Spreadsheet', '.csv, one row per comment'],
  ['json', 'Review file', '.json; only for people who also use PaperNotes and have the same PDF. For everyone else, send the web page report or the PDF'],
];

export function ExportDialog() {
  const [fmt, setFmt] = useState<Format>('html');
  const [context, setContext] = useState<ExportContext['context']>('both');
  const [scope, setScope] = useState<'all' | 'touched' | 'filtered'>('all');
  const [pt, setPt] = useState(12);
  const [status, setStatus] = useState('');
  const name = useSettings((s) => s.name);
  const setSettings = useSettings((s) => s.set);
  const canShare = typeof navigator !== 'undefined' && !!navigator.canShare;

  async function build() {
    const s = state();
    const items = scope === 'filtered' ? s.filtered
      : scope === 'touched' ? s.list.filter((c) => { const r = replyOf(s.replies, c.id); return r.text || r.status !== 'open'; })
        : s.list;
    setStatus('Preparing…');
    const out = await exportReview(fmt, {
      items, replies: s.replies, name: name || 'Author', docTitle: s.docTitle, fileName: s.fileName, fingerprint: s.fingerprint,
      context, pt, getCrop, getPdfBytes: () => s.doc!.getData(),
      progress: (i, n) => setStatus(`Preparing ${i} of ${n}…`),
    });
    return new File([out.blob], out.filename, { type: out.blob.type });
  }
  async function download() {
    try {
      const file = await build();
      const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: file.name });
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
      setStatus(`Downloaded ${file.name} (${Math.round(file.size / 1024)} KB).`);
    } catch (e) { setStatus(`Export failed: ${(e as Error).message}`); }
  }
  async function share() {
    try {
      const file = await build();
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: `Replies: ${state().docTitle}` });
        setStatus('Shared.');
      } else {
        setStatus('This browser cannot share files directly. Use Download, then attach the file to an email or upload it to Drive.');
      }
    } catch (e) { if ((e as Error).name !== 'AbortError') setStatus(`Share failed: ${(e as Error).message}`); }
  }

  return (
    <Modal
      name="export" title="Export and share your replies" className="export"
      foot={<>
        <button type="button" className="btn ghost" onClick={openPicker}><Icon name="folder" /> Open someone’s review file…</button>
        <span className="spacer" />
        {canShare && <button type="button" className="btn" onClick={() => void share()}><Icon name="share" /> Share…</button>}
        <button type="button" className="btn primary" onClick={() => void download()}><Icon name="download" /> Download</button>
      </>}
    >
      <fieldset>
        <legend>Format</legend>
        <div className="radios formats">
          {FORMATS.map(([v, l, d]) => (
            <label key={v} className="check">
              <input type="radio" name="fmt" checked={fmt === v} onChange={() => setFmt(v)} />
              <span><b>{l}</b> <span className="note">{d}</span></span>
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset disabled={['csv', 'json', 'pdf'].includes(fmt)}>
        <legend>Context for each comment</legend>
        <div className="radios">
          {([['both', 'Text excerpt and screenshot'], ['excerpt', 'Text excerpt only'], ['image', 'Screenshot only']] as const).map(([v, l]) => (
            <label key={v} className="check"><input type="radio" name="context" checked={context === v} onChange={() => setContext(v)} /> {l}</label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend>Which comments</legend>
        <div className="radios">
          {([['all', 'All comments'], ['touched', 'Only ones I replied to or decided'], ['filtered', 'Only the ones showing in the list now']] as const).map(([v, l]) => (
            <label key={v} className="check"><input type="radio" name="scope" checked={scope === v} onChange={() => setScope(v)} /> {l}</label>
          ))}
        </div>
      </fieldset>
      {['docx', 'html'].includes(fmt) && (
        <div className="srow">
          <label htmlFor="exp-pt">Text size in the document</label>
          <select id="exp-pt" value={pt} onChange={(e) => setPt(+e.target.value)}>{[11, 12, 14, 16, 18, 24].map((n) => <option key={n}>{n}</option>)}</select>
        </div>
      )}
      <div className="srow">
        <label htmlFor="exp-name">Your name</label>
        <input id="exp-name" type="text" autoComplete="name" value={name} placeholder="Shown on your replies" onChange={(e) => setSettings({ name: e.target.value })} />
      </div>
      <p className="note" role="status">{status}</p>
    </Modal>
  );
}
