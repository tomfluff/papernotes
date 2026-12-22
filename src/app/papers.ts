// The papers kept in this browser: a record and the PDF itself in IndexedDB, replies in localStorage.
import type { Replies } from '@/features/pdf/export';

export interface Paper {
  id: string;
  /** The PDF's permanent id. Two commented copies of one paper can share it. */
  fingerprint: string;
  /** The PDF's id for this saved version, and its size: together they tell such copies apart. */
  version: string | null;
  size: number;
  name: string;
  fileName: string;
  comments: number;
  openedAt: number;
}

let opening: Promise<IDBDatabase> | undefined;
const db = () => (opening ??= new Promise((resolve, reject) => {
  const r = indexedDB.open('papernotes', 1);
  r.onupgradeneeded = () => {
    r.result.createObjectStore('papers', { keyPath: 'id' });
    r.result.createObjectStore('files');
  };
  r.onsuccess = () => resolve(r.result);
  r.onerror = () => reject(r.error);
}));

/** Runs requests in one transaction; resolves with the returned request's result once it is committed. */
async function run<T>(mode: IDBTransactionMode, fn: (papers: IDBObjectStore, files: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const tx = (await db()).transaction(['papers', 'files'], mode);
  return new Promise((resolve, reject) => {
    tx.onabort = tx.onerror = () => reject(tx.error);
    const req = fn(tx.objectStore('papers'), tx.objectStore('files'));
    tx.oncomplete = () => resolve(req.result);
  });
}

/** Most recently opened first. Empty when the browser blocks storage. */
export const listPapers = async () =>
  (await run<Paper[]>('readonly', (p) => p.getAll()).catch(() => [])).sort((a, b) => b.openedAt - a.openedAt);
export const getFile = (id: string) => run<Blob | undefined>('readonly', (_p, f) => f.get(id));
export const putPaper = (paper: Paper, file?: Blob) => run('readwrite', (p, f) => { if (file) f.put(file, paper.id); return p.put(paper); });
export const removePaper = (id: string) => run('readwrite', (p, f) => { f.delete(id); return p.delete(id); });

const key = (id: string) => `papernotes:${id}`;
export function savedReplies(id: string): Replies {
  return (JSON.parse(localStorage.getItem(key(id)) || '{}') as { replies?: Replies }).replies ?? {};
}
export const saveReplies = (id: string, replies: Replies) => localStorage.setItem(key(id), JSON.stringify({ replies }));
export const removeReplies = (id: string) => localStorage.removeItem(key(id));

/** The paper to reopen on the next visit. */
const ACTIVE = 'papernotes-active';
export const activePaper = () => localStorage.getItem(ACTIVE);
export const setActivePaper = (id: string | null) => (id ? localStorage.setItem(ACTIVE, id) : localStorage.removeItem(ACTIVE));

/** The kept paper this PDF is, or an id for a new one. A different copy of a kept paper never replaces it. */
export function identify(papers: Paper[], fingerprint: string, version: string | null, size: number): { known?: Paper; id: string } {
  const copies = papers.filter((p) => p.fingerprint === fingerprint);
  const known = copies.find((p) => p.version === version && p.size === size);
  return { known, id: known?.id ?? (copies.length ? `${fingerprint}.${version ?? ''}.${size}` : fingerprint) };
}
