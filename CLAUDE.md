# PaperNotes

Static React + TypeScript + Vite app deployed to GitHub Pages at `/papernotes/`. Fully client
side: no server, no API keys. Sister tool of SlideNotes (same tokens, header, footer, settings
patterns). Before changing the card, panel or viewer, read the interaction rules below; each one
came from the author's own use, and `tests/e2e/review.spec.ts` asserts them.

## Interaction rules the author asked for

- A card's collapsed or expanded state is the reader's choice. Selecting, navigating, filtering and
  replying never expand or collapse a card. Unplanned visual change is overwhelming.
- Typing a reply or picking a decision on a card that is not current makes it current but does
  not move the PDF. Only the number button, the context image, a marker and Previous / Next scroll it.
- Editing a reply does not refilter the list, so a card never vanishes while you type in it.
- Decisions: To do, Won't do and Discuss are chips; the rest sit under More.
- The card header is one bar: number in the comment's own PDF colour, what and page, author and
  short date, decision icon, play / pause (stop appears to its left only while playing), collapse.
  No playback timeline.
- Comment markers keep the comment's colour on hover and in the lens.
- Comment numbers can be hidden (toolbar, Settings, N) because they cover words. Then highlighted text
  is what you click; clicking it works with numbers shown too, and never blocks selecting text.
  A note with no highlight keeps a hollow ring.
- Going to a comment scrolls the PDF and the list, never the document itself (`.card` is positioned so
  its hidden radio buttons cannot stretch the page).
- Clicking a current comment again (marker, highlighted text, card, card number) deselects it and moves nothing;
  Next and Previous carry on from it. Clicks around the reply controls never deselect.
- The PDF toolbar is always one row; groups that do not fit go under More (`useOverflow.ts`). Turning the lens on
  moves no other button.
- In Settings, previews sit below their controls, and nothing changes size or place while a slider is dragged.
- Clicking a marker while the Outline tab is open switches to Comments and focuses the card.
- Previous, position and Next sit on one row at the bottom of the panel.
- Spacing, size and font settings apply to the comments only; browser zoom scales the interface.
- Icons with short labels, not text-only buttons.

## Commands

- `pnpm dev`, `pnpm build` (typecheck + build), `pnpm test` (vitest, needs Node 24),
  `pnpm test:e2e` (Playwright against the production preview at the real base path).
- `pnpm demo-paper` regenerates `public/demo/demo-paper.pdf`. The demo paper is synthetic; never
  commit a real or unpublished paper. The e2e tests depend on its comments.

## Conventions

- Papers live in IndexedDB (`src/app/papers.ts`: record + PDF); replies in localStorage as
  `papernotes:<paper id>`, keyed by PDF annotation id. The paper id is the PDF fingerprint, with version
  and size added when a different copy of a kept paper is opened, so copies never share replies.
- Review files carry `app: 'papernotes'`; `isReviewFile` also accepts the prototype's `paper-review`.
- PDF.js owns the page DOM: markers are plain DOM in `viewerCore.ts`, not React.
- Pure comment logic lives in `src/features/pdf/comments.ts` (no PDF.js import) so it runs in vitest.
- Design tokens: `src/styles/tokens.css` (shared with SlideNotes) and `themes.css` (high contrast,
  sepia). Sizes are rem. `#d27cf7` is the dark-theme accent only; light uses `#7b2cbf`.
- Every interactive element needs an accessible name; announce state changes with `announce`.
  Keep `ACCESSIBILITY.md` honest when behaviour changes.
