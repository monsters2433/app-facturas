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

/** Carpeta por defecto en Dropbox (raíz de "Todos los archivos"). Se puede cambiar con DROPBOX_FOLDER en Vercel. */
export const DEFAULT_DROPBOX_FOLDER = "/GESTION DE PROYECTOS/2_Facturas/Recibidas/ALEIX_FACTURAS";

/** Ruta de destino: <carpeta>/AAAA-MM-DD - concepto - nombre.ext */
export function dropboxPathFor(
  invoiceDate: string,
  fileName: string,
  concept: string | null,
  folder: string = DEFAULT_DROPBOX_FOLDER,
): string {
  const base = ("/" + folder.trim().replace(/^\/+|\/+$/g, "")).replace(/\/+$/, "");
  const name = [invoiceDate, concept ? cleanSegment(concept) : "", cleanSegment(fileName) || "factura"]
    .filter(Boolean)
    .join(" - ");
  return `${base}/${name}`;
}
