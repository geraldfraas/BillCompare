# Bill Compare: notes for Claude

Browser tool: two bill-draft PDFs in, differences out. Separate repo from NERedliner (geraldfraas/NE-Redliner), whose PDF reader, layout and word diff it reuses.

## Rules from the owner
- Single self-contained HTML file, runs in the browser, nothing uploaded, no CDN or npm dependencies (the reader is written from scratch).
- Hosted file is `index.html` from `python3 tools/build.py`: doctype, UTF-8, viewport, all non-ASCII escaped (a server announcing the wrong encoding garbled curly quotes and the middle dot).
- Footer: "Your PDFs and edits stay in this browser; nothing is uploaded." No "not an official legislative document" disclaimer.
- Never name the drafting software vendor in code or the repo. Say "the drafting system".

## Audience (11/29/2026)
Not drafters. The tool is for lobbyists and legislative staff who want to understand what an amendment changes. Favor plain wording, clear labels and amendments applied to the bill or to the amendment they amend; drafter notations are not wanted.

## Browsers (11/29/2026)
Only Chromium can be run in the build sandbox (Firefox, WebKit not installed, no network). Edge is Chromium. Checked in Chromium: light, dark, phone, tablet, small window, reduced motion, no horizontal scroll. Needs DecompressionStream and color-mix: Chrome/Edge 111+, Firefox 113+, Safari 16.4+; an older browser gets a message instead of a broken page. Not yet seen in real Firefox or Safari.

## Reading view (11/29/2026)
A "How to read this page" panel (details element, closed by default since 12/27 at the owner's approval) explains loading, colors, sections, context, Not applied, in plain words for staff and lobbyists. No "not official" disclaimer, by the owner's decision.
A long changed section shows each change with the sentence before and after it (at most 40 words either side; `keepSet` in ui.js); the rest is a "... N more words ..." button that opens the whole section, and the toolbar has "Show whole changed sections". Short sections, mostly-changed sections and added/removed sections are always shown whole.

## Decisions (11/6/2026)
- Old/new: two labeled slots plus Swap; nothing is guessed.
- Output: side-by-side view with a change list. 11/29: the owner does NOT want this to become redlining software (no redlined PDF), and does not need a summary of changes. Standard language is ignored by default (checkbox "Ignore standard language"): the cover page, the bill summary ("A BILL FOR AN ACT ...") and the enacting clause ("Be it enacted ..."), via `docSections` option `skipStd`. Other boilerplate (repealer sections, effective dates, emergency clauses) is still compared because it carries real content; add more only if the owner asks.
- Sections matched by content (`matchSections`), renumbering reported separately, cross references "of this act" follow the renumbering (`applyRefMap`).
- v1 compared two drafts of one bill. 11/28: a bill can also be compared with a replacement amendment (see below).

## Facts about the source PDFs
Page 612x792, 10pt, 6pt glyphs, 22pt pitch. Text x=99, indented x=127.8, right edge 538.2; a line ending at x>=537.6 is full, so the paragraph continues. Bills: 2-line header, content-driven page 1 (ends after "Be it enacted..." when it lands there), then 31 lines per page. Amendments: 3-line header, 27 lines on page 1. Underline rule 8.3pt below the character top, strike 4.6pt. Keep a double space after a period, collapse other runs of spaces.
## Replacement amendments (11/28/2026)
An amendment whose first paragraph is "1. Strike the original sections and insert the following new sections:" (or "Strike all after the enacting clause and insert the following:") carries the whole new text. `replacementInfo` detects it; `compareDocs` drops that instruction paragraph, drops the bill's cover and summary (and the amendment's cover), and compares the rest as two drafts, with a note on the page. Other numbered instructions in the same amendment are counted and warned about, not applied. Amendments that only strike/insert at page and line (no replacement), see below: are applied by `amend.js` (below); a bill against such an amendment in the wrong slot order is refused (`blockReason`). Bill in Original, amendment in Revised reads forwards; the opposite order shows a Swap warning. Checked on AM2477 to LB1212 (7-page amendment with 27 lines on page 1; 6-page bill with 6 lines on page 1; both paginations match the PDFs).

## Amendments of every kind (11/28/2026, `src/amend.js`, `src/plain.js`)
Original slot = the text being amended (bill, or an amendment); Revised slot = one bill/amendment to compare as two drafts, OR one or several amendments that are applied to the Original. `planCompare` decides; `applyStack` orders the amendments by the one each says it amends ("(Amendments to AM2602)", "In AM2855, insert the following:") and applies them in turn; `amendInfo` reads one document: kind `replace` (becomes the current text), `instr` (numbered instructions) or `floor` (typed without margin numbers, read by `extractPlain`; its a)/b) items join the pass of the amendment it names).
Instructions understood: `On page P, line L, after/before "x" insert "y"`, `strike "x"`, `strike "x" and insert "y"`, `strike beginning with "a" through "b"`, `Strike section(s) N`, and the floor form `Sec. N, line L after "x" insert the following: "y"`. Page/line refer to the text as printed, so all instructions of one pass are located first and edited afterwards (`applyOps`, text-level splice on the model; new text is underlined). Not understood or not found: listed under Not applied, never guessed. A quoted phrase that occurs more than once on the stated line is also refused ("appears N times"), because the instruction does not say which. Two instructions that touch the same words: the second is refused. Stress tests: `tests/instructions.test.mjs` (LB966). "Renumber the remaining sections accordingly" renumbers the headings in order and the "section(s) N ... of this act" references that point at them (`renumberSections`, applied after the other edits of the pass). Renumbering subsections or paragraphs is not understood.
A chain whose parent is missing is refused (AM1024 amends AM701: load AM701 too; FA1187 needs AM2855). Page/line numbers on the Revised side are rebuilt as if adopted; the Original side keeps the real ones.
Training set (11/28): LB933 <- AM2192 (replaces) <- AM2602 (replaces) <- AM2855 (insert at p1 l14) <- FA1187 (floor, two inserts into AM2602); LB89 <- AM701 (replaces) <- AM1024 (Strike section 1). Tests in `tests/chain.test.mjs`, `amendment-to-amendment.test.mjs`, `instruction.test.mjs`, `replacement.test.mjs`.

Page 1 rule (11/29/2026): the enacting clause ends its page wherever it lands, not only on page 1. LB650 introduced (clause page 2 line 7, Section 1 on page 3, 88 pages) exposed this; `layout.js` now differs from NERedliner on this one line (`tests/page1.test.mjs`). NERedliner has the same page-1-only rule and needs the same fix. Checked on LB966 (short summary: 9 lines, Section 1 starts page 2; pagination matches both PDFs). Amendment page 1 (27 lines) checked on AM2477. LB89 (3-line summary, tall cover, firstTop 300.1) also matches. Long-summary bill LB650 now checked.

## Layout of the code
`src/layout.js`, `reader.js`, `model.js`, `myers.js`: copied from NERedliner, keep unchanged except the enacting-clause break in `layout.js` (above). `compare.js`: `docSections` (model to sections and tokens), `matchSections` (weighted LCS on Dice similarity, then moves, then one-to-one rewrites), `compareDocs` (word diff per matched pair, hunks, stats). `amend.js`, `plain.js`: amendments (above). `ui.js`, `template.html`: the page. `tools/build.py` builds app.html and index.html.

## Hosting (12/2/2026)
- Live at https://compare.cameronstoolkit.com/ (GitHub Pages, branch `main`, domain set by the `CNAME` file in the repo root). Share only this address. The old geraldfraas.github.io/BillCompare/ redirects here.
- Why it moved: Chrome flagged the shared host geraldfraas.github.io as a deceptive site (11/30). Google's Search Console showed no sample pages and no issue on cameronstoolkit.com. A review of the old host was requested 12/2 and was still pending then; do not resubmit while pending. A flag on the new domain would mean a page's content is the trigger.
- DNS is at Cloudflare, every record "DNS only" (grey cloud), because the proxy breaks GitHub's HTTPS certificate. Keep the TXT records for GitHub Pages and Search Console. Search Console has a Domain property for cameronstoolkit.com.
- Added 12/2 so the page reads as legitimate to scanners: a descriptive title, a meta description (both set in `tools/build.py`) and a "part of Cameron's Toolkit" footer. Keep them. The owner wants his own name kept off the pages (12/2), so do not add it back. The owner still does not want a "not official" disclaimer.
- Keep `google37260fda5930d257.html` in the repo root (it verifies the old github.io Search Console property).
- The branch `claude/moved-passages-and-renumbering` is deliberately not merged yet. The owner wants to wait a few days to see the new domain stay clean first.

## Analytics (12/8/2026)
The owner asked for Google Tag Manager (GTM-58H94WWH) on every live page. The build script adds it to `index.html` only, not `app.html`.

## Contact and Ko-fi (12/20/2026)
At the owner's request `tools/build.py` also adds (to `index.html` only, right after the page footer, `FOOT_ACTIONS`) a "Contact" link (mailto:developer@cameronstoolkit.com, subject "Bill Compare"; Cloudflare Email Routing forwards it to the owner) and an "Appropriate Some Funds" button, centered. Hidden when printing. The Ko-fi button is a PLAIN LINK to https://ko-fi.com/K7R42CSOQA. Do NOT use Ko-fi's widget script on this page: an outside script can read the loaded bill drafts, and the owner's rule (12/20) is that the donation button must not run code on pages with confidential information. Version stamp note: the stamp is the last commit touching `src/` or `tools/build.py`, so after committing a build.py change, rebuild and commit `index.html` again.

## Shared look (12/27/2026)
At the owner's approval the page uses the home page (Tactile) theme via the shared toolkit.css / toolkit.js (theme/), with one "Are You Sure?" pop-up style. Screen only; print is unchanged.
