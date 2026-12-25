"""Build a static site with a separate download for the derivative map data."""
from io import BytesIO
from pathlib import Path
import os
import re
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED, ZIP_STORED

root = Path(__file__).resolve().parents[1]
output = root.parent / "灯都古镇-V1.3-发布包.zip"
data = root / "data"

# Distribute the map layers and their source notes, excluding build files,
# scene renders and any local reference images.
paths = [root / "SOURCES.md", root / "THIRDPARTY.txt", root / "LICENSE"]
paths.extend(p for p in data.iterdir() if p.suffix in {".json", ".geojson", ".md"})
paths.extend(p for p in (data / "history").iterdir() if p.suffix in {".json", ".webp"})
payload = BytesIO()
with ZipFile(payload, "w", ZIP_DEFLATED, compresslevel=9) as bundle:
    for path in sorted(paths):
        name = path.relative_to(root).as_posix()
        contents = path.read_bytes()
        if path.suffix == ".md":
            # The website package omits the development scripts.
            contents = re.sub(r"\[([^\]]+)\]\(((?:\.\./)?src/[^)]+)\)", r"\1（\2）", contents.decode("utf-8"))
        # A fixed timestamp prevents needless changes to the checked-in data ZIP.
        bundle.writestr(ZipInfo(name), contents, compress_type=ZIP_DEFLATED, compresslevel=9)

# The online page loads backup renders, satellite images and the models of
# people, trees and cars from media/.
html = (root / "dist/online.html").read_text(encoding="utf-8")
folder = root / "dist/media"
media = sorted(p for p in folder.rglob("*") if p.is_file())
marker = "<!--RELEASE_DATA-->"
if html.count(marker) != 1:
    raise ValueError("Missing release download slot in index.html")
repo = "https://github.com/Blake-Deng/Guzhen-Zhongshan"
# Only public account handles go into the page. No git names or email addresses.
accounts = {"Blake-Deng"}
roster = os.getenv("MAP_CONTRIBUTORS")
if roster and Path(roster).is_file():
    for handle in Path(roster).read_text(encoding="utf-8").splitlines():
        if re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9-]{0,38}", handle) and handle != "web-flow":
            accounts.add(handle)
profiles = " · ".join(
    f'<a href="https://github.com/{name}" target="_blank" rel="noopener">@{name}</a>'
    for name in sorted(accounts, key=str.casefold)
)
link = (
    '<p><a href="guzhen-data.zip" download>下载地图数据、来源说明与许可</a>（ZIP）</p>'
    f'<p><a href="{repo}" target="_blank" rel="noopener">GitHub 源码</a> · '
    f'<a href="{repo}/issues/new?template=map-correction.yml" target="_blank" rel="noopener">提交地图纠错</a></p>'
    f'<p><a href="{repo}/discussions" target="_blank" rel="noopener">街坊讨论区</a> · '
    f'<a href="{repo}/blob/main/CONTRIBUTING.md" target="_blank" rel="noopener">参与共建</a></p>'
    '<details id="contributors"><summary>地图贡献者</summary>'
    f'<p style="overflow-wrap:anywhere">{profiles}</p>'
    f'<p><a href="{repo}/blob/main/CONTRIBUTORS.md" target="_blank" rel="noopener">共建者名单与署名</a> · '
    f'<a href="{repo}/graphs/contributors" target="_blank" rel="noopener">GitHub 贡献记录</a></p></details>'
)
page = html.replace(marker, link).encode("utf-8")
docs = root / "docs"
docs.mkdir(exist_ok=True)
(docs / ".nojekyll").touch()
(docs / "index.html").write_bytes(page)
(docs / "guzhen-data.zip").write_bytes(payload.getvalue())
for path in media:
    copy = docs / "media" / path.relative_to(folder)
    copy.parent.mkdir(parents=True, exist_ok=True)
    copy.write_bytes(path.read_bytes())
# 社交平台分享卡片用的预览图（1200×630，约 180 KB），对应 template.html 里的 og:image。
(docs / "preview.jpg").write_bytes((root / "data" / "备用视图" / "share.jpg").read_bytes())
with ZipFile(output, "w", ZIP_DEFLATED, compresslevel=9) as site:
    site.writestr("index.html", page)
    site.writestr("guzhen-data.zip", payload.getvalue(), compress_type=ZIP_STORED)
    for path in media:
        site.writestr(f"media/{path.relative_to(folder).as_posix()}", path.read_bytes(), compress_type=ZIP_STORED)
print(output, output.stat().st_size, "bytes")
