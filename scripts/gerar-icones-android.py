#!/usr/bin/env python3
"""Gera ícone e splash do app Android a partir do ícone real da Academy.

Os PNGs gerados não vão para o GitHub (binário); este script os recria a
partir de public/icon-512.png e public/logo-decode.png. Requer Pillow
(pip install pillow). Uso: python3 scripts/gerar-icones-android.py
"""
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
RES = ROOT / "android/app/src/main/res"
ICON = Image.open(ROOT / "public/icon-512.png").convert("RGBA")
LOGO = Image.open(ROOT / "public/logo-decode.png").convert("RGBA")
BG = (18, 24, 21, 255)  # fundo escuro da Academy (#121815)

# Ícone legado (quadrado e redondo) por densidade.
for density, size in [("mdpi", 48), ("hdpi", 72), ("xhdpi", 96), ("xxhdpi", 144), ("xxxhdpi", 192)]:
    folder = RES / f"mipmap-{density}"
    folder.mkdir(parents=True, exist_ok=True)
    ICON.resize((size, size), Image.LANCZOS).save(folder / "ic_launcher.png")
    ICON.resize((size, size), Image.LANCZOS).save(folder / "ic_launcher_round.png")
    # Foreground do ícone adaptativo: ícone com respiro (zona segura).
    fg_size = int(size * 108 / 48)
    fg = Image.new("RGBA", (fg_size, fg_size), (0, 0, 0, 0))
    inner = int(fg_size * 0.72)
    fg.alpha_composite(ICON.resize((inner, inner), Image.LANCZOS),
                       ((fg_size - inner) // 2, (fg_size - inner) // 2))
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
    logo_w = int(min(w, h) * 0.45)
    logo_h = int(logo_w * LOGO.height / LOGO.width)
    canvas.alpha_composite(LOGO.resize((logo_w, logo_h), Image.LANCZOS),
                           ((w - logo_w) // 2, (h - logo_h) // 2))
    canvas.convert("RGB").save(folder / "splash.png")

print("Ícone e splash gerados a partir do ícone/logo reais da Academy.")
