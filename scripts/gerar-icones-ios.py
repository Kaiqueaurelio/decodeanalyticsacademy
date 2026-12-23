#!/usr/bin/env python3
"""Gera ícone e splash do app iOS a partir do ícone/logo reais da Academy.

Os PNGs gerados não precisam ir para o GitHub (binário); este script os
recria a partir de public/icon-512.png e public/logo-decode.png, igual ao
fluxo do Android (scripts/gerar-icones-android.py). Requer Pillow.
Uso: python3 scripts/gerar-icones-ios.py
"""
from pathlib import Path

from PIL import Image, ImageEnhance

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "ios/App/App/Assets.xcassets"
ICON = Image.open(ROOT / "public/icon-512.png").convert("RGB")
LOGO = Image.open(ROOT / "public/logo-decode.png").convert("RGBA")
BG = (10, 14, 46)  # azul-marinho do ícone novo (#0a0e2e)
OWL = LOGO.crop((280, 110, 750, 745))
OWL = OWL.crop(OWL.getbbox())
OWL = ImageEnhance.Color(OWL).enhance(1.12)
OWL = ImageEnhance.Contrast(OWL).enhance(1.05)

# Ícone da App Store: 1024x1024, sem transparência (exigência da Apple).
icon_dir = ASSETS / "AppIcon.appiconset"
icon_dir.mkdir(parents=True, exist_ok=True)
ICON.resize((1024, 1024), Image.LANCZOS).save(icon_dir / "AppIcon-512@2x.png")

# Splash: logo real centralizado no fundo escuro, 2732x2732 (3 escalas).
splash_dir = ASSETS / "Splash.imageset"
splash_dir.mkdir(parents=True, exist_ok=True)
for name in ("splash-2732x2732.png", "splash-2732x2732-1.png", "splash-2732x2732-2.png"):
    canvas = Image.new("RGBA", (2732, 2732), BG + (255,))
    logo_h = int(2732 * 0.42)
    logo_w = int(logo_h * OWL.width / OWL.height)
    canvas.alpha_composite(
        OWL.resize((logo_w, logo_h), Image.LANCZOS),
        ((2732 - logo_w) // 2, (2732 - logo_h) // 2),
    )
    canvas.convert("RGB").save(splash_dir / name)

print("Ícone e splash iOS gerados a partir do ícone/logo reais da Academy.")
