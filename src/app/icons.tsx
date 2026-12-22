import type { SVGProps } from 'react';

// Line icons on a 24px grid in the style of Tabler Icons; the decision icons double as
// the decision's mark in card headers, so the same shape means the same thing everywhere.
const PATHS = {
  play: <path d="M7 4v16l13 -8z" fill="currentColor" />,
  pause: <><rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor" /><rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor" /></>,
  stop: <rect x="5" y="5" width="14" height="14" rx="2" fill="currentColor" />,
  left: <path d="M15 6l-6 6l6 6" />,
  right: <path d="M9 6l6 6l-6 6" />,
  up: <path d="M6 15l6 -6l6 6" />,
  down: <path d="M6 9l6 6l6 -6" />,
  minus: <path d="M5 12h14" />,
  plus: <path d="M12 5v14M5 12h14" />,
  collapse: <path d="M7 4l5 5l5 -5M7 20l5 -5l5 5" />,
  expand: <path d="M7 9l5 -5l5 5M7 15l5 5l5 -5" />,
  's-open': <circle cx="12" cy="12" r="8" />,
  's-done': <path d="M5 12l5 5l10 -10" />,
  's-partial': <><circle cx="12" cy="12" r="8" /><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor" /></>,
  's-willdo': <><circle cx="12" cy="12" r="8" /><path d="M12 8v4l3 2" /></>,
  's-wontdo': <path d="M18 6l-12 12M6 6l12 12" />,
  's-discuss': <path d="M8 9h8M8 13h6M18 4a3 3 0 0 1 3 3v8a3 3 0 0 1 -3 3h-5l-5 3v-3h-2a3 3 0 0 1 -3 -3v-8a3 3 0 0 1 3 -3z" />,
  's-noted': <path d="M10 12a2 2 0 1 0 4 0a2 2 0 0 0 -4 0M21 12c-2.4 4 -5.4 6 -9 6c-3.6 0 -6.6 -2 -9 -6c2.4 -4 5.4 -6 9 -6c3.6 0 6.6 2 9 6" />,
  close: <path d="M18 6l-12 12M6 6l12 12" />,
  edit: <path d="M4 20h4l10.5 -10.5a2.8 2.8 0 0 0 -4 -4l-10.5 10.5v4M13.5 6.5l4 4" />,
  trash: <path d="M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2 -2l1 -12M9 7v-3h6v3" />,
  eye: <path d="M10 12a2 2 0 1 0 4 0a2 2 0 0 0 -4 0M21 12c-2.4 4 -5.4 6 -9 6c-3.6 0 -6.6 -2 -9 -6c2.4 -4 5.4 -6 9 -6c3.6 0 6.6 2 9 6" />,
  'eye-off': <path d="M10.6 10.6a2 2 0 0 0 2.8 2.8M16.7 16.7a8.7 8.7 0 0 1 -4.7 1.3c-3.6 0 -6.6 -2 -9 -6c1.3 -2.1 2.7 -3.7 4.3 -4.7M10.1 6.2a9 9 0 0 1 1.9 -.2c3.6 0 6.6 2 9 6c-.7 1.1 -1.4 2.1 -2.1 2.9M3 3l18 18" />,
  check: <path d="M5 12l5 5l10 -10" />,
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  lens: <><circle cx="10" cy="10" r="7" /><path d="M21 21l-6 -6M7 10h6M10 7v6" /></>,
  folder: <path d="M5 19l2.757 -7.351a1 1 0 0 1 .936 -.649h12.307a1 1 0 0 1 .986 1.164l-.996 5.211a2 2 0 0 1 -1.964 1.625h-14.026a2 2 0 0 1 -2 -2v-11a2 2 0 0 1 2 -2h4l3 3h7a2 2 0 0 1 2 2v2" />,
  upload: <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2 -2v-2M7 9l5 -5l5 5M12 4v12" />,
  share: <><circle cx="6" cy="12" r="3" /><circle cx="18" cy="6" r="3" /><circle cx="18" cy="18" r="3" /><path d="M8.7 10.7l6.6 -3.4M8.7 13.3l6.6 3.4" /></>,
  download: <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2 -2v-2M7 11l5 5l5 -5M12 4v12" />,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M10.3 3h3.4l.5 2.5a7 7 0 0 1 1.8 1.1l2.4 -.9l1.7 2.9l-1.9 1.7a7 7 0 0 1 0 2.2l1.9 1.7l-1.7 2.9l-2.4 -.9a7 7 0 0 1 -1.8 1.1l-.5 2.5h-3.4l-.5 -2.5a7 7 0 0 1 -1.8 -1.1l-2.4 .9l-1.7 -2.9l1.9 -1.7a7 7 0 0 1 0 -2.2l-1.9 -1.7l1.7 -2.9l2.4 .9a7 7 0 0 1 1.8 -1.1z" /></>,
  help: <><circle cx="12" cy="12" r="9" /><path d="M9.4 9.6a2.6 2.6 0 1 1 3.7 2.4c-.8 .5 -1.1 1 -1.1 1.8" /><circle cx="12" cy="17" r=".6" fill="currentColor" /></>,
  shield: <><path d="M12 3l7.5 2.7v5.6c0 4.4 -3.2 7.8 -7.5 9.7c-4.3 -1.9 -7.5 -5.3 -7.5 -9.7v-5.6z" /><path d="M9 12l2.2 2.2l4.3 -4.3" /></>,
  'text-smaller': <path d="M4 19v-10.5a3.5 3.5 0 1 1 7 0v10.5M4 13h7M15 13h6" />,
  'text-bigger': <path d="M4 19v-10.5a3.5 3.5 0 1 1 7 0v10.5M4 13h7M18 10v6M15 13h6" />,
  volume: <path d="M15 8a5 5 0 0 1 0 8M17.7 5a9 9 0 0 1 0 14M6 15h-2a1 1 0 0 1 -1 -1v-4a1 1 0 0 1 1 -1h2l3.5 -4.5a.8 .8 0 0 1 1.5 .5v14a.8 .8 0 0 1 -1.5 .5l-3.5 -4.5" />,
  reset: <path d="M20 11a8.1 8.1 0 0 0 -15.5 -2M4 5v4h4M4 13a8.1 8.1 0 0 0 15.5 2M20 19v-4h-4" />,
  back: <path d="M9 14l-4 -4l4 -4M5 10h11a4 4 0 1 1 0 8h-1" />,
  keyboard: <><rect x="2" y="6" width="20" height="12" rx="2" /><path d="M6 10v.01M10 10v.01M14 10v.01M18 10v.01M6 14v.01M18 14v.01M10 14h4" /></>,
  search: <><circle cx="10" cy="10" r="7" /><path d="M21 21l-6 -6" /></>,
} as const;
export type IconName = keyof typeof PATHS;

export const Icon = ({ name, ...p }: { name: IconName } & SVGProps<SVGSVGElement>) => (
  <svg className="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" {...p}>
    {PATHS[name]}
  </svg>
);

/** The PaperNotes mark: a page with a folded corner and a comment dot, in the brand accent. */
export const IconBrand = (p: SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" {...p}>
    <path d="M5 2h10l5 5v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z" fill="var(--accent)" />
    <path d="M7 9h8M7 12.5h6" stroke="var(--accent-ink)" strokeWidth="1.6" strokeLinecap="round" />
    <circle cx="16" cy="17" r="2.6" fill="var(--accent-ink)" />
  </svg>
);
