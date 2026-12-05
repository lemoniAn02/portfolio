"""Export the portfolio as one HTML fragment for an embed host."""

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "src"
OUTPUT = ROOT / "dist" / "artifact.html"
LOCAL_IMPORT = re.compile(r"""(?:from\s+|import\(\s*)['"]\./([\w-]+\.js)['"]""")


def build_artifact():
    html = (ROOT / "index.html").read_text(encoding="utf-8")
    styles = (SOURCE / "portfolio.css").read_text(encoding="utf-8")
    html = html.replace(
        '<link rel="stylesheet" href="./src/portfolio.css">',
        f"<style>\n{styles}</style>",
        1,
    )
    import_map = re.search(r'<script type="importmap">\s*(.*?)\s*</script>', html, re.S)
    imports = json.loads(import_map[1])["imports"]
    three = imports["three"].removesuffix("build/three.module.js")
    modules = {}

    def collect(name):
        if name in modules:
            return
        source = (SOURCE / name).read_text(encoding="utf-8")
        for dependency in LOCAL_IMPORT.findall(source):
            collect(dependency)
        source = source.replace("from 'three';", f"from '{three}+esm';")
        source = re.sub(
            r"from 'three/addons/([^']+)'",
            lambda match: f"from '{imports['three/addons/']}{match[1]}/+esm'",
            source,
        )
        # The embed host serves these identical bytes under a different suffix.
        modules[name] = re.sub(r"(models/[\w-]+)\.glb", r"\1.wasm", source)

    collect("main.js")
    # Libraries and module files are resolved before importing the entry module.
    packed = json.dumps(modules, ensure_ascii=False).replace("</", "<\\/")
    entry = fr"""<script type="module">
const sources = {packed};
const urls = new Map();
for (const [name, source] of Object.entries(sources)) {{
  const resolved = source.replace(
    /((?:from\s+|import\(\s*)['"])\.\/([\w-]+\.js)(?=['"])/g,
    (_, prefix, dependency) => prefix + urls.get(dependency),
  );
  urls.set(name, URL.createObjectURL(new Blob([resolved], {{ type: 'text/javascript' }})));
}}
import(urls.get('main.js'));
</script>"""
    html = html.replace(import_map[0], "", 1)
    desktop_entry = '<script type="module" src="./src/main.js"></script>'
    html = html.replace(desktop_entry, entry, 1)
    html = re.sub(r"<!doctype html>|</?(?:html|head|body)(?: [^>]+)?>", "", html)
    html = re.sub(r'<meta (?:charset|name="viewport")[^>]*>', "", html)

    OUTPUT.parent.mkdir(exist_ok=True)
    OUTPUT.write_text(html.strip() + "\n", encoding="utf-8")
    print("wrote", OUTPUT)


if __name__ == "__main__":
    build_artifact()
