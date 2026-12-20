/**
 * Escáner de documentos 100 % en el navegador, sin dependencias:
 * detección de bordes, corrección de perspectiva, mejora de contraste y PDF.
 */

export type Point = { x: number; y: number };
/** Esquinas en orden: arriba-izq, arriba-dcha, abajo-dcha, abajo-izq. */
export type Quad = [Point, Point, Point, Point];
export type ScanMode = "color" | "bn";

const MAX_SIDE = 2000;

/** Carga la foto respetando la orientación EXIF y la reduce a un tamaño manejable. */
export async function loadImageToCanvas(file: Blob): Promise<HTMLCanvasElement> {
  let source: CanvasImageSource;
  let w: number;
  let h: number;
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    source = bmp;
    w = bmp.width;
    h = bmp.height;
  } catch {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      source = img;
      w = img.naturalWidth;
      h = img.naturalHeight;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(w, h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  canvas.getContext("2d")!.drawImage(source, 0, 0, canvas.width, canvas.height);
  if ("close" in source && typeof source.close === "function") source.close();
  return canvas;
}

export function defaultQuad(w: number, h: number): Quad {
  const mx = w * 0.08;
  const my = h * 0.08;
  return [
    { x: mx, y: my },
    { x: w - mx, y: my },
    { x: w - mx, y: h - my },
    { x: mx, y: h - my },
  ];
}

/** Umbral de Otsu sobre un histograma de 256 niveles. */
export function otsuThreshold(hist: number[] | Uint32Array, total: number): number {
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sumB = 0;
  let wB = 0;
  let best = 0;
  let threshold = 127;
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) * (mB - mF);
    if (between > best) {
      best = between;
      threshold = t;
    }
  }
  return threshold;
}

/**
 * Busca el papel (zona clara más grande) y devuelve sus 4 esquinas.
 * Funciona bien con un folio sobre una mesa o fondo más oscuro; si no encuentra
 * nada razonable, devuelve null y se usan esquinas por defecto para ajustarlas a mano.
 */
export function detectDocument(canvas: HTMLCanvasElement): Quad | null {
  const SMALL = 320;
  const scale = Math.min(1, SMALL / Math.max(canvas.width, canvas.height));
  const w = Math.max(1, Math.round(canvas.width * scale));
  const h = Math.max(1, Math.round(canvas.height * scale));
  const small = document.createElement("canvas");
  small.width = w;
  small.height = h;
  const ctx = small.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(canvas, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);
  return detectDocumentInPixels(data, w, h, 1 / scale);
}

/** Igual que detectDocument pero sobre píxeles RGBA (se puede probar sin navegador). */
export function detectDocumentInPixels(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  upscale = 1,
): Quad | null {
  const n = w * h;
  const gray = new Uint8Array(n);
  const hist = new Uint32Array(256);
  for (let i = 0; i < n; i++) {
    const g = (data[i * 4] * 299 + data[i * 4 + 1] * 587 + data[i * 4 + 2] * 114) / 1000;
    gray[i] = g;
    hist[gray[i]]++;
  }
  const t = otsuThreshold(hist, n);

  // Componente conexa clara más grande (BFS con cola en array tipado).
  const label = new Int32Array(n);
  const queue = new Int32Array(n);
  let bestLabel = 0;
  let bestSize = 0;
  let current = 0;
  for (let start = 0; start < n; start++) {
    if (label[start] !== 0 || gray[start] <= t) continue;
    current++;
    let head = 0;
    let tail = 0;
    queue[tail++] = start;
    label[start] = current;
    while (head < tail) {
      const p = queue[head++];
      const x = p % w;
      const y = (p - x) / w;
      if (x > 0) visit(p - 1);
      if (x < w - 1) visit(p + 1);
      if (y > 0) visit(p - w);
      if (y < h - 1) visit(p + w);
    }
    if (tail > bestSize) {
      bestSize = tail;
      bestLabel = current;
    }
    function visit(q: number) {
      if (label[q] === 0 && gray[q] > t) {
        label[q] = current;
        queue[tail++] = q;
      }
    }
  }

  // Demasiado pequeño o prácticamente toda la imagen: no fiable.
  if (bestSize < n * 0.1 || bestSize > n * 0.97) return null;

  let tl = { x: 0, y: 0, v: Infinity };
  let br = { x: 0, y: 0, v: -Infinity };
  let tr = { x: 0, y: 0, v: -Infinity };
  let bl = { x: 0, y: 0, v: -Infinity };
  for (let p = 0; p < n; p++) {
    if (label[p] !== bestLabel) continue;
    const x = p % w;
    const y = (p - x) / w;
    if (x + y < tl.v) tl = { x, y, v: x + y };
    if (x + y > br.v) br = { x, y, v: x + y };
    if (x - y > tr.v) tr = { x, y, v: x - y };
    if (y - x > bl.v) bl = { x, y, v: y - x };
  }
  // Metemos las esquinas un 1,5 % hacia dentro para no arrastrar el borde de la mesa.
  const cx = (tl.x + tr.x + br.x + bl.x) / 4;
  const cy = (tl.y + tr.y + br.y + bl.y) / 4;
  const quad: Quad = [tl, tr, br, bl].map((p) => ({
    x: (p.x + (cx - p.x) * 0.015) * upscale,
    y: (p.y + (cy - p.y) * 0.015) * upscale,
  })) as Quad;
  if (quadArea(quad) < n * upscale * upscale * 0.08) return null;
  return quad;
}

export function quadArea(q: Quad): number {
  let a = 0;
  for (let i = 0; i < 4; i++) {
    const p = q[i];
    const r = q[(i + 1) % 4];
    a += p.x * r.y - r.x * p.y;
  }
  return Math.abs(a) / 2;
}

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** Resuelve A·x = b (8×8) por eliminación gaussiana con pivoteo. */
function solve(A: number[][], b: number[]): number[] {
  const m = A.map((row, i) => [...row, b[i]]);
  const size = b.length;
  for (let c = 0; c < size; c++) {
    let piv = c;
    for (let r = c + 1; r < size; r++) if (Math.abs(m[r][c]) > Math.abs(m[piv][c])) piv = r;
    [m[c], m[piv]] = [m[piv], m[c]];
    const d = m[c][c] || 1e-12;
    for (let r = 0; r < size; r++) {
      if (r === c) continue;
      const f = m[r][c] / d;
      for (let k = c; k <= size; k++) m[r][k] -= f * m[c][k];
    }
  }
  return m.map((row, i) => row[size] / (row[i] || 1e-12));
}

/** Homografía que lleva los puntos `from` a `to` (4 parejas). Devuelve 9 coeficientes. */
export function homography(from: Quad, to: Quad): number[] {
  const A: number[][] = [];
  const b: number[] = [];
  for (let i = 0; i < 4; i++) {
    const { x, y } = from[i];
    const { x: u, y: v } = to[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  }
  return [...solve(A, b), 1];
}

export function applyHomography(H: number[], p: Point): Point {
  const d = H[6] * p.x + H[7] * p.y + H[8];
  return { x: (H[0] * p.x + H[1] * p.y + H[2]) / d, y: (H[3] * p.x + H[4] * p.y + H[5]) / d };
}

/** Tamaño de salida a partir de los lados del cuadrilátero. */
export function outputSize(q: Quad): { width: number; height: number } {
  let width = Math.max(dist(q[0], q[1]), dist(q[3], q[2]));
  let height = Math.max(dist(q[0], q[3]), dist(q[1], q[2]));
  const s = Math.min(1, MAX_SIDE / Math.max(width, height));
  width = Math.max(1, Math.round(width * s));
  height = Math.max(1, Math.round(height * s));
  return { width, height };
}

/** Endereza el documento: recorta el cuadrilátero y lo convierte en un rectángulo. */
export function warpDocument(src: HTMLCanvasElement, quad: Quad): HTMLCanvasElement {
  const { width, height } = outputSize(quad);
  const rect: Quad = [
    { x: 0, y: 0 },
    { x: width - 1, y: 0 },
    { x: width - 1, y: height - 1 },
    { x: 0, y: height - 1 },
  ];
  // Para cada píxel de salida buscamos su origen (mapeo inverso, sin huecos).
  const H = homography(rect, quad);
  const sctx = src.getContext("2d", { willReadFrequently: true })!;
  const sData = sctx.getImageData(0, 0, src.width, src.height).data;
  const sw = src.width;
  const sh = src.height;

  const out = document.createElement("canvas");
  out.width = width;
  out.height = height;
  const octx = out.getContext("2d")!;
  const img = octx.createImageData(width, height);
  const o = img.data;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const d = H[6] * x + H[7] * y + H[8];
      let sx = (H[0] * x + H[1] * y + H[2]) / d;
      let sy = (H[3] * x + H[4] * y + H[5]) / d;
      sx = Math.min(Math.max(sx, 0), sw - 1.001);
      sy = Math.min(Math.max(sy, 0), sh - 1.001);
      const x0 = sx | 0;
      const y0 = sy | 0;
      const fx = sx - x0;
      const fy = sy - y0;
      const i00 = (y0 * sw + x0) * 4;
      const i10 = i00 + 4;
      const i01 = i00 + sw * 4;
      const i11 = i01 + 4;
      const oi = (y * width + x) * 4;
      for (let c = 0; c < 3; c++) {
        const top = sData[i00 + c] * (1 - fx) + sData[i10 + c] * fx;
        const bot = sData[i01 + c] * (1 - fx) + sData[i11 + c] * fx;
        o[oi + c] = top * (1 - fy) + bot * fy;
      }
      o[oi + 3] = 255;
    }
  }
  octx.putImageData(img, 0, 0);
  return out;
}

/**
 * Mejora tipo escáner: divide cada píxel por el brillo del fondo de su zona,
 * así el papel queda blanco aunque haya sombras. "bn" deja escala de grises.
 */
export function enhanceInPixels(data: Uint8ClampedArray, w: number, h: number, mode: ScanMode): void {
  const n = w * h;
  const lum = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    lum[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
  }
  // Imagen integral para la media local.
  const W1 = w + 1;
  const integral = new Float64Array(W1 * (h + 1));
  for (let y = 1; y <= h; y++) {
    let row = 0;
    for (let x = 1; x <= w; x++) {
      row += lum[(y - 1) * w + (x - 1)];
      integral[y * W1 + x] = integral[(y - 1) * W1 + x] + row;
    }
  }
  const r = Math.max(8, Math.round(Math.max(w, h) / 12));
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r);
    const y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r);
      const x1 = Math.min(w, x + r + 1);
      const area = (y1 - y0) * (x1 - x0);
      const sum = integral[y1 * W1 + x1] - integral[y0 * W1 + x1] - integral[y1 * W1 + x0] + integral[y0 * W1 + x0];
      // El fondo es algo más claro que la media (la tinta la oscurece).
      const background = Math.max(40, (sum / area) * 1.08);
      const gain = 255 / background;
      const i = (y * w + x) * 4;
      if (mode === "bn") {
        let v = lum[y * w + x] * gain;
        v = v > 235 ? 255 : v < 60 ? 0 : (v - 60) * (255 / 175); // más contraste
        data[i] = data[i + 1] = data[i + 2] = v;
      } else {
        // Un poco más de ganancia para que el papel quede blanco uniforme (sin halos).
        data[i] = Math.min(255, data[i] * gain * 1.1);
        data[i + 1] = Math.min(255, data[i + 1] * gain * 1.1);
        data[i + 2] = Math.min(255, data[i + 2] * gain * 1.1);
      }
    }
  }
}

export function enhanceCanvas(canvas: HTMLCanvasElement, mode: ScanMode): HTMLCanvasElement {
  const out = document.createElement("canvas");
  out.width = canvas.width;
  out.height = canvas.height;
  const ctx = out.getContext("2d")!;
  ctx.drawImage(canvas, 0, 0);
  const img = ctx.getImageData(0, 0, out.width, out.height);
  enhanceInPixels(img.data, out.width, out.height, mode);
  ctx.putImageData(img, 0, 0);
  return out;
}

export type PdfPage = { jpeg: Uint8Array; width: number; height: number };

/** PDF con una página por imagen JPEG (sin librerías). Cada página es de ancho A4 y alto proporcional. */
export function jpegsToPdf(pages: PdfPage[]): Uint8Array {
  const pageW = 595.28;
  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let length = 0;
  const push = (part: string | Uint8Array) => {
    const bytes = typeof part === "string" ? enc.encode(part) : part;
    chunks.push(bytes);
    length += bytes.length;
  };
  const obj = (num: number, body: string | (string | Uint8Array)[]) => {
    offsets[num] = length;
    push(`${num} 0 obj\n`);
    for (const p of Array.isArray(body) ? body : [body]) push(p);
    push("\nendobj\n");
  };

  // Objetos: 1 catálogo, 2 páginas; por cada página i: 3+3i página, 4+3i imagen, 5+3i contenido.
  const n = pages.length;
  push("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
  obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
  obj(2, `<< /Type /Pages /Kids [${pages.map((_, i) => `${3 + 3 * i} 0 R`).join(" ")}] /Count ${n} >>`);
  pages.forEach(({ jpeg, width, height }, i) => {
    const pageH = Math.round(((pageW * height) / width) * 100) / 100;
    const content = `q ${pageW} 0 0 ${pageH} 0 0 cm /Im0 Do Q`;
    obj(
      3 + 3 * i,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /XObject << /Im0 ${4 + 3 * i} 0 R >> >> /Contents ${5 + 3 * i} 0 R >>`,
    );
    obj(4 + 3 * i, [
      `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,
      jpeg,
      "\nendstream",
    ]);
    obj(5 + 3 * i, `<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
  });

  const total = 3 + 3 * n;
  const xref = length;
  let table = `xref\n0 ${total}\n0000000000 65535 f \n`;
  for (let i = 1; i < total; i++) table += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  push(table);
  push(`trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);

  const out = new Uint8Array(length);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }
  return out;
}

/** PDF de una página con una imagen JPEG. */
export function jpegToPdf(jpeg: Uint8Array, width: number, height: number): Uint8Array {
  return jpegsToPdf([{ jpeg, width, height }]);
}

/** Gira un lienzo 90° (a la derecha si quarters es 1, a la izquierda si es -1). */
export function rotateCanvas(canvas: HTMLCanvasElement, quarters: 1 | -1 = 1): HTMLCanvasElement {
  const out = document.createElement("canvas");
  out.width = canvas.height;
  out.height = canvas.width;
  const ctx = out.getContext("2d")!;
  if (quarters === 1) ctx.setTransform(0, 1, -1, 0, out.width, 0);
  else ctx.setTransform(0, -1, 1, 0, 0, out.height);
  ctx.drawImage(canvas, 0, 0);
  return out;
}

/** De uno o varios lienzos finales (una página cada uno) a un archivo PDF listo para subir. */
export async function canvasesToPdfFile(canvases: HTMLCanvasElement[], baseName: string): Promise<File> {
  const pages: PdfPage[] = [];
  for (const canvas of canvases) {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
    if (!blob) throw new Error("No se ha podido generar la imagen escaneada.");
    pages.push({ jpeg: new Uint8Array(await blob.arrayBuffer()), width: canvas.width, height: canvas.height });
  }
  const pdf = jpegsToPdf(pages);
  return new File([pdf as BlobPart], `${baseName}.pdf`, { type: "application/pdf", lastModified: Date.now() });
}

/** Del lienzo final a un archivo PDF de una página. */
export function canvasToPdfFile(canvas: HTMLCanvasElement, baseName: string): Promise<File> {
  return canvasesToPdfFile([canvas], baseName);
}
