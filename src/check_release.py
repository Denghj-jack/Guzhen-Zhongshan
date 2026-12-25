"""Check the new map, its embedded model and the public data ZIP."""
import base64
import gzip
import json
from pathlib import Path
import re
from zipfile import ZipFile

root = Path(__file__).resolve().parents[1]
site = root / "docs"
page = (site / "index.html").read_text(encoding="utf-8")
offline = (root / "dist/index.html").read_text(encoding="utf-8")

for text in (page, offline):
    for marker in ("/*BUNDLE*/", "<!--DATA_LICENSE-->"):
        if marker in text:
            raise ValueError(f"Unresolved template marker {marker}")
# The offline page embeds the scene; the online page loads the same bytes from media/.
match = re.search(r'const PACK="([^"]+)"', offline)
if not match:
    raise ValueError("Missing embedded model in the offline page")
packed = base64.b64decode(match[1], validate=True)
linked = re.search(r'PACK_URL="([^"]+)"', page)
if not linked or not (site / linked[1]).is_file():
    raise ValueError("Missing scene file for the online page")
if (site / linked[1]).read_bytes() != packed:
    raise ValueError("Online scene file differs from the offline page")
scene = json.loads(gzip.decompress(packed))
if not scene["build"] or not scene["timeline"]["frames"]:
    raise ValueError("Missing buildings or historical layers")

# The offline page carries every image inline; the online page links to media/.
for name in ("STILLS", "ARCHIVE"):
    if re.search(rf'const {name}=\["(?!data:)', offline):
        raise ValueError(f"Offline page must embed {name}")
    linked = re.search(rf'const {name}=(\[[^\]]*\])', page)
    if not linked:
        raise ValueError(f"Missing {name} in online page")
    for url in json.loads(linked[1]):
        if url.startswith("data:") or not (site / url).is_file():
            raise ValueError(f"Missing published image {url}")

# People, trees and cars: names mapped to files online, to data URLs offline.
linked, inline = (re.search(r"const STREET=(\{[^}]*\})", text) for text in (page, offline))
if not linked or not inline:
    raise ValueError("Missing street models")
linked, inline = json.loads(linked[1]), json.loads(inline[1])
if linked.keys() != inline.keys() or not {"people.bin", "plants.bin", "cars.bin"} <= linked.keys():
    raise ValueError("Street models differ between the pages")
for name, url in linked.items():
    if not (site / url).is_file():
        raise ValueError(f"Missing published street model {url}")
    if base64.b64decode(inline[name].split(",", 1)[1]) != (site / url).read_bytes():
        raise ValueError(f"Offline page has another version of {name}")

if "<!--RELEASE_DATA-->" in page:
    raise ValueError("Missing published download links")
for link in ('href="guzhen-data.zip"', '/discussions"', '/CONTRIBUTORS.md"', 'id="contributors"'):
    if link not in page:
        raise ValueError(f"Missing community or data link {link}")

with ZipFile(site / "guzhen-data.zip") as archive:
    corrupt = archive.testzip()
    if corrupt:
        raise ValueError(f"Corrupt ZIP member {corrupt}")
    required = {"LICENSE", "SOURCES.md", "THIRDPARTY.txt", "data/model.json",
                "data/history/timeline.json", "data/lanes.json", "data/district-places.json"}
    required.update(f"data/history/{year}.webp" for year in scene["timeline"]["frames"])
    missing = required.difference(archive.namelist())
    if missing:
        raise ValueError(f"Missing ZIP members {sorted(missing)}")
    for name in archive.namelist():
        if name.endswith((".json", ".geojson", ".webp")) and archive.read(name) != (root / name).read_bytes():
            raise ValueError(f"Stale data in ZIP: {name}")
    print(f"Map and offline HTML verified. ZIP contains {len(archive.namelist())} files.")
