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
- v1 compared two drafts of one bill. 11/28: a bill can also be compared with a replacement amendment (see below).

## Facts about the source PDFs
Page 612x792, 10pt, 6pt glyphs, 22pt pitch. Text x=99, indented x=127.8, right edge 538.2; a line ending at x>=537.6 is full, so the paragraph continues. Bills: 2-line header, content-driven page 1 (ends after "Be it enacted..." when it lands there), then 31 lines per page. Amendments: 3-line header, 27 lines on page 1. Underline rule 8.3pt below the character top, strike 4.6pt. Keep a double space after a period, collapse other runs of spaces.
## Replacement amendments (11/28/2026)
An amendment whose first paragraph is "1. Strike the original sections and insert the following new sections:" (or "Strike all after the enacting clause and insert the following:") carries the whole new text. `replacementInfo` detects it; `compareDocs` drops that instruction paragraph, drops the bill's cover and summary (and the amendment's cover), and compares the rest as two drafts, with a note on the page. Other numbered instructions in the same amendment are counted and warned about, not applied. Amendments that only strike/insert at page and line (no replacement) are NOT supported: `blockReason` (ui.js) refuses the comparison and explains why, instead of showing the amendment's few words against the whole bill. AM1024 to LB89 ("1. Strike section 1.") is an example, and it amends committee amendment AM701, which would also be needed. Bill in Original, amendment in Revised reads forwards; the opposite order shows a Swap warning. Checked on AM2477 to LB1212 (7-page amendment with 27 lines on page 1; 6-page bill with 6 lines on page 1; both paginations match the PDFs).

## Amendment to an amendment (11/28/2026)
`childOf(child,parent)` recognises an instruction-only amendment whose header says it amends a replacement amendment (AM1024 "(Amendments to Standing Committee amendments, AM701)" amends AM701 to LB89). `amendedModel` applies "Strike section(s) N" to the parent; `compareDocs(parent, amended)` shows the parent as it stands against the parent as amended, in whichever slot order. Page and line numbers on the amended side are rebuilt (as if adopted); sections are not renumbered. Any other instruction (e.g. "Renumber the remaining sections") is listed and blocks the comparison. Not done: applying a child amendment on top of the bill itself (bill + AM701 + AM1024), and "On page N, line M" instructions. Tests: `tests/amendment-to-amendment.test.mjs` (AM701, AM1024), `tests/instruction.test.mjs` (LB89, AM1024).

Page 1 rule: checked on LB966 (short summary: 9 lines, Section 1 starts page 2; pagination matches both PDFs). Amendment page 1 (27 lines) checked on AM2477. LB89 (3-line summary, tall cover, firstTop 300.1) also matches. Still unchecked against a long-summary bill.

## Layout of the code
`src/layout.js`, `reader.js`, `model.js`, `myers.js`: copied from NERedliner, keep unchanged. `compare.js`: `docSections` (model to sections and tokens), `matchSections` (weighted LCS on Dice similarity, then moves, then one-to-one rewrites), `compareDocs` (word diff per matched pair, hunks, stats). `ui.js`, `template.html`: the page. `tools/build.py` builds app.html and index.html.
