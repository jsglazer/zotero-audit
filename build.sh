#!/usr/bin/env bash
# Packages zotero-audit.xpi and writes its version, download link and hash to update.json.
# Files must be at the archive root, not inside a folder.
# Output is byte-for-byte reproducible (uncompressed, fixed timestamps and modes), so a rebuild of the same sources never invalidates a published update_hash.
set -e
cd "$(dirname "$0")"
python3 - <<'PY'
import hashlib, json, zipfile

XPI = "zotero-audit.xpi"
FILES = [
    "manifest.json",
    "bootstrap.js",
    "chrome.manifest",
    "LICENSE",
    "chrome/content/audit.html",
    "chrome/content/helpers.js",
]

with zipfile.ZipFile(XPI, "w", zipfile.ZIP_STORED) as z:
    for name in FILES:
        info = zipfile.ZipInfo(name, (2026, 1, 1, 0, 0, 0))
        info.create_system = 3
        info.external_attr = 0o100644 << 16
        with open(name, "rb") as f:
            z.writestr(info, f.read())

with open("manifest.json") as f:
    manifest = json.load(f)
zotero = manifest["applications"]["zotero"]
version = manifest["version"]
with open(XPI, "rb") as f:
    digest = hashlib.sha512(f.read()).hexdigest()

update = {
    "version": version,
    "update_link": f"{manifest['homepage_url']}/releases/download/{version}/{XPI}",
    "update_hash": f"sha512:{digest}",
    "applications": {
        "zotero": {k: zotero[k] for k in ("strict_min_version", "strict_max_version")}
    },
}
with open("update.json", "w") as f:
    json.dump({"addons": {zotero["id"]: {"updates": [update]}}}, f, indent=2)
    f.write("\n")
PY
echo "Built zotero-audit.xpi"
