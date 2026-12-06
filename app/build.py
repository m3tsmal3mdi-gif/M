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
import json
import shutil
import subprocess
import pathlib
import re
import sys
import time

ROOT = pathlib.Path(__file__).resolve().parent
SRC = ROOT / "index.html"
OUT = ROOT.parent / "dist" / "masaa.html"
APP = ROOT.parent / "dist" / "app"
PWA = ROOT / "pwa"
SYNC = ROOT / "sync"
SEED = ROOT / "seed.json"  # personal schedule pack, not committed; added once on the person's devices
VOICE = ROOT / "voice"  # the announcer's reminder clips, not committed (they name the person's own tasks)
PUSHCFG = ROOT / "push-config.json"  # not committed: address and public key of the reminder relay
FIREBASE = ROOT / "firebase-config.json"  # not committed; without it the app is built with no sync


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
    # a new version takes over as soon as it is cached: the page reloads once (after any open dialog closes),
    # and returning to the app checks for a newer version, since an app resumed from the background never reloads
    reg = ("<script>if('serviceWorker' in navigator&&(location.protocol==='https:'||location.hostname==='localhost')){"
           "const sw=navigator.serviceWorker,had=!!sw.controller;let gone=false;"
           "addEventListener('load',()=>sw.register('sw.js').catch(()=>{}));"
           "sw.addEventListener('controllerchange',()=>{if(!had||gone)return;gone=true;"
           "const go=()=>document.querySelector('dialog[open]')?setTimeout(go,4000):location.reload();go()});"
           "document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')"
           "sw.getRegistration().then(r=>r&&r.update()).catch(()=>{})})}</script>")
    cloud = FIREBASE.is_file()
    if cloud:
        # Google sign-in and the database need these addresses; the data sent there is encrypted on the device.
        csp = ("default-src 'none'; style-src 'unsafe-inline'; script-src 'self' 'unsafe-inline' https://apis.google.com https://www.gstatic.com; "
               "img-src data: 'self' https://*.googleusercontent.com; media-src 'self'; font-src 'self' data:; manifest-src 'self'; worker-src 'self'; "
               "connect-src 'self' https://*.googleapis.com https://apis.google.com; "
               "frame-src https://*.firebaseapp.com https://*.web.app https://accounts.google.com")
        page = re.sub(r'(http-equiv="Content-Security-Policy" content=")[^"]*', lambda m: m.group(1) + csp, html, count=1)
        cfg = json.loads(FIREBASE.read_text(encoding="utf-8"))
        boot = "<script>window.MASAA_BUILD=" + str(int(time.time() * 1000)) + ";window.MASAA_FIREBASE=" + json.dumps(cfg) + "</script><script src=\"cloud.js\" async></script>"
        page = page.replace('<div id="toast"', boot + '<div id="toast"', 1)
        if SEED.is_file():
            seed = json.dumps(json.loads(SEED.read_text(encoding="utf-8")), ensure_ascii=False).replace("</", "<\\/")
            page = page.replace('<div id="toast"', "<script>window.MASAA_SEED=" + seed + "</script>" + '<div id="toast"', 1)
    else:
        page = html.replace("img-src data:;", "img-src data: 'self'; media-src 'self'; manifest-src 'self'; worker-src 'self'; connect-src 'self';", 1)
    pushcfg = json.loads(PUSHCFG.read_text(encoding="utf-8")) if PUSHCFG.is_file() else None
    if pushcfg:
        page = page.replace("connect-src 'self'", "connect-src 'self' " + pushcfg["url"], 1)
        page = page.replace('<div id="toast"', "<script>window.MASAA_PUSH=" + json.dumps(pushcfg) + "</script>" + '<div id="toast"', 1)
    clips = sorted(VOICE.glob("*.mp3")) if VOICE.is_dir() else []
    if clips:
        page = page.replace('<div id="toast"', "<script>window.MASAA_VOICE=" + json.dumps([c.stem for c in clips]) + "</script>" + '<div id="toast"', 1)
    page = page.replace("</title>", "</title>" + head, 1).replace("</body>", reg + "</body>", 1)
    if APP.exists():
        shutil.rmtree(APP)
    APP.mkdir(parents=True)
    if cloud:
        esb = SYNC / "node_modules" / ".bin" / "esbuild"
        if not esb.exists():
            raise SystemExit("run: (cd app/sync && npm install) first")
        subprocess.run([str(esb), str(SYNC / "cloud.js"), "--bundle", "--minify", "--format=iife", "--target=es2020",
                        "--legal-comments=none", "--log-level=warning", "--outfile=" + str(APP / "cloud.js")], check=True)
    (APP / "index.html").write_text(page, encoding="utf-8")
    for f in PWA.iterdir():
        if f.name != "sw.js":
            shutil.copy(f, APP / f.name)
    if clips:
        (APP / "voice").mkdir()
        for f in clips:
            shutil.copy(f, APP / "voice" / f.name)
    # the cache version follows every shipped file, so any change reaches installed copies
    digest = hashlib.sha256()
    for f in sorted(x for x in APP.rglob("*") if x.is_file()):
        digest.update(f.relative_to(APP).as_posix().encode() + f.read_bytes())
    version = "masaa-" + digest.hexdigest()[:12]
    for f in PWA.iterdir():
        if f.name == "sw.js":
            extra = (", './cloud.js'" if cloud else "") + "".join(f", './voice/{f.name}'" for f in clips)
            (APP / f.name).write_text(f.read_text(encoding="utf-8").replace("__VERSION__", version).replace("/*EXTRA*/", extra), encoding="utf-8")
    print(f"wrote {APP}/ ({version}{', with sync' if cloud else ''}{f', {len(clips)} voice clips' if clips else ''})")


if __name__ == "__main__":
    sys.exit(main())
