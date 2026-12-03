// Genera los iconos PNG de la PWA a partir de public/icons/icon.svg.
// Uso: node scripts/generar-iconos.mjs  (requiere "sharp", que instala Next.js)
import sharp from "sharp";
import { readFile } from "node:fs/promises";

const svg = await readFile(new URL("../public/icons/icon.svg", import.meta.url));
const out = (name) => new URL(`../public/icons/${name}`, import.meta.url).pathname;

for (const size of [192, 512]) {
  await sharp(svg, { density: 300 }).resize(size, size).png().toFile(out(`icon-${size}.png`));
}
// Apple no usa transparencia: fondo verde a sangre (iOS redondea las esquinas).
const square = Buffer.from(
  svg.toString().replace('rx="112"', 'rx="0"'),
);
await sharp(square, { density: 300 }).resize(180, 180).png().toFile(out("apple-touch-icon.png"));

// Maskable: el dibujo dentro de la "zona segura" (80 %) sobre fondo verde completo.
const inner = await sharp(svg, { density: 300 }).resize(400, 400).png().toBuffer();
await sharp({ create: { width: 512, height: 512, channels: 4, background: "#187257" } })
  .composite([{ input: inner, gravity: "center" }])
  .png()
  .toFile(out("icon-maskable-512.png"));

await sharp(svg, { density: 300 }).resize(48, 48).png().toFile(out("favicon-48.png"));
console.log("Iconos generados.");
