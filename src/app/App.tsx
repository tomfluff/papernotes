import { useEffect, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { useStore, state } from './store';
import { applySettings, settingsNow, useSettings } from './settings';
import { closeReview, focusReply, loadPdf, openFile, openPaper, refreshPapers, startAutosave, step } from './actions';
import { activePaper } from './papers';
import { Header } from './Header';
import { Footer } from './Footer';
import { Icon } from './icons';
import { SettingsDialog } from './SettingsDialog';
import { ExportDialog } from './ExportDialog';
import { HelpDialog } from './HelpDialog';
import { Landing } from '@/features/landing/Landing';
import { Viewer } from '@/features/viewer/Viewer';
import { CommentPanel } from '@/features/comments/CommentPanel';
import { pdfView } from '@/features/viewer/viewerCore';
import { lens, useLens } from '@/features/viewer/lens';

function Splitter() {
  const panelW = useSettings((s) => s.panelW);
  const side = useSettings((s) => s.panelSide);
  const setW = (w: number) => useSettings.getState().set({ panelW: Math.round(Math.min(Math.max(280, w), Math.min(1200, innerWidth - 320))) });
  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => setW(side === 'right' ? innerWidth - ev.clientX : ev.clientX);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', () => el.removeEventListener('pointermove', move), { once: true });
  };
  const key = (e: ReactKeyboardEvent) => {
    const grow = side === 'right' ? 'ArrowLeft' : 'ArrowRight';
    const shrink = side === 'right' ? 'ArrowRight' : 'ArrowLeft';
    if (e.key === grow) setW(panelW + 32);
    else if (e.key === shrink) setW(panelW - 32);
    else if (e.key === 'Home') setW(280);
    else if (e.key === 'End') setW(1200);
    else return;
    e.preventDefault();
  };
  return (
    <div className="splitter" role="separator" tabIndex={0} aria-orientation="vertical" aria-label="Resize comments panel"
      aria-valuemin={280} aria-valuemax={1200} aria-valuenow={panelW} onPointerDown={down} onKeyDown={key} />
  );
}

function LiveRegion() {
  const a = useStore((s) => s.announcement);
  const [text, setText] = useState('');
  // Clear, then set, so the same message is read again.
  useEffect(() => { setText(''); const t = setTimeout(() => setText(a.text), 30); return () => clearTimeout(t); }, [a]);
  return <div className="visually-hidden" aria-live="polite">{text}</div>;
}

function useKeyboard() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (state().dialog || document.querySelector('dialog[open]')) return;
      if (!state().doc) { if (e.key === '?' && !(e.target as HTMLElement).closest?.('input, textarea')) useStore.setState({ dialog: 'help' }); return; }
      if (e.altKey && e.key === 'ArrowDown') { e.preventDefault(); return step(1); }
      if (e.altKey && e.key === 'ArrowUp') { e.preventDefault(); return step(-1); }
      if (e.altKey && e.key.toLowerCase() === 'r') { e.preventDefault(); return focusReply(); }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        const f = document.getElementById('findInput') as HTMLInputElement | null;
        f?.closest<HTMLElement>('[popover]:not(:popover-open)')?.showPopover(); // under More on a narrow toolbar
        f?.focus(); f?.select();
        return;
      }
      if ((e.target as HTMLElement).closest?.('input, textarea, select, [contenteditable]')) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === '?') return useStore.setState({ dialog: 'help' });
      if (!settingsNow().singleKeys) return;
      const v = pdfView()?.viewer;
      const act: Record<string, () => void> = {
        j: () => step(1), k: () => step(-1), r: focusReply, l: () => lens.toggle(),
        n: () => useSettings.setState((s) => ({ showNumbers: !s.showNumbers })),
        '[': () => { if (useLensOn()) lens.zoomBy(-0.5); }, ']': () => { if (useLensOn()) lens.zoomBy(0.5); },
        '/': () => document.getElementById('commentSearch')?.focus(),
        '+': () => v?.increaseScale(), '=': () => v?.increaseScale(), '-': () => v?.decreaseScale(),
        0: () => { if (v) v.currentScaleValue = 'page-width'; },
      };
      const fn = act[e.key.toLowerCase()];
      if (fn) { e.preventDefault(); fn(); }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);
}
const useLensOn = () => useLens.getState().on;

function useDrop() {
  const [over, setOver] = useState(false);
  useEffect(() => {
    let depth = 0;
    const enter = (e: DragEvent) => { if (e.dataTransfer?.types.includes('Files')) { depth++; setOver(true); } };
    const leave = () => { if (--depth <= 0) { depth = 0; setOver(false); } };
    const dragover = (e: DragEvent) => e.preventDefault();
    const drop = (e: DragEvent) => {
      e.preventDefault(); depth = 0; setOver(false);
      const f = e.dataTransfer?.files[0];
      if (f) void openFile(f);
    };
    addEventListener('dragenter', enter); addEventListener('dragleave', leave);
    addEventListener('dragover', dragover); addEventListener('drop', drop);
    return () => {
      removeEventListener('dragenter', enter); removeEventListener('dragleave', leave);
      removeEventListener('dragover', dragover); removeEventListener('drop', drop);
    };
  }, []);
  return over;
}

export function App() {
  const doc = useStore((s) => s.doc);
  const readOnlyNote = useStore((s) => s.readOnlyNote);
  const settings = useSettings();
  const over = useDrop();
  useKeyboard();

  useEffect(() => { applySettings(settings); }, [settings]);
  useEffect(() => {
    const qs = ['(prefers-color-scheme: dark)', '(prefers-contrast: more)'].map((q) => matchMedia(q));
    const on = () => applySettings(settingsNow());
    for (const q of qs) q.addEventListener('change', on);
    const stop = startAutosave();
    // ?file=<url> opens a PDF on the same site directly; otherwise continue with the last paper.
    const want = new URLSearchParams(location.search).get('file');
    if (want) void loadPdf(want, want.split('/').pop()!);
    else void refreshPapers().then(() => {
      const last = state().papers.find((p) => p.id === activePaper());
      if (last && !state().doc) void openPaper(last);
    });
    return () => { for (const q of qs) q.removeEventListener('change', on); stop(); };
  }, []);

  return (
    <div className={`app${doc ? '' : ' is-empty'}`}>
      {doc && <a className="skip" href="#comment-list">Skip to comments</a>}
      <Header />
      {readOnlyNote && (
        <div className="banner" role="status">
          <p>{readOnlyNote}</p>
          <button type="button" className="btn" onClick={closeReview}><Icon name="back" /> Back to my replies</button>
        </div>
      )}
      {doc ? (
        <main className="layout">
          <Viewer />
          <Splitter />
          <CommentPanel />
        </main>
      ) : <Landing />}
      <Footer />
      <LiveRegion />
      {over && <div className="drop-overlay"><p>Drop a PDF or a review file</p></div>}
      <SettingsDialog />
      <ExportDialog />
      <HelpDialog />
    </div>
  );
}
