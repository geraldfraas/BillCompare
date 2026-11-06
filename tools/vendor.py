#!/usr/bin/env python3
"""One-time helper: copy the reusable pieces out of NERedliner's app.html into src/.
Usage: python3 tools/vendor.py /path/to/NE-Redliner/app.html
The copies in src/ are the source of truth from then on."""
import pathlib, sys
src = pathlib.Path(sys.argv[1]).read_text(encoding="utf-8")
out = pathlib.Path(__file__).resolve().parent.parent / "src"
def cut(a, b, incl_b=False):
    i = src.index(a); j = src.index(b, i)
    return src[i:j + (len(b) if incl_b else 0)]
parts = {
 "layout.js": cut("/* ---------- layout engine ---------- */", "/* every text item on a page"),
 "reader.js": cut("const PDFR=(()=>{", "return {readAll};\n})();", True) + "\n",
 "model.js":  cut("const PRESET={", "async function modelFromPDF(u8){return extractModel(await PDFR.readAll(u8));}", True) + "\n",
 "myers.js":  cut("/* word alignment (Myers", "/* the notations"),
}
for name, body in parts.items():
    (out / name).write_text("/* Reused from NERedliner (app.html), unchanged. */\n" + body, encoding="utf-8")
    print(name, len(body))
