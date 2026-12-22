import { useEffect, useRef, useState, type ToggleEvent } from 'react';
import { useStore } from './store';
import { Icon } from './icons';
import { openPicker } from './files';
import { deletePaper, openPaper, renamePaper } from './actions';
import { savedReplies, type Paper } from './papers';

function PaperRow({ paper, onOpen }: { paper: Paper; onOpen?: () => void }) {
  const active = useStore((s) => s.paperId === paper.id);
  const replied = Object.values(savedReplies(paper.id)).filter((r) => r.text).length;
  const opened = new Date(paper.openedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

  const rename = () => {
    const name = window.prompt('Paper name', paper.name)?.trim();
    if (name) void renamePaper(paper.id, name);
  };
  const remove = () => {
    if (window.confirm(`Delete “${paper.name}” and your replies to it from this browser? This cannot be undone. The PDF file on your computer is not touched.`)) void deletePaper(paper.id);
  };

  return (
    <li className="paper-row">
      <button type="button" className="paper-main" aria-current={active ? 'true' : undefined}
        onClick={() => { onOpen?.(); if (!active) void openPaper(paper); }}>
        <span className="pn">{paper.name}</span>
        <span className="pm">{paper.fileName}</span>
        <span className="pm">{replied} of {paper.comments} replied · {active ? 'open now' : `opened ${opened}`}</span>
      </button>
      <button type="button" className="icon-btn" onClick={rename} aria-label={`Rename ${paper.name}`} title="Rename"><Icon name="edit" /></button>
      <button type="button" className="icon-btn danger" onClick={remove} aria-label={`Delete ${paper.name}`} title="Delete"><Icon name="trash" /></button>
    </li>
  );
}

export function PaperList({ onOpen }: { onOpen?: () => void }) {
  const papers = useStore((s) => s.papers);
  return <ul className="paper-list">{papers.map((p) => <PaperRow key={p.id} paper={p} onOpen={onOpen} />)}</ul>;
}

/** Puts a popover just under the button that opens it. */
export function placeMenu(button: HTMLElement, menu: HTMLElement) {
  const r = button.getBoundingClientRect();
  menu.style.setProperty('--x', `${r.left}px`);
  menu.style.setProperty('--y', `${r.bottom + 6}px`);
}

/** Paper switcher in the header. A native popover: Esc, outside click and focus return come from the browser. */
export function PaperMenu() {
  const docTitle = useStore((s) => s.docTitle);
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => { if (open) pop.current?.querySelector('button')?.focus(); }, [open]);
  const close = () => pop.current?.hidePopover();
  const place = (e: ToggleEvent<HTMLDivElement>) => {
    if (e.newState === 'open') placeMenu(btn.current!, pop.current!);
  };
  return (
    <>
      <button ref={btn} type="button" className="paper-btn" popoverTarget="paper-menu" aria-haspopup="dialog" title="Switch, open, rename or delete papers">
        <Icon name="folder" />
        <span className="name">{docTitle}</span>
        <Icon name="down" />
        <span className="visually-hidden">, papers</span>
      </button>
      <div ref={pop} id="paper-menu" popover="auto" className="popover" role="dialog" aria-label="Papers"
        onBeforeToggle={place} onToggle={(e) => setOpen(e.newState === 'open')}>
        {open && (
          <>
            <h2>Papers in this browser</h2>
            <PaperList onOpen={close} />
            <button type="button" className="btn" onClick={() => { close(); openPicker(); }}>
              <Icon name="plus" /> Add a PDF, or open a review file
            </button>
          </>
        )}
      </div>
    </>
  );
}
