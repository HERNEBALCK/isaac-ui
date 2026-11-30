from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED, ZipInfo
import hashlib

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"
VERSION = "0.1.0"
FILES = (
    "index.html", "package.json", "README.md", "LICENSE", "ATTRIBUTION.md",
    "SKILL.md", "AI_USAGE.md", "agents/openai.yaml",
    "demo/demo.css", "demo/demo.js", "js/isaac.js", "js/isaac.d.ts", "styles/isaac.css",
    "references/assets.md", "references/components.md", "scripts/serve.mjs",
    "scripts/index_assets.py", "scripts/check.py", "scripts/package.py", "scripts/requirements.txt",
    "tests/browser.mjs",
    "assets/fonts/CREDITS.md", "assets/fonts/FusionPixel-OFL.txt",
    "assets/fonts/fusion-pixel-10px-monospaced-latin.otf.woff2",
    "assets/fonts/fusion-pixel-10px-monospaced-zh_hans.otf.woff2",
    "assets/fonts/LICENSES/ark-pixel/OFL.txt", "assets/fonts/LICENSES/boutique-bitmap-9x9/OFL.txt",
    "assets/fonts/LICENSES/galmuri/LICENSE.txt",
)
DIST.mkdir(exist_ok=True)
output = DIST / f"isaac-ui-{VERSION}-source.zip"
temporary = output.with_suffix(".tmp")
with ZipFile(temporary, "w", ZIP_DEFLATED) as archive:
    for relative in sorted(FILES):
        info = ZipInfo("isaac-ui/" + relative)
        archive.writestr(info, (ROOT / relative).read_bytes(), compress_type=ZIP_DEFLATED)
with ZipFile(temporary) as archive:
    if archive.testzip() or set(archive.namelist()) != {"isaac-ui/" + p for p in FILES}:
        raise RuntimeError("Source package verification failed.")
temporary.replace(output)
digest = hashlib.sha256(output.read_bytes()).hexdigest()
output.with_suffix(".zip.sha256").write_text(f"{digest}  {output.name}\n", encoding="ascii")
print(f"{output.name}  {digest}")
