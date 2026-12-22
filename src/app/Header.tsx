import { useStore, replyOf } from './store';
import { Icon, IconBrand } from './icons';
import { PaperMenu } from './PaperMenu';

export function Header() {
  const doc = useStore((s) => s.doc);
  const list = useStore((s) => s.list);
  const replies = useStore((s) => s.replies);
  const replied = list.filter((c) => replyOf(replies, c.id).text).length;
  const open = (dialog: 'settings' | 'export' | 'help') => useStore.setState({ dialog });

  return (
    <header className="header">
      <div className="brand">
        <IconBrand className="brand-mark" />
        <h1>PaperNotes</h1>
      </div>
      {doc && <PaperMenu />}
      <span className="header-spacer" />
      {doc && (
        <span className="count-pill">
          <b className="num">{list.length}</b> {list.length === 1 ? 'comment' : 'comments'} · <b className="num">{replied}</b> replied
        </span>
      )}
      <div className="header-actions">
        {doc && (
          <button type="button" className="btn primary" onClick={() => open('export')} title="Export and share your replies">
            <Icon name="share" /> <span className="btn-label">Export &amp; share</span>
          </button>
        )}
        <button type="button" className="btn icon ghost" aria-label="Help and keyboard shortcuts" title="Help and keyboard shortcuts (?)" aria-haspopup="dialog" onClick={() => open('help')}>
          <Icon name="help" />
        </button>
        <button type="button" className="btn icon ghost" aria-label="Settings" title="Settings" aria-haspopup="dialog" onClick={() => open('settings')}>
          <Icon name="settings" />
        </button>
      </div>
    </header>
  );
}
