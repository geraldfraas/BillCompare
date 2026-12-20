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
- In a long changed section only each change and the sentence before and after it are shown; click "more words" or tick "Show whole changed sections" for the rest.
- A section that kept its words but moved is reported as moved. A paragraph split or join is one marker and does not flag the words around it.
- Standard language is ignored by default (checkbox "Ignore standard language"): the cover page, the bill summary ("A BILL FOR AN ACT ...") and the enacting clause ("Be it enacted ..."). Untick it to compare them too.
- Page and line numbers come from rebuilding the pagination exactly as the drafting system lays it out (see `src/layout.js`). Each loaded file is checked against its own PDF (lines per page); a mismatch shows a warning.

## Amendments
Put the text being amended in Original (a bill, or an earlier amendment) and the amendment or amendments in Revised; several files can be added at once, in any order, and are applied in the order they amend each other.
- A replacement amendment ("Strike the original sections and insert the following new sections") becomes the new text. Its instruction line, and the bill's cover and summary, are left out of the comparison.
- Instruction amendments are applied: insert / strike / strike and insert after or before quoted words at a page and line, "strike beginning with ... through ...", "Strike section N" and "Renumber the remaining sections accordingly" (section headings and "of this act" references follow).
- Floor amendments (typed without margin numbers) are read too; they add instructions to the amendment they name.
- If an amendment's parent is not loaded (AM1024 amends AM701), the tool says which file to add. Instructions it cannot find or does not understand are listed under "Not applied", never guessed. The Revised side's page and line numbers are rebuilt as if the amendments were adopted.

## Not done yet
- Amendment instructions other than the ones listed above (for example renumbering subsections or paragraphs, or "Correct the operative date").
- Moves of single paragraphs inside a section: they show as a delete and an insert.
- Resolutions and other document types may read wrong; ask for samples.

## Not planned
- Output as drafter notations (`strike "x" and insert "y."`). Bill Compare is for lobbyists and legislative staff who want to see what changed, so it shows changes side by side in plain wording. NERedliner is the tool that writes drafter notations.

## Tests
`node tests/instructions.test.mjs` (amendment instruction forms), `node tests/chain.test.mjs` (LB933 chain), `node tests/replacement.test.mjs` (AM2477 and LB1212 in `$BILLS2`), `node tests/engine.test.mjs` (engine, needs `LB966.pdf` and the redline in `$BILLS`, default `/mnt/user-data/uploads`), `node tests/e2e.mjs` (Chromium via Playwright), `node tests/perf.mjs`. The PDFs themselves are not in the repo.
