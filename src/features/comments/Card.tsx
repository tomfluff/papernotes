import { memo, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useStore, replyOf, isReadOnly } from '@/app/store';
import { useSettings, inkOn } from '@/app/settings';
import { Icon, type IconName } from '@/app/icons';
import { getCrop, select, setReply, spokenText, toggleFold, toggleSelect } from '@/app/actions';
import { commentLabel, hexColour, type PdfComment } from '@/features/pdf/comments';
import { STATUSES, statusLabel, type Status } from '@/features/pdf/export';
import { playOrPause, stopSpeech } from './speech';

/** Shown as chips; the other decisions sit under More. */
const SHOWN: Status[] = ['open', 'wontdo', 'discuss'];

/** Search words marked in the text. */
export function Marked({ text, query }: { text: string; query: string }) {
  const q = query.trim();
  if (!q) return <>{text}</>;
  const words = q.split(/\s+/).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return <>{text.split(new RegExp(`(${words.join('|')})`, 'gi')).map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part))}</>;
}

// Context image, rendered when the card comes near the viewport.
function Crop({ c }: { c: PdfComment }) {
  const ref = useRef<HTMLImageElement>(null);
  const [src, setSrc] = useState<string>();
  useEffect(() => {
    let url: string | undefined;
    const io = new IntersectionObserver(([e]) => {
      if (!e?.isIntersecting) return;
      io.disconnect();
      void getCrop(c).then((canvas) => canvas.toBlob((b) => { if (b) setSrc((url = URL.createObjectURL(b))); }));
    }, { rootMargin: '600px' }); // viewport root: works whether the list or the phone sheet is the scroller
    io.observe(ref.current!);
    return () => { io.disconnect(); if (url) URL.revokeObjectURL(url); };
  }, [c]);
  return (
    <button type="button" className="crop-btn" onClick={() => select(c.id)} aria-label={`Context image for comment ${c.n}. Show in document`}>
      <img ref={ref} className="crop" src={src} alt={`Page ${c.page}, around comment ${c.n}`} width={600} height={120} />
    </button>
  );
}

function shortDate(iso: string | null) {
  if (!iso) return { short: '', full: '' };
  const d = new Date(iso);
  return {
    // Year only when it is not this year; the full date and time on hover.
    short: d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' }),
    full: d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }),
  };
}

export const Card = memo(function Card({ c, query }: { c: PdfComment; query: string }) {
  const r = useStore((s) => replyOf(s.replies, c.id));
  const current = useStore((s) => s.currentId === c.id);
  const folded = useStore((s) => s.collapsed.has(c.id));
  const readOnly = useStore(isReadOnly);
  const speech = useStore((s) => (s.speech?.id === c.id ? s.speech : null));
  const showCrops = useSettings((s) => s.showCrops);
  const [moreOpen, setMoreOpen] = useState(!SHOWN.includes(r.status));
  const bg = hexColour(c);
  const numStyle = bg ? ({ '--mk-bg': bg, '--mk-fg': inkOn(bg) } as CSSProperties) : undefined;
  const date = shortDate(c.date);
  const playName = !speech ? 'Play' : speech.paused ? 'Resume' : 'Pause';

  // Typing a reply or picking a decision marks the comment current but leaves the PDF where it is.
  const onFocus = (e: React.FocusEvent) => {
    if ((e.target as HTMLElement).matches('textarea, input') && !current) select(c.id, { scrollPdf: false, scrollList: false });
  };
  const onClick = (e: React.MouseEvent) => {
    const t = e.target as HTMLElement;
    if (t.closest('textarea, select, label, button, input')) return;
    // A second click deselects, unless it selected text or just missed a reply control.
    if (!current || (!t.closest('.mine') && getSelection()?.isCollapsed)) toggleSelect(c.id);
  };
  const choice = ([k, label]: [Status, string]): ReactNode => (
    <label className="choice" key={k}>
      <input type="radio" name={`decision-${c.id}`} value={k} checked={r.status === k} disabled={readOnly} onChange={() => setReply(c.id, { status: k })} />
      <Icon name={`s-${k}` as IconName} /> {label}
    </label>
  );

  return (
    <article
      id={`card-${c.id}`} data-id={c.id} aria-labelledby={`num-${c.id}`} aria-current={current || undefined}
      className={`card status-${r.status}${current ? ' current' : ''}${folded ? ' collapsed' : ''}`}
      onFocus={onFocus} onClick={onClick}
    >
      <div className="head">
        <button type="button" className="num" id={`num-${c.id}`} style={numStyle} title={current ? 'Deselect' : 'Show in document'}
          aria-label={`Comment ${c.n}, page ${c.page}. ${current ? 'Deselect' : 'Show in document'}`} onClick={() => toggleSelect(c.id)}>
          #{c.n}
        </button>
        <div className="who">
          <span className="what">
            <span>{commentLabel(c)} · page {c.page}</span>
            {r.status !== 'open' && (
              <span className="status-pill" title={`Decision: ${statusLabel(r.status)}`}>
                <Icon name={`s-${r.status}` as IconName} /><span className="visually-hidden">Decision: {statusLabel(r.status)}</span>
              </span>
            )}
          </span>
          <span className="by">
            {c.author}{date.short && <> · <time dateTime={c.date!} title={date.full}>{date.short}</time></>}
          </span>
        </div>
        <span className="player" role="group" aria-label={`Read comment ${c.n} aloud`}>
          {/* Stop appears to the left, so Play / Pause stays under the pointer. */}
          {speech && (
            <button type="button" className="icon-btn" aria-label="Stop" title="Stop"
              onClick={(e) => { stopSpeech(); (e.currentTarget.nextElementSibling as HTMLElement | null)?.focus(); }}>
              <Icon name="stop" />
            </button>
          )}
          <button type="button" className="icon-btn" aria-label={playName} title={playName} onClick={() => playOrPause(c.id, spokenText(c, r))}>
            <Icon name={playName === 'Pause' ? 'pause' : 'play'} />
          </button>
        </span>
        <button type="button" className="icon-btn fold" aria-expanded={!folded} aria-label={`Details of comment ${c.n}`}
          title={folded ? 'Expand' : 'Collapse'} onClick={() => toggleFold(c.id)}>
          <Icon name="down" />
        </button>
      </div>
      {c.text
        ? <p className="ctext"><Marked text={c.text} query={query} /></p>
        : <p className="ctext none">Highlight with no note</p>}
      {c.excerpt && (
        <blockquote className="excerpt">
          <span className="kind">{c.excerptKind === 'highlighted' ? 'Highlighted text' : 'Text near the note (approximate)'}</span>
          <Marked text={c.excerpt} query={query} />
        </blockquote>
      )}
      {showCrops && <Crop c={c} />}
      {c.replies.length > 0 && (
        <ol className="thread" aria-label="Earlier replies">
          {c.replies.map((x) => <li key={x.id}><b>{x.author || 'Reply'}: </b><Marked text={x.text} query={query} /></li>)}
        </ol>
      )}
      <div className="mine">
        <label htmlFor={`reply-${c.id}`}>{readOnly ? 'Reply' : `Your reply to #${c.n}`}</label>
        <textarea
          id={`reply-${c.id}`} className="reply" value={r.text} readOnly={readOnly}
          placeholder={readOnly ? '' : 'Write your reply or what you changed…'}
          onChange={(e) => setReply(c.id, { text: e.target.value })}
          onKeyDown={(e) => { if (e.key === 'Escape') document.getElementById(`num-${c.id}`)?.focus(); }}
        />
        <fieldset className="decision">
          <legend>Decision on #{c.n}</legend>
          <div className="choices">
            {STATUSES.filter(([k]) => SHOWN.includes(k)).map(choice)}
            <button type="button" className="more-dec" aria-expanded={moreOpen} onClick={() => setMoreOpen(!moreOpen)}>
              More <Icon name="down" />
            </button>
            {moreOpen && STATUSES.filter(([k]) => !SHOWN.includes(k)).map(choice)}
          </div>
        </fieldset>
        <span className="saved">{r.updated ? `Saved ${new Date(r.updated).toLocaleTimeString([], { timeStyle: 'short' })}` : ''}</span>
      </div>
    </article>
  );
});
