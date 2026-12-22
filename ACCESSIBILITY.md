# Accessibility

PaperNotes was built by and for a reader with low vision. This page says what works and what does
not yet. If something blocks you, please
[open an issue tagged `accessibility`](https://github.com/tomfluff/papernotes/issues/new?labels=accessibility).

## What works

- **Comment text you control:** size (16 to 56 px), font (Atkinson Hyperlegible Next and others
  designed for low vision, sans, serif, mono), line height, letter and word spacing. These change
  the comments only; browser zoom scales the whole interface, and every size is in rem.
- **Themes:** light, dark, two high-contrast themes, sepia and custom colours with a live contrast
  report. Following the system theme also follows the system's increased-contrast setting.
- **PDF page colours:** original, the theme's colours, inverted or a warm tint.
- **Magnifier lens** with adjustable power (also while in use), size and shape (circle, square, a
  wide strip for lines of text). Comment markers are drawn in the lens.
- **Comments in context:** each card shows the highlighted or nearby text and a picture of that part
  of the page, so the comment can be answered without finding it on the page.
- **Nothing over the words:** comment numbers on the pages can be hidden; clicking the highlighted text
  opens its comment instead. Keyboard focus still reaches each number and shows it.
- **Keyboard:** every control is reachable; J / K or Alt+arrows move between comments, R replies,
  / searches comments, Ctrl+F finds in the PDF, L toggles the lens, N the comment numbers. Single-letter keys can be
  turned off for speech input and switch users.
- **Screen readers:** comments are articles named by their number and page; decisions are real
  radio buttons; changes are announced in a polite live region; images have text alternatives.
- **Read aloud** for each comment with a choice of voice and speed.
- **Button size** (32, 44 or 56 px), **focus outline width** and **reduced motion** settings.
- **Phones:** the comments become a bottom sheet in three heights that never covers the page.

## Known gaps

- Excerpts are cut from PDF text runs by position and can be off by a character or two.
- The lens enlarges the rendered page, so at high power on a low page zoom it gets soft.
- Read aloud depends on the browser's voices; some Windows voices fail in some browsers.
- The PDF pages themselves are only as accessible as the PDF: untagged PDFs have no reading order.
