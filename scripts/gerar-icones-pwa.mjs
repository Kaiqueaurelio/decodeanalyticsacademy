#!/usr/bin/env node
/**
 * Gera os ícones do PWA a partir do logo real da Academy (roda no prebuild).
 * O ícone antigo tinha moldura preta enorme, arte pequena e nome duplicado
 * ilegível — parecia apagado. Aqui: só a coruja sobre os livros, grande,
 * sobre fundo azul-marinho/roxo vivo, sem redesenhar a marca.
 */
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const pub = path.join(root, "public");

// Coruja + livros, sem o texto abaixo; leve realce de cor/contraste.
const cropped = await sharp(path.join(pub, "logo-decode.png"))
  .extract({ left: 280, top: 110, width: 470, height: 635 })
  .png()
  .toBuffer();
const owl = await sharp(cropped)
  .trim()
  .modulate({ saturation: 1.12, brightness: 1.03 })
  .sharpen()
  .png()
  .toBuffer();
const owlMeta = await sharp(owl).metadata();
const owlRatio = owlMeta.width / owlMeta.height;

function background(size) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#0a0e2e"/><stop offset="1" stop-color="#301862"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.5" cy="0.48" r="0.42">
      <stop offset="0" stop-color="#00bedc" stop-opacity="0.35"/>
      <stop offset="1" stop-color="#00bedc" stop-opacity="0"/>
    </radialGradient></defs>
    <rect width="${size}" height="${size}" fill="url(#g)"/>
    <rect width="${size}" height="${size}" fill="url(#glow)"/></svg>`;
  return Buffer.from(svg);
}

async function makeIcon(size, fraction, file) {
  const h = Math.round(size * fraction);
  const w = Math.round(h * owlRatio);
  const resized = await sharp(owl).resize(w, h).png().toBuffer();
  await sharp(background(size))
    .composite([{ input: resized, left: Math.round((size - w) / 2), top: Math.round((size - h) / 2) }])
    .png()
    .toFile(path.join(pub, file));
  console.log(file, size);
}

await makeIcon(512, 0.86, "icon-512.png");
await makeIcon(192, 0.86, "icon-192.png");
await makeIcon(512, 0.62, "icon-maskable-512.png");
await makeIcon(180, 0.86, "apple-touch-icon.png");
await makeIcon(32, 0.92, "favicon.png");

await mkdir(path.join(pub, "splash"), { recursive: true });
for (const [w, h] of [[750, 1334], [1170, 2532], [1290, 2796], [1536, 2048]]) {
  const logoH = Math.round(Math.min(w, h) * 0.52);
  const logoW = Math.round(logoH * owlRatio);
  const resized = await sharp(owl).resize(logoW, logoH).png().toBuffer();
  await sharp({ create: { width: w, height: h, channels: 3, background: "#0a0e2e" } })
    .composite([{ input: resized, left: Math.round((w - logoW) / 2), top: Math.round((h - logoH) / 2) }])
    .png()
    .toFile(path.join(pub, "splash", `splash-${w}x${h}.png`));
  console.log(`splash/splash-${w}x${h}.png`);
}
