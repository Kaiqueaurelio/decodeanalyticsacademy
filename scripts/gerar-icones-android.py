#!/usr/bin/env python3
"""Gera ícone e splash do app Android a partir do ícone real da Academy.

Os PNGs gerados não vão para o GitHub (binário); este script os recria a
partir de public/icon-512.png e public/logo-decode.png. Requer Pillow
(pip install pillow). Uso: python3 scripts/gerar-icones-android.py
"""
from pathlib import Path

from PIL import Image, ImageEnhance

ROOT = Path(__file__).resolve().parent.parent
RES = ROOT / "android/app/src/main/res"
ICON = Image.open(ROOT / "public/icon-512.png").convert("RGBA")
LOGO = Image.open(ROOT / "public/logo-decode.png").convert("RGBA")
BG = (10, 14, 46, 255)  # azul-marinho do ícone novo (#0a0e2e)
MASKABLE = Image.open(ROOT / "public/icon-maskable-512.png").convert("RGBA")
# Coruja + livros do logo real, sem texto, com leve realce (splash viva).
OWL = LOGO.crop((280, 110, 750, 745))
OWL = OWL.crop(OWL.getbbox())
OWL = ImageEnhance.Color(OWL).enhance(1.12)
OWL = ImageEnhance.Contrast(OWL).enhance(1.05)

# Ícone legado (quadrado e redondo) por densidade.
for density, size in [("mdpi", 48), ("hdpi", 72), ("xhdpi", 96), ("xxhdpi", 144), ("xxxhdpi", 192)]:
    folder = RES / f"mipmap-{density}"
    folder.mkdir(parents=True, exist_ok=True)
    ICON.resize((size, size), Image.LANCZOS).save(folder / "ic_launcher.png")
    ICON.resize((size, size), Image.LANCZOS).save(folder / "ic_launcher_round.png")
    # Foreground do ícone adaptativo: ícone com respiro (zona segura).
    fg_size = int(size * 108 / 48)
    # Foreground = ícone maskable em tela cheia (arte já na zona segura).
    fg = MASKABLE.resize((fg_size, fg_size), Image.LANCZOS)
    fg.save(folder / "ic_launcher_foreground.png")

# Splash: logo real centralizado no fundo escuro, retrato e paisagem.
splash_sizes = {
    "drawable-port-mdpi": (320, 480), "drawable-port-hdpi": (480, 800),
    "drawable-port-xhdpi": (720, 1280), "drawable-port-xxhdpi": (960, 1600),
    "drawable-port-xxxhdpi": (1280, 1920),
    "drawable-land-mdpi": (480, 320), "drawable-land-hdpi": (800, 480),
    "drawable-land-xhdpi": (1280, 720), "drawable-land-xxhdpi": (1600, 960),
    "drawable-land-xxxhdpi": (1920, 1280),
}
for folder_name, (w, h) in splash_sizes.items():
    folder = RES / folder_name
    folder.mkdir(parents=True, exist_ok=True)
    canvas = Image.new("RGBA", (w, h), BG)
    logo_h = int(min(w, h) * 0.52)
    logo_w = int(logo_h * OWL.width / OWL.height)
    canvas.alpha_composite(OWL.resize((logo_w, logo_h), Image.LANCZOS),
                           ((w - logo_w) // 2, (h - logo_h) // 2))
    canvas.convert("RGB").save(folder / "splash.png")

print("Ícone e splash gerados a partir do ícone/logo reais da Academy.")
