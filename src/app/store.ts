import { create } from 'zustand';
import type { PDFDocumentProxy } from '@/features/pdf/pdf';
import type { OutlineNode } from '@/features/pdf/pdf';
import type { PdfComment } from '@/features/pdf/comments';
import type { Paper } from './papers';
import { EMPTY_REPLY, type Replies, type Reply } from '@/features/pdf/export';

export type Sheet = 'peek' | 'half' | 'full';

export interface ReviewState {
  /** Papers kept in this browser, most recent first. */
  papers: Paper[];
  /** The open paper; replies are stored under it. */
  paperId: string;
  doc: PDFDocumentProxy | null;
  fileName: string;
  fingerprint: string;
  docTitle: string;
  list: PdfComment[];
  all: PdfComment[];
  byId: Map<string, PdfComment>;
  outline: OutlineNode[] | null;
  /** The reader's own replies, or someone else's while their review file is open. */
  replies: Replies;
  /** Set while viewing someone else's review file: the reader's own replies, kept aside. */
  ownReplies: Replies | null;
  readOnlyNote: string;
  currentId: string | null;
  /** Cards showing only their header and first lines. The reader's choice; nothing else changes it. */
  collapsed: Set<string>;
  query: string;
  filter: string;
  /** The list as last filtered. Editing a reply does not refilter, so a card never vanishes mid-typing. */
  filtered: PdfComment[];
  tab: 'comments' | 'outline';
  sheet: Sheet;
  speech: { id: string; paused: boolean } | null;
  announcement: { text: string; n: number };
  loading: string;
  dialog: null | 'settings' | 'export' | 'help';
}

export const useStore = create<ReviewState>()(() => ({
  papers: [], paperId: '',
  doc: null, fileName: '', fingerprint: '', docTitle: '',
  list: [], all: [], byId: new Map(), outline: null,
  replies: {}, ownReplies: null, readOnlyNote: '',
  currentId: null, collapsed: new Set(), query: '', filter: 'all', filtered: [],
  tab: 'comments', sheet: 'half', speech: null,
  announcement: { text: '', n: 0 }, loading: '', dialog: null,
}));
export const state = () => useStore.getState();
export const setState = useStore.setState;

export const replyOf = (replies: Replies, id: string): Reply => replies[id] ?? EMPTY_REPLY;
export const isReadOnly = (s: ReviewState) => s.ownReplies !== null;

/** Polite live-region message; the counter makes a repeated message speak again. */
export const announce = (text: string) => setState((s) => ({ announcement: { text, n: s.announcement.n + 1 } }));
