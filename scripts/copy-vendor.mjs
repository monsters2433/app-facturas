// Copia a public/vendor los archivos que el navegador descarga para leer facturas
// (OCR de Tesseract y lector de PDF), así no dependen de ningún CDN externo.
import { cpSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const root = join(dirname(new URL(import.meta.url).pathname), "..");
const out = join(root, "public", "vendor");
const pkgDir = (name) => dirname(require.resolve(`${name}/package.json`));

rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, "tesseract", "lang"), { recursive: true });

cpSync(join(pkgDir("tesseract.js"), "dist", "worker.min.js"), join(out, "tesseract", "worker.min.js"));
const core = pkgDir("tesseract.js-core");
for (const f of readdirSync(core)) {
  if (f.startsWith("tesseract-core") && f.includes("lstm") && (f.endsWith(".js") || f.endsWith(".wasm"))) {
    cpSync(join(core, f), join(out, "tesseract", f));
  }
}
cpSync(
  join(pkgDir("@tesseract.js-data/spa"), "4.0.0_best_int", "spa.traineddata.gz"),
  join(out, "tesseract", "lang", "spa.traineddata.gz"),
);
cpSync(join(pkgDir("pdfjs-dist"), "build", "pdf.worker.min.mjs"), join(out, "pdf.worker.min.mjs"));
console.log("vendor copiado en public/vendor");
