import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useStore, replyOf } from '@/app/store';
import { useSettings } from '@/app/settings';
import { Icon } from '@/app/icons';
import { foldAll, refilter, step } from '@/app/actions';
import { STATUSES } from '@/features/pdf/export';
import type { OutlineNode } from '@/features/pdf/pdf';
import { pdfView } from '@/features/viewer/viewerCore';
import { Card } from './Card';

function Outline() {
  const outline = useStore((s) => s.outline);
  if (!outline) return <p className="muted pad">Reading the outline…</p>;
  if (!outline.length) return <p className="muted pad">This PDF has no outline.</p>;
  const build = (items: OutlineNode[]) => (
    <ul>
      {items.map((it, i) => (
        <li key={i}>
          <button type="button" onClick={() => void pdfView()?.linkService.goToDestination(it.dest as string)}>
            {it.title}
            {!!it.count && (
              <span className="ocount"><span aria-hidden="true">{it.count}</span><span className="visually-hidden">, {it.count} comment{it.count > 1 ? 's' : ''}</span></span>
            )}
          </button>
          {it.items.length > 0 && build(it.items)}
        </li>
      ))}
    </ul>
  );
  return <nav className="outline" aria-label="Document outline">{build(outline)}</nav>;
}

export function CommentPanel() {
  const tab = useStore((s) => s.tab);
  const sheet = useStore((s) => s.sheet);
  const list = useStore((s) => s.list);
  const filtered = useStore((s) => s.filtered);
  const filter = useStore((s) => s.filter);
  const storeQuery = useStore((s) => s.query);
  const collapsed = useStore((s) => s.collapsed);
  const currentId = useStore((s) => s.currentId);
  const replies = useStore((s) => s.replies);
  const commentScale = useSettings((s) => s.commentScale);
  const setSettings = useSettings((s) => s.set);
  const [query, setQuery] = useState(storeQuery);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);

  // Selecting a hidden comment clears the search from outside: follow it.
  useEffect(() => setQuery(storeQuery), [storeQuery]);

  const allShut = filtered.length > 0 && filtered.every((c) => collapsed.has(c.id));
  const replied = list.filter((c) => replyOf(replies, c.id).text).length;
  const pos = filtered.findIndex((c) => c.id === currentId);
  const current = list.find((c) => c.id === currentId);
  const showTab = (t: 'comments' | 'outline') => { useStore.setState({ tab: t }); tabs.current[t === 'comments' ? 0 : 1]?.focus(); };
  const onTabKey = (e: KeyboardEvent) => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') showTab(tab === 'comments' ? 'outline' : 'comments'); };
  const commentSize = (d: number) => setSettings({ commentScale: Math.min(3.5, Math.max(1, commentScale + d)) });

  return (
    <aside className="side" data-sheet={sheet} aria-label="Comments and outline">
      <button type="button" className="sheet-handle" aria-expanded={sheet !== 'peek'}
        onClick={() => useStore.setState({ sheet: ({ peek: 'half', half: 'full', full: 'peek' } as const)[sheet] })}>
        <span className="sheet-summary">{current ? `#${current.n}, page ${current.page}: ${current.text || current.excerpt}` : 'No comment selected'}</span>
        <span className="sheet-action">{{ peek: 'Show comments', half: 'Show more', full: 'Show less' }[sheet]}</span>
      </button>
      <div className="tabs" role="tablist" aria-label="Side panel">
        <button ref={(el) => { tabs.current[0] = el; }} role="tab" id="tabComments" aria-selected={tab === 'comments'} aria-controls="panelComments"
          tabIndex={tab === 'comments' ? 0 : -1} onClick={() => showTab('comments')} onKeyDown={onTabKey}>
          Comments <span className="count">{list.length ? `(${list.length})` : ''}</span>
        </button>
        <button ref={(el) => { tabs.current[1] = el; }} role="tab" id="tabOutline" aria-selected={tab === 'outline'} aria-controls="panelOutline"
          tabIndex={tab === 'outline' ? 0 : -1} onClick={() => showTab('outline')} onKeyDown={onTabKey}>
          Outline
        </button>
      </div>

      <div id="panelComments" role="tabpanel" aria-labelledby="tabComments" className="panel-body" hidden={tab !== 'comments'}>
        <div className="panel-tools">
          <label className="visually-hidden" htmlFor="commentSearch">Search comments</label>
          <input id="commentSearch" type="search" placeholder="Search comments, text, replies  ( / )" autoComplete="off" value={query}
            onChange={(e) => {
              const q = e.target.value;
              setQuery(q);
              clearTimeout(timer.current);
              timer.current = setTimeout(() => refilter({ query: q }), 150);
            }} />
          <div className="row">
            <label>Show{' '}
              <select value={filter} onChange={(e) => refilter({ filter: e.target.value })}>
                <option value="all">All</option>
                <option value="unanswered">No reply yet</option>
                <option value="answered">Replied</option>
                <optgroup label="Decision">{STATUSES.map(([k, l]) => <option key={k} value={`s:${k}`}>{l}</option>)}</optgroup>
              </select>
            </label>
            <button type="button" className="btn small" onClick={foldAll}>
              <Icon name={allShut ? 'expand' : 'collapse'} /> {allShut ? 'Expand all' : 'Collapse all'}
            </button>
            <span className="spacer" />
            <div className="sizer" role="group" aria-label="Comment text size">
              <button type="button" className="btn icon small" aria-label="Smaller comment text" title="Smaller comment text" onClick={() => commentSize(-0.125)}><Icon name="text-smaller" /></button>
              <button type="button" className="btn icon small" aria-label="Larger comment text" title="Larger comment text" onClick={() => commentSize(0.125)}><Icon name="text-bigger" /></button>
            </div>
          </div>
        </div>
        <div id="comment-list" className="comment-list" tabIndex={-1}>
          {filtered.map((c) => <Card key={c.id} c={c} query={storeQuery} />)}
          {!list.length && <p className="empty">This PDF has no comments.</p>}
          {list.length > 0 && !filtered.length && <p className="empty">No comments match. Clear the search or choose “All”.</p>}
        </div>
      </div>

      <div id="panelOutline" role="tabpanel" aria-labelledby="tabOutline" className="panel-body" hidden={tab !== 'outline'}>
        <Outline />
      </div>

      <div className="navrow">
        <button type="button" className="btn" title="Previous comment (K)" onClick={() => step(-1)}><Icon name="left" /> <span className="lbl">Previous</span></button>
        <span className="pos">
          <span aria-live="polite">{filtered.length ? `${pos >= 0 ? pos + 1 : '–'} of ${filtered.length}` : '0 of 0'}</span>{' '}
          <span className="muted">{list.length ? `· ${replied} replied${filtered.length !== list.length ? ' · filtered' : ''}` : ''}</span>
        </span>
        <button type="button" className="btn" title="Next comment (J)" onClick={() => step(1)}><span className="lbl">Next</span> <Icon name="right" /></button>
      </div>
    </aside>
  );
}
