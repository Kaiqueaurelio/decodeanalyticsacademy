#!/usr/bin/env node
/**
 * Regenera as 3 capas estáticas cujo título estava truncado na arte
 * (public/capas/<id>.svg = JPEG 540x720 embutido, sem gerador no repo).
 *
 * Preserva logo e ilustração originais: só repinta a faixa inferior do
 * título com o título inteiro (fonte menor/quebra equilibrada), na mesma
 * identidade (fundo azul-marinho amostrado da própria capa, texto branco
 * negrito centralizado). Idempotente: rodar de novo repinta a mesma faixa.
 *
 * Títulos inteiros conferidos na fonte versionada:
 * - 2f3019d1: migration 20261213080000 ("Arquitetura de Computadores e
 *   Desempenho de CPU: MIPS, CPI e Frequência")
 * - b132f212: docs/relatorios + migration idem ("Introdução às
 *   Ferramentas de Análise de Dados e Gestão de Projetos Operacionais")
 * - b40152e5: public/materiais/b40152e5-....md, H1 ("Resumo para o exame
 *   Arquitetura de Redes de Computadores: Modelos, Protocolos e
 *   Funcionamento") — a arte antiga trazia "resumo para op exame ...".
 *
 * Uso: node scripts/gerar-capas-titulo-inteiro.mjs
 */
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const capasDir = path.join(root, "public", "capas");

const COVERS = [
  {
    id: "2f3019d1-2ce9-4fa7-9e54-5d0f7c605915",
    title: "Arquitetura de Computadores e Desempenho de CPU: MIPS, CPI e Frequência",
    fontSize: 27,
    lines: ["Arquitetura de Computadores", "e Desempenho de CPU:", "MIPS, CPI e Frequência"],
  },
  {
    id: "b132f212-5ede-4522-92d3-b0ead2cd8ce2",
    title: "Introdução às Ferramentas de Análise de Dados e Gestão de Projetos Operacionais",
    fontSize: 27,
    lines: ["Introdução às Ferramentas de", "Análise de Dados e Gestão", "de Projetos Operacionais"],
  },
  {
    id: "b40152e5-2606-4686-9306-9d592c805269",
    title: "Resumo para o exame Arquitetura de Redes de Computadores: Modelos, Protocolos e Funcionamento",
    fontSize: 25,
    lines: ["Resumo para o exame", "Arquitetura de Redes de", "Computadores: Modelos,", "Protocolos e Funcionamento"],
  },
];

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// Geometria da arte original (540x720): ilustração até ~y594, título abaixo.
const W = 540;
const H = 720;
const BAND_TOP = 594;

for (const cover of COVERS) {
  if (cover.lines.join(" ") !== cover.title) {
    throw new Error(`Quebra de linhas não reproduz o título inteiro: ${cover.id}`);
  }
  const file = path.join(capasDir, `${cover.id}.svg`);
  const svg = await readFile(file, "utf8");
  const match = svg.match(/data:image\/jpeg;base64,([A-Za-z0-9+/=]+)/);
  if (!match) throw new Error(`JPEG embutido não encontrado em ${file}`);
  const jpeg = Buffer.from(match[1], "base64");
  const meta = await sharp(jpeg).metadata();
  if (meta.width !== W || meta.height !== H) {
    throw new Error(`Dimensão inesperada em ${cover.id}: ${meta.width}x${meta.height}`);
  }

  // Cor de fundo amostrada do canto inferior da própria capa.
  const corner = await sharp(jpeg)
    .extract({ left: 0, top: H - 4, width: 4, height: 4 })
    .raw()
    .toBuffer();
  const bg = `rgb(${corner[0]},${corner[1]},${corner[2]})`;

  const lineHeight = cover.lines.length >= 4 ? 29 : 32;
  const lastBaseline = 699;
  const firstBaseline = lastBaseline - (cover.lines.length - 1) * lineHeight;
  const overlay = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
    <rect x="0" y="${BAND_TOP}" width="${W}" height="${H - BAND_TOP}" fill="${bg}"/>
    <g fill="#ffffff" font-family="DejaVu Sans, Liberation Sans, Arial, sans-serif" font-size="${cover.fontSize}" font-weight="700" text-anchor="middle">
      ${cover.lines.map((line, i) => `<text x="${W / 2}" y="${firstBaseline + i * lineHeight}">${esc(line)}</text>`).join("\n      ")}
    </g>
  </svg>`);

  const out = await sharp(jpeg)
    .composite([{ input: overlay, left: 0, top: 0 }])
    .jpeg({ quality: 86, mozjpeg: true })
    .toBuffer();

  const wrapped = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1440" viewBox="0 0 1080 1440"><image width="1080" height="1440" href="data:image/jpeg;base64,${out.toString("base64")}"/></svg>`;
  await writeFile(file, wrapped);
  console.log(`${cover.id}.svg  ${svg.length} -> ${wrapped.length} bytes  "${cover.title}"`);
}
