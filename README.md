# PaperNotes

Read the comments on a PDF next to the text they point at, reply to each one, and export the
replies for your co-authors.

**Live:** https://sechayk.com/papernotes/

Everything runs in your browser. There is no server, no account and no upload. PDFs are read on
your machine; papers and replies are kept in your browser's storage until you delete them, so papers
under review never leave it. The page loads Google Analytics for anonymous page-view counts; no paper, comment or
reply is ever sent.

## What it does

- **Opens a commented PDF** and lists every comment (highlights with notes, sticky notes, highlights
  alone) with a number shown on the page and on its card. Earlier replies in the PDF are threaded
  under their comment; review-state bookkeeping ("Accepted set by …") is hidden. An empty highlight
  placed next to a note becomes that note's anchor text.
- **Shows each comment in context:** the highlighted or nearby text, and a picture of that part of
  the page with the comment marked.
- **Replies and decisions** (To do, Won't do, Discuss, Done, Partly done, Will do, Noted) per
  comment, saved as you type.
- **Several papers:** the paper menu in the header switches between the papers kept in this browser,
  and adds, renames or deletes them. The last one reopens on your next visit.
- **Search and filter** comments, their context and replies; collapse cards; jump between comments;
  see how many comments each section of the outline holds.
- **Read aloud** any comment.
- **Exports:** a self-contained web page report, a Word document, the PDF with your replies written
  in as threaded replies (Acrobat, Preview, Zotero), Markdown, a spreadsheet, and a review file that
  another PaperNotes user can open next to the same PDF, read only.
- **Accessibility settings** for the comment text, themes, page colours, a magnifier lens and more.
  See [ACCESSIBILITY.md](ACCESSIBILITY.md).

## Development

```sh
pnpm install
pnpm dev            # http://localhost:5173/papernotes/
pnpm test           # unit tests (vitest; Node 24)
pnpm test:e2e       # Playwright, builds and serves the production bundle first
pnpm build          # typecheck + production build into dist/
pnpm demo-paper     # regenerate the synthetic demo paper in public/demo
```

The Vite `base` is `/papernotes/`. Set `VITE_BASE=/` to build for a user page or a custom domain.
PDF.js loads fonts, colour profiles and decoders at run time; `vite.config.ts` copies them from
`pdfjs-dist` into `public/pdfjs` (git-ignored) so they ship with the site.

### Layout

```
src/
  app/          shell, header, footer, dialogs, settings, store, actions
  features/
    pdf/        comment extraction (pure, unit tested), PDF.js glue, exporters
    viewer/     PDF.js page viewer, markers on the pages, lens
    comments/   comment panel, cards, read aloud
    landing/    first screen
tests/unit      vitest
tests/e2e       Playwright, asserting the interaction rules in CLAUDE.md
public/         synthetic demo paper, favicon, .nojekyll
```

## License

AGPL-3.0-only. See [LICENSE](LICENSE). Bundled fonts (Atkinson Hyperlegible, Lexend, OpenDyslexic,
Inter, Source Sans 3, Noto Sans, Source Serif 4, Literata, Merriweather) are under the SIL Open
Font License 1.1, via Fontsource. PDF.js is Apache-2.0; docx and pdf-lib are MIT.
