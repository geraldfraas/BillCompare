# Bill Compare: notes for Claude

Owner: Gerald Fraas, Nebraska State Legislature. Browser tool: two bill-draft PDFs in, differences out. Separate repo from NERedliner (geraldfraas/NE-Redliner), whose PDF reader, layout and word diff it reuses.

## Rules from the owner
- Single self-contained HTML file, runs in the browser, nothing uploaded, no CDN or npm dependencies (the reader is written from scratch).
- Hosted file is `index.html` from `python3 tools/build.py`: doctype, UTF-8, viewport, all non-ASCII escaped (a server announcing the wrong encoding garbled curly quotes and the middle dot).
- Footer: "Your PDFs and edits stay in this browser; nothing is uploaded." No "not an official legislative document" disclaimer.
- Never name the drafting software vendor in code or the repo. Say "the drafting system".

## Decisions (11/6/2026)
- Old/new: two labeled slots plus Swap; nothing is guessed.
- Output: side-by-side view with a change list. No redlined PDF or notation list yet.
- Sections matched by content (`matchSections`), renumbering reported separately, cross references "of this act" follow the renumbering (`applyRefMap`).
- v1 compares two drafts of one bill, not a bill with its amendment.

## Facts about the source PDFs
Page 612x792, 10pt, 6pt glyphs, 22pt pitch. Text x=99, indented x=127.8, right edge 538.2; a line ending at x>=537.6 is full, so the paragraph continues. Bills: 2-line header, content-driven page 1 (ends after "Be it enacted..." when it lands there), then 31 lines per page. Amendments: 3-line header, 27 lines on page 1. Underline rule 8.3pt below the character top, strike 4.6pt. Keep a double space after a period, collapse other runs of spaces.
Page 1 rule: checked on LB966 (short summary: 9 lines, Section 1 starts page 2; pagination matches both PDFs). Still unchecked against an amendment pair and a long-summary bill other than NERedliner's LB650 notes.

## Layout of the code
`src/layout.js`, `reader.js`, `model.js`, `myers.js`: copied from NERedliner, keep unchanged. `compare.js`: `docSections` (model to sections and tokens), `matchSections` (weighted LCS on Dice similarity, then moves, then one-to-one rewrites), `compareDocs` (word diff per matched pair, hunks, stats). `ui.js`, `template.html`: the page. `tools/build.py` builds app.html and index.html.
