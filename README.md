# Bill Compare

Upload two drafts of the same bill (PDFs from the drafting system) and see the differences, word by word, side by side.
One self-contained HTML page. It runs entirely in the browser: nothing is uploaded, and there are no CDN or npm dependencies.

- `index.html`: the file to put on a web server (doctype, UTF-8, viewport, every non-ASCII character escaped).
- `app.html`: the same page without the shell, for a viewer that adds its own.
- `src/`: the source. `layout.js`, `reader.js`, `model.js` and `myers.js` are reused unchanged from NERedliner; `compare.js` is the comparison; `ui.js` and `template.html` are the page.
- `python3 tools/build.py` rebuilds `app.html` and `index.html` (`--check` exits 1 if they are stale). Run it after every change in `src/` and commit both.

## Use
Drop the original draft in "Original (old)" and the later draft in "Revised (new)" (Swap exchanges them). The view lists the sections side by side; unchanged sections are collapsed. The Changes list on the right gives each difference with the page and line in the old and the new draft; Next / Previous (or j / k) walk through them.

## What is compared
- Words only. Struck-through text counts as deleted and is left out; underline, bold and red are ignored. A trailing `, ; : .` is its own token. A double space after a period is kept, any other run of spaces collapses.
- Running headers, `-n-` page numbers and margin line numbers are excluded. A change page attached to an opened PDF is ignored.
- Sections ("Section 1.", "Sec. 2.") are matched by content, not position, so an inserted section does not make every later one differ. A section whose number changed is reported as renumbered. Internal references that end in "of this act" ("Sections 1 to 6 of this act") follow the renumbering, so they are not false differences.
- A section that kept its words but moved is reported as moved. A paragraph split or join is one marker and does not flag the words around it.
- The cover page (title, "Introduced by ...") is compared as one more block.
- Page and line numbers come from rebuilding the pagination exactly as the drafting system lays it out (see `src/layout.js`). Each loaded file is checked against its own PDF (lines per page); a mismatch shows a warning.

## Bill and replacement amendment
Put the bill in Original and an amendment that strikes the original sections (or everything after the enacting clause) and inserts new text in Revised. The instruction line, the bill's cover and the summary are left out and a note says so; the rest is compared like two drafts.

## Amendment to an amendment
Load the parent amendment (for example AM701) and the amendment that amends it (AM1024) in either slot. "Strike section N" is applied to the parent and the parent as it stands is compared with the parent as amended. Other instructions are listed and not applied.

## Not done yet
- Amendments that edit the bill by page and line ("On page 2, line 27, strike ..."). Only replacement amendments are compared; the others are refused with an explanation.
- Moves of single paragraphs inside a section: they show as a delete and an insert.
- Output as a redlined PDF or as drafter notations (`strike "x" and insert "y."`). NERedliner's `changeList` has the notation wording and can be added.
- Resolutions and other document types may read wrong; ask for samples.

## Tests
`node tests/replacement.test.mjs` (AM2477 and LB1212 in `$BILLS2`), `node tests/engine.test.mjs` (engine, needs `LB966.pdf` and the redline in `$BILLS`, default `/mnt/user-data/uploads`), `node tests/e2e.mjs` (Chromium via Playwright), `node tests/perf.mjs`. The PDFs themselves are not in the repo.
