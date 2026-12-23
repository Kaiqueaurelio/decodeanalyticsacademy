#!/usr/bin/env python3
"""Gera os ícones do PWA a partir do logo real da Academy.

O ícone antigo tinha moldura preta enorme, arte pequena no centro e o nome
duplicado em texto ilegível — parecia apagado na tela inicial. Este script
usa só a coruja sobre os livros (sem texto, sem redesenhar a marca), grande
sobre fundo azul-marinho/roxo vivo, com leve realce de cor/contraste.
Uso: python3 scripts/gerar-icones-pwa.py  (requer Pillow)
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageEnhance, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
PUBLIC = ROOT / "public"

logo = Image.open(PUBLIC / "logo-decode.png").convert("RGBA")
# Coruja + livros, sem o texto abaixo (ilegível em tamanho de ícone).
owl = logo.crop((280, 110, 750, 745))
owl = owl.crop(owl.getbbox())
owl = ImageEnhance.Color(owl).enhance(1.12)
owl = ImageEnhance.Contrast(owl).enhance(1.05)
owl = ImageEnhance.Sharpness(owl).enhance(1.15)


def background(size: int) -> Image.Image:
    small = Image.new("RGB", (64, 64))
    px = small.load()
    for y in range(64):
        for x in range(64):
            t = (x + y) / 126
            px[x, y] = (int(10 + 38 * t), int(14 + 10 * t), int(46 + 52 * t))
    return small.resize((size, size), Image.BILINEAR).convert("RGBA")


def make_icon(size: int, fraction: float, path: Path) -> None:
    canvas = background(size)
    glow = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    r = size * 0.36
    ImageDraw.Draw(glow).ellipse(
        [size / 2 - r, size / 2 - r, size / 2 + r, size / 2 + r],
        fill=(0, 190, 220, 70),
    )
    canvas.alpha_composite(glow.filter(ImageFilter.GaussianBlur(size * 0.08)))
    h = int(size * fraction)
    w = int(h * owl.width / owl.height)
    canvas.alpha_composite(
        owl.resize((w, h), Image.LANCZOS), ((size - w) // 2, (size - h) // 2)
    )
    canvas.convert("RGB").save(path, optimize=True)
    print(path.relative_to(ROOT), size)


make_icon(512, 0.86, PUBLIC / "icon-512.png")
make_icon(192, 0.86, PUBLIC / "icon-192.png")
# Maskable: arte dentro da zona segura (círculo central de 80%).
make_icon(512, 0.62, PUBLIC / "icon-maskable-512.png")
make_icon(180, 0.86, PUBLIC / "apple-touch-icon.png")
make_icon(32, 0.92, PUBLIC / "favicon.png")

# Splash do iOS (apple-touch-startup-image), tamanhos mais comuns.
splash_dir = PUBLIC / "splash"
splash_dir.mkdir(exist_ok=True)
for w, h in [(750, 1334), (1170, 2532), (1290, 2796), (1536, 2048)]:
    canvas = Image.new("RGBA", (w, h), (10, 14, 46, 255))
    logo_h = int(min(w, h) * 0.52)
    logo_w = int(logo_h * owl.width / owl.height)
    canvas.alpha_composite(
        owl.resize((logo_w, logo_h), Image.LANCZOS),
        ((w - logo_w) // 2, (h - logo_h) // 2),
    )
    canvas.convert("RGB").save(splash_dir / f"splash-{w}x{h}.png", optimize=True)
    print(f"public/splash/splash-{w}x{h}.png")

print("Ícones do PWA gerados a partir do logo real da Academy.")
