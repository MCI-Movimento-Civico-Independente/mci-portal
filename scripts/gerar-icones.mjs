// Gera os ícones em PNG a partir de src/app/icon.svg (rode: node scripts/gerar-icones.mjs).
import { readFile } from "node:fs/promises";
import sharp from "sharp";

const svg = await readFile(new URL("../src/app/icon.svg", import.meta.url));
const saida = (nome) => new URL(`../src/app/${nome}`, import.meta.url).pathname;

// Ícone do navegador para quem não lê SVG.
await sharp(svg, { density: 384 }).resize(32, 32).png().toFile(saida("icon.png"));

// Ícone do iPhone: o fundo laranja cobre o quadrado inteiro (o iOS arredonda os cantos sozinho).
const circulo = await sharp(svg, { density: 384 }).resize(180, 180).png().toBuffer();
await sharp({ create: { width: 180, height: 180, channels: 4, background: "#E83C11" } })
  .composite([{ input: circulo }])
  .png()
  .toFile(saida("apple-icon.png"));
