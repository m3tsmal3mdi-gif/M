#!/usr/bin/env python3
"""Publish dist/app/ to Firebase Hosting through its REST API (no Firebase CLI needed).

The site is the project id in app/firebase-config.json. The request needs a Google access token with the
firebase.hosting scope; in the cloud workspace it is added to each request by the network proxy, so this
script sends a placeholder. Elsewhere set FIREBASE_ACCESS_TOKEN.

Usage: python3 app/build.py && python3 app/deploy.py
"""
import gzip
import hashlib
import json
import os
import pathlib
import sys
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent
APP = ROOT.parent / "dist" / "app"
API = "https://firebasehosting.googleapis.com/v1beta1"
TOKEN = os.environ.get("FIREBASE_ACCESS_TOKEN", "injected-by-proxy")

# The page and the service worker are always checked for updates; the rest may be cached for an hour.
CONFIG = {"headers": [
    {"glob": "**/@(index.html|sw.js|cloud.js|manifest.webmanifest)", "headers": {"Cache-Control": "no-cache"}},
    {"glob": "/", "headers": {"Cache-Control": "no-cache"}},
    {"glob": "**/*.@(js|png)", "headers": {"Cache-Control": "public, max-age=3600"}},
    {"glob": "voice/*.mp3", "headers": {"Cache-Control": "public, max-age=86400"}},
]}


def call(method, url, body=None, raw=None, ctype="application/json"):
    data = raw if raw is not None else (json.dumps(body).encode() if body is not None else None)
    req = urllib.request.Request(url, data=data, method=method,
                                 headers={"Authorization": "Bearer " + TOKEN, "Content-Type": ctype})
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            txt = r.read().decode() or "{}"
    except urllib.error.HTTPError as e:
        sys.exit(f"{method} {url} -> {e.code}\n{e.read().decode()[:800]}")
    return json.loads(txt)


def main():
    site = json.loads((ROOT / "firebase-config.json").read_text())["projectId"]
    files, blobs = {}, {}
    for f in sorted(x for x in APP.rglob("*") if x.is_file()):
        gz = gzip.compress(f.read_bytes(), mtime=0)
        h = hashlib.sha256(gz).hexdigest()
        files["/" + f.relative_to(APP).as_posix()] = h
        blobs[h] = gz
    ver = call("POST", f"{API}/sites/{site}/versions", {"config": CONFIG})["name"]
    pop = call("POST", f"{API}/{ver}:populateFiles", {"files": files})
    for h in pop.get("uploadRequiredHashes", []):
        call("POST", pop["uploadUrl"] + "/" + h, raw=blobs[h], ctype="application/octet-stream")
    call("PATCH", f"{API}/{ver}?update_mask=status", {"status": "FINALIZED"})
    call("POST", f"{API}/sites/{site}/releases?versionName={ver}")
    print(f"published {len(files)} files -> https://{site}.web.app")


if __name__ == "__main__":
    main()
