#!/usr/bin/env python3
"""Build a single self-contained HTML file from app/index.html.

Every url("fonts/<name>.woff2") in the stylesheet is replaced by a base64
data: URI, so the output opens straight from disk with no other files.
Fonts are not committed to the repository (see .gitignore); put the woff2
files in app/fonts/ before building.

Usage: python3 app/build.py   ->  dist/masaa.html  (one file, opens from disk)
                                ->  dist/app/        (installable web app: upload the folder to any HTTPS host)
"""
import base64
import hashlib
import shutil
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent
SRC = ROOT / "index.html"
OUT = ROOT.parent / "dist" / "masaa.html"
APP = ROOT.parent / "dist" / "app"
PWA = ROOT / "pwa"


def main() -> int:
    html = SRC.read_text(encoding="utf-8")
    missing = []

    def inline(m: re.Match) -> str:
        path = ROOT / "fonts" / m.group(1)
        if not path.is_file():
            missing.append(m.group(1))
            return m.group(0)
        data = base64.b64encode(path.read_bytes()).decode("ascii")
        return f'url("data:font/woff2;base64,{data}")'

    html = re.sub(r'url\("fonts/([\w.-]+\.woff2)"\)', inline, html)
    if missing:
        print("missing fonts (system fallback will be used):", ", ".join(missing), file=sys.stderr)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(html, encoding="utf-8")
    print(f"wrote {OUT} ({OUT.stat().st_size // 1024} KB)")
    build_app(html)
    return 0


def build_app(html: str) -> None:
    """The same page plus a manifest and a service worker, so it installs and runs offline."""
    head = ('<link rel="manifest" href="manifest.webmanifest">'
            '<link rel="icon" href="icon-192.png">'
            '<link rel="apple-touch-icon" href="apple-touch-icon.png">'
            '<meta name="mobile-web-app-capable" content="yes">'
            '<meta name="apple-mobile-web-app-capable" content="yes">'
            '<meta name="apple-mobile-web-app-title" content="مسعى">')
    reg = ("<script>if('serviceWorker' in navigator&&(location.protocol==='https:'||location.hostname==='localhost'))"
           "addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}))</script>")
    page = html.replace("img-src data:;", "img-src data: 'self'; manifest-src 'self'; worker-src 'self'; connect-src 'self';", 1)
    page = page.replace("</title>", "</title>" + head, 1).replace("</body>", reg + "</body>", 1)
    if APP.exists():
        shutil.rmtree(APP)
    APP.mkdir(parents=True)
    (APP / "index.html").write_text(page, encoding="utf-8")
    version = "masaa-" + hashlib.sha256(page.encode("utf-8")).hexdigest()[:12]
    for f in PWA.iterdir():
        if f.name == "sw.js":
            (APP / f.name).write_text(f.read_text(encoding="utf-8").replace("__VERSION__", version), encoding="utf-8")
        else:
            shutil.copy(f, APP / f.name)
    print(f"wrote {APP}/ ({version})")


if __name__ == "__main__":
    sys.exit(main())
