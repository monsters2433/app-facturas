/**
 * Mejora 8: lee la factura en el propio móvil (gratis, sin enviarla a ningún servicio).
 * - PDF con texto: se lee el texto directamente (pdf.js).
 * - Foto o PDF escaneado: OCR con Tesseract en español.
 * Los archivos de pdf.js y Tesseract se sirven desde /vendor (ver scripts/copy-vendor.mjs).
 */
import { parseInvoiceText, type InvoiceGuess } from "./invoiceParse";

type Progress = (label: string) => void;

async function ocr(image: Blob | HTMLCanvasElement, onProgress?: Progress): Promise<string> {
  onProgress?.("Leyendo la factura…");
  const Tesseract = (await import("tesseract.js")).default;
  const worker = await Tesseract.createWorker("spa", 1, {
    workerPath: "/vendor/tesseract/worker.min.js",
    corePath: "/vendor/tesseract",
    langPath: "/vendor/tesseract/lang",
    workerBlobURL: false,
  });
  try {
    const { data } = await worker.recognize(image);
    return data.text ?? "";
  } finally {
    await worker.terminate();
  }
}

async function pdfText(file: Blob, onProgress?: Progress): Promise<string> {
  onProgress?.("Leyendo el PDF…");
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/vendor/pdf.worker.min.mjs";
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  const doc = await task.promise;
  try {
    let text = "";
    for (let n = 1; n <= Math.min(doc.numPages, 3); n++) {
      const page = await doc.getPage(n);
      const content = await page.getTextContent();
      for (const item of content.items) {
        if ("str" in item) text += item.str + (item.hasEOL ? "\n" : " ");
      }
      text += "\n";
    }
    if (text.replace(/\s/g, "").length >= 30) return text;

    // PDF escaneado (solo imagen): dibujamos la primera página y hacemos OCR.
    const page = await doc.getPage(1);
    const viewport = page.getViewport({ scale: 2 });
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    await page.render({ canvas, viewport }).promise;
    return await ocr(canvas, onProgress);
  } finally {
    await task.destroy();
  }
}

export async function readInvoiceFile(file: File, onProgress?: Progress): Promise<InvoiceGuess> {
  const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
  const text = isPdf ? await pdfText(file, onProgress) : await ocr(file, onProgress);
  return parseInvoiceText(text);
}
