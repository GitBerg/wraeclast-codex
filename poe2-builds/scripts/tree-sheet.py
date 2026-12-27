#!/usr/bin/env python3
"""Monta public/art/tree/skills.webp com os ícones da árvore, a partir das texturas do Path of Building 2.

Uso: python3 scripts/tree-sheet.py <pasta src/TreeData/1_0>   (precisa de: pip install pillow zstandard)
Roda depois de update-data.mjs, que deixa em tree.json o caminho de cada ícone (iconPaths).
"""
import io, json, re, struct, sys
from pathlib import Path
import zstandard
from PIL import Image

SRC = Path(sys.argv[1])
ROOT = Path(__file__).resolve().parent.parent
TREE = ROOT / "data" / "game" / "tree.json"
WIDTH = 2016
SIDE = {64: 48}  # os pequenos ficam em 48 px, os outros em 84: nítidos no zoom, sem pesar

tree = json.loads(TREE.read_text())
paths = tree.pop("iconPaths")
lua = (SRC / "tree.lua").read_text()
where = {}
for m in re.finditer(r'\["(skills_[^"]+\.dds\.zst)"\]=\{(.*?)\n\t\t\}', lua, re.S):
    for e in re.finditer(r'\["([^"]+)"\]=(?:(\d+)|\{(.*?)\})', m[2], re.S):
        where.setdefault(e[1], (m[1], int(e[2] or re.findall(r"=(\d+)", e[3])[-1])))

files = {}
def layer(name, n):
    if name not in files:
        files[name] = zstandard.ZstdDecompressor().stream_reader(open(SRC / name, "rb")).read()
    d = files[name]
    h, w, mips = struct.unpack("<I", d[12:16])[0], struct.unpack("<I", d[16:20])[0], struct.unpack("<I", d[28:32])[0]
    fmt = struct.unpack("<I", d[128:132])[0]
    block = 8 if fmt in (70, 71, 72) else 16
    size = lambda k: max(1, (max(1, w >> k) + 3) // 4) * max(1, (max(1, h >> k) + 3) // 4) * block
    each = sum(size(k) for k in range(mips))
    at = 148 + (n - 1) * each
    head = bytearray(d[:148])
    head[28:32] = struct.pack("<I", 1)          # uma mip só
    head[140:144] = struct.pack("<I", 1)        # uma camada só
    return Image.open(io.BytesIO(bytes(head) + d[at:at + size(0)])).convert("RGBA")

cells, miss = [], []
for p in paths:
    if p not in where:
        miss.append(p)
        cells.append(None)
        continue
    im = layer(*where[p])
    side = SIDE.get(im.width, 84)
    cells.append(im.resize((side, side), Image.LANCZOS))

pos, x, y, row = [None] * len(paths), 0, 0, 0
for i in sorted((i for i, c in enumerate(cells) if c), key=lambda i: -cells[i].width):
    s = cells[i].width
    if x + s > WIDTH:
        x, y, row = 0, y + row, 0
    pos[i] = [x, y, s, s]
    x, row = x + s, max(row, s)
sheet = Image.new("RGBA", (WIDTH, y + row))
for i, c in enumerate(cells):
    if c:
        sheet.paste(c, tuple(pos[i][:2]))
sheet.save(ROOT / "public" / "art" / "tree" / "skills.webp", quality=86, method=6)

# ícone que o PoB não tem: o nó fica sem desenho, em vez de apontar pro lugar errado
new, icons = {}, []
for i, p in enumerate(pos):
    if p:
        new[i] = len(icons)
        icons.append(p)
for n in tree["nodes"].values():
    if "i" in n:
        if n["i"] in new:
            n["i"] = new[n["i"]]
        else:
            del n["i"]
tree["icons"] = icons
tree["sheets"]["skills"] = {"url": "/art/tree/skills.webp", "w": sheet.width, "h": sheet.height}
TREE.write_text(json.dumps(tree, ensure_ascii=False, separators=(",", ":")))
print(f"{len(icons)} ícones em {sheet.width}x{sheet.height}; sem desenho: {len(miss)} {miss[:8]}")
