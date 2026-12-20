#!/usr/bin/env python3
"""Build app.html (the single self-contained page) and index.html (the copy to put on a web server).

app.html = src/template.html with the scripts in src/ joined into one <script>.
index.html = app.html plus a doctype, a UTF-8 charset and a viewport, with every non-ASCII character escaped
(\\uXXXX inside the script, &#N; elsewhere) so it reads correctly whatever encoding the server announces.
The version (last commit that touched src/, plus the date) is stamped into index.html.

    python3 tools/build.py           write app.html and index.html
    python3 tools/build.py --check   exit 1 if either is out of date
"""
import pathlib, re, subprocess, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
ORDER = ["layout.js", "reader.js", "model.js", "myers.js", "compare.js", "plain.js", "amend.js", "ui.js"]
GTM_HEAD = """<!-- Google Tag Manager -->
<script>(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
})(window,document,'script','dataLayer','GTM-58H94WWH');</script>
<!-- End Google Tag Manager -->
"""
GTM_BODY = """<!-- Google Tag Manager (noscript) -->
<noscript><iframe src="https://www.googletagmanager.com/ns.html?id=GTM-58H94WWH"
height="0" width="0" style="display:none;visibility:hidden"></iframe></noscript>
<!-- End Google Tag Manager (noscript) -->
"""

# Contact link and Ko-fi button, added to index.html only (like GTM), right after the page footer.
FOOT_ACTIONS = """<!-- Contact and Ko-fi -->
<style>.toolkit-actions{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:12px;margin:12px 0 24px}.toolkit-actions a.contact{display:inline-block;background:var(--panel,#fff);color:var(--fg,#1a2230);border:1px solid var(--line,#d5d9e0);border-radius:8px;padding:7px 14px;font-size:14px;line-height:20px;text-decoration:none}.toolkit-actions a.contact:hover{border-color:var(--accent,#1f4e8c)}@media print{.toolkit-actions{display:none}}</style>
<div class="toolkit-actions">
<a class="contact" href="mailto:developer@cameronstoolkit.com?subject=Bill%20Compare">Contact</a>
<script type='text/javascript' src='https://storage.ko-fi.com/cdn/widget/Widget_2.js'></script><script type='text/javascript'>kofiwidget2.init('Appropriate Some Funds', '#72a4f2', 'K7R42CSOQA');kofiwidget2.draw();</script>
</div>
"""

RESET = ("html{box-sizing:border-box}body{margin:0;padding:0}img{max-width:100%}"
         "[hidden]:not([hidden=until-found i]){display:none!important}")

def git(*a):
    try:
        r = subprocess.run(["git", "-C", str(ROOT), *a], capture_output=True, text=True)
        return r.stdout.strip() if r.returncode == 0 else None
    except OSError:
        return None

def version():
    last = git("log", "-1", "--format=%h|%cs", "--", "src", "tools/build.py")
    if not last:
        return "dev"
    h, d = last.split("|")
    dirty = subprocess.run(["git", "-C", str(ROOT), "diff", "--quiet", "HEAD", "--", "src"]).returncode != 0
    return f"{h}{'+edited' if dirty else ''} · {d}"

def app_html():
    tpl = (SRC / "template.html").read_text(encoding="utf-8")
    js = "\n".join((SRC / f).read_text(encoding="utf-8") for f in ORDER)
    if "</script" in js:
        sys.exit("a script contains '</script'")
    return tpl.rstrip() + "\n<script>\n" + js + "</script>\n"

def ascii_safe(html):
    def js(s):
        out = []
        for c in s:
            o = ord(c)
            if o < 128: out.append(c)
            elif o < 0x10000: out.append("\\u%04x" % o)
            else:
                o -= 0x10000; out.append("\\u%04x\\u%04x" % (0xD800 + (o >> 10), 0xDC00 + (o & 0x3FF)))
        return "".join(out)
    out = []
    for p in re.split(r"(<script\b[^>]*>.*?</script>)", html, flags=re.S):
        out.append(js(p) if p.startswith("<script") else "".join(c if ord(c) < 128 else "&#%d;" % ord(c) for c in p))
    return "".join(out)

def index_html(app):
    m = re.match(r"\s*(<title>.*?</title>)\s*", app, re.S)
    title, body = m.group(1), app[m.end():]
    body = re.sub(r'<meta name="claude:viewport-fit-sides"[^>]*>\s*', "", body)
    assert body.count("</footer>") == 1
    body = body.replace("</footer>", "</footer>\n" + FOOT_ACTIONS.rstrip(), 1)
    assert body.count("const APP_VERSION='dev';") == 1
    body = body.replace("const APP_VERSION='dev';", "const APP_VERSION=%r;" % version().replace("'", ""), 1)
    page = ('<!doctype html>\n<html lang="en"><head><meta charset="utf-8">\n' + GTM_HEAD +
            '<meta name="viewport" content="width=device-width,initial-scale=1">'
            '<meta name="description" content="Compare two drafts of a bill, or see what an amendment changes, side by side. '
            'It runs entirely in your browser; your PDFs are never uploaded.">'
            '<meta name="google-site-verification" content="dykJOqxsf8AYA2GyGEf6jFjUCoUlD28qBhCLuat1qf0">' + title +
            "<style>" + RESET + "</style></head><body>\n" + GTM_BODY + body.rstrip() + "\n</body></html>\n")
    return ascii_safe(page)

if __name__ == "__main__":
    app = app_html(); idx = index_html(app)
    targets = {ROOT / "app.html": (app, "utf-8"), ROOT / "index.html": (idx, "ascii")}
    if "--check" in sys.argv:
        bad = [p.name for p, (t, e) in targets.items() if not p.exists() or p.read_text(encoding=e) != t]
        if bad: sys.exit("out of date: " + ", ".join(bad) + "  (run python3 tools/build.py)")
        print("app.html and index.html are up to date")
    else:
        for p, (t, e) in targets.items():
            p.write_text(t, encoding=e, newline="\n"); print(f"wrote {p.name}: {len(t):,} bytes")
