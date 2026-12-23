# Recorta os retratos de classe e ascendência das folhas de 4500x3000.
# Abrir a folha inteira pra mostrar um retrato de 150 px custava ~54 MB de memória por classe e travava a troca de tela.
# Saída em poe2-builds/public/art/cut: <nome>.webp (900), <nome>-s.webp (360) e <nome>-bg.webp (fundo já desfocado).
import json, os, re
from PIL import Image, ImageEnhance, ImageFilter
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
art = json.load(open(os.path.join(root, "data/game/art.json"), encoding="utf8"))
out = os.path.join(root, "../poe2-builds/public/art/cut")  # a arte vai no pacote do Codex
os.makedirs(out, exist_ok=True)
sheets = {}
for kind in ("classes", "asc"):
    for name, a in art[kind].items():
        img = sheets.get(a["file"]) or sheets.setdefault(a["file"], Image.open(os.path.join(root, "data/art", a["file"])).convert("RGB"))
        c = img.crop((a["x"], a["y"], a["x"] + a["s"], a["y"] + a["s"]))
        slug = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
        big = c.resize((900, 900), Image.LANCZOS)
        big.save(os.path.join(out, slug + ".webp"), quality=86)
        c.resize((360, 360), Image.LANCZOS).save(os.path.join(out, slug + "-s.webp"), quality=86)
        if kind == "classes":
            big.resize((320, 320), Image.LANCZOS).filter(ImageFilter.GaussianBlur(9)).save(os.path.join(out, slug + "-bg.webp"), quality=80)
print(len(os.listdir(out)), "arquivos em poe2-builds/public/art/cut")
