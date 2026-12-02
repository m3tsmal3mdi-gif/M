#!/usr/bin/env python3
"""Rewrites a zip so every stored (uncompressed) entry starts on a 4-byte boundary, as Android requires.
Usage: zipalign.py in.apk out.apk"""
import sys
import zipfile

src, dst = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(src) as zin, zipfile.ZipFile(dst, "w") as zout:
    for info in zin.infolist():
        data = zin.read(info)
        new = zipfile.ZipInfo(info.filename, date_time=info.date_time)
        new.compress_type = info.compress_type
        new.external_attr = info.external_attr
        if info.compress_type == zipfile.ZIP_STORED:
            # local header is 30 bytes + name + extra; pad the extra field so the data lands on a multiple of 4
            pos = zout.fp.tell() + 30 + len(info.filename.encode("utf-8"))
            new.extra = b"\0" * ((4 - pos % 4) % 4)
        zout.writestr(new, data)
