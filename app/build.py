#!/usr/bin/env python3
"""Build a single self-contained HTML file from app/index.html.

Every url("fonts/<name>.woff2") in the stylesheet is replaced by a base64
data: URI, so the output opens straight from disk with no other files.
Fonts are not committed to the repository (see .gitignore); put the woff2
files in app/fonts/ before building.

Usage: python3 app/build.py   ->  dist/masaa.html
"""
import base64
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent
SRC = ROOT / "index.html"
OUT = ROOT.parent / "dist" / "masaa.html"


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
    return 0


if __name__ == "__main__":
    sys.exit(main())
