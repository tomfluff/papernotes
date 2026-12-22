import { useEffect, useRef, type ReactNode } from 'react';
import { useStore } from './store';
import { Icon } from './icons';

/** A native modal dialog: focus trap, Esc and the backdrop come from the browser. */
export function Modal({ name, title, className = '', children, foot }: {
  name: 'settings' | 'export' | 'help'; title: string; className?: string; children: ReactNode; foot?: ReactNode;
}) {
  const open = useStore((s) => s.dialog === name);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  const close = () => useStore.setState({ dialog: null });
  return (
    <dialog ref={ref} className={`dlg ${className}`} aria-labelledby={`${name}-title`} onClose={close}>
      <div className="dialog-head">
        <h2 id={`${name}-title`}>{title}</h2>
        <button type="button" className="btn icon ghost" aria-label="Close" title="Close" onClick={close}><Icon name="close" /></button>
      </div>
      {open && <div className="dialog-body">{children}</div>}
      {open && foot && <div className="dialog-foot">{foot}</div>}
    </dialog>
  );
}
