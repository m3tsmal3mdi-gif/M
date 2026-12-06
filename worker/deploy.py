#!/usr/bin/env python3
"""Publish worker/worker.js to Cloudflare Workers through the REST API.

Needs worker/cf.json (not committed): {"account": "...", "name": "masaa-push", "kv": "<namespace id>"}.
First publish also needs worker/vapid.json (not committed): the push key pair as JWK.
The Cloudflare token is sent by the sandbox proxy; elsewhere set CLOUDFLARE_API_TOKEN.
"""
import json, os, pathlib, urllib.request, uuid

ROOT = pathlib.Path(__file__).resolve().parent
CF = json.loads((ROOT / "cf.json").read_text())
TOKEN = os.environ.get("CLOUDFLARE_API_TOKEN", "injected-by-proxy")
API = "https://api.cloudflare.com/client/v4/accounts/" + CF["account"]


def call(method, path, body=None, ctype="application/json", raw=None):
    data = raw if raw is not None else (json.dumps(body).encode() if body is not None else None)
    req = urllib.request.Request(API + path, data=data, method=method, headers={"Authorization": "Bearer " + TOKEN, "Content-Type": ctype})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return json.loads(r.read())
    except urllib.error.HTTPError as e:
        raise SystemExit(e.read().decode())


def main():
    meta = {"main_module": "worker.js", "compatibility_date": "2025-01-01",
            "bindings": [{"type": "kv_namespace", "name": "KV", "namespace_id": CF["kv"]}]}
    vapid = ROOT / "vapid.json"
    if vapid.is_file():
        v = json.loads(vapid.read_text())
        meta["bindings"] += [{"type": "secret_text", "name": "VAPID_PRIVATE", "text": json.dumps(v["private"])},
                             {"type": "plain_text", "name": "VAPID_PUBLIC", "text": v["public"]}]
    else:
        meta["keep_bindings"] = ["secret_text", "plain_text"]
    b = uuid.uuid4().hex
    parts = [("metadata", None, "application/json", json.dumps(meta)),
             ("worker.js", "worker.js", "application/javascript+module", (ROOT / "worker.js").read_text())]
    body = b""
    for name, fn, ct, val in parts:
        body += (f'--{b}\r\nContent-Disposition: form-data; name="{name}"' + (f'; filename="{fn}"' if fn else "") + f'\r\nContent-Type: {ct}\r\n\r\n{val}\r\n').encode()
    body += f"--{b}--\r\n".encode()
    r = call("PUT", f"/workers/scripts/{CF['name']}", raw=body, ctype=f"multipart/form-data; boundary={b}")
    print("script:", r.get("success"), r.get("errors"))
    r = call("PUT", f"/workers/scripts/{CF['name']}/schedules", [{"cron": "* * * * *"}])
    print("cron:", r.get("success"), r.get("errors"))
    r = call("POST", f"/workers/scripts/{CF['name']}/subdomain", {"enabled": True, "previews_enabled": False})
    print("subdomain:", r.get("success"), r.get("errors"))


if __name__ == "__main__":
    main()
