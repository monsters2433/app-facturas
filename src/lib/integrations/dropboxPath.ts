// Funciones puras para la ruta de Dropbox (sin dependencias de servidor, para poder probarlas).

/** El encabezado Dropbox-API-Arg solo admite ASCII: el resto se escapa como \uXXXX. */
export function asciiJson(value: unknown): string {
  return JSON.stringify(value).replace(
    /[\u007f-￿]/g,
    (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"),
  );
}

/** Quita caracteres que Dropbox no admite en nombres de archivo. */
export function cleanSegment(s: string): string {
  return s
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[. ]+$/, "")
    .slice(0, 120);
}

/** Ruta de destino: /AAAA-MM/AAAA-MM-DD - concepto - nombre.ext */
export function dropboxPathFor(invoiceDate: string, fileName: string, concept: string | null): string {
  const month = invoiceDate.slice(0, 7);
  const name = [invoiceDate, concept ? cleanSegment(concept) : "", cleanSegment(fileName) || "factura"]
    .filter(Boolean)
    .join(" - ");
  return `/${month}/${name}`;
}
