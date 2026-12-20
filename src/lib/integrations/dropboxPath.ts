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

/**
 * Saca el id de miembro (dbmid:...) de la respuesta de /2/team/members/get_info.
 * Admite la forma antigua (lista) y la v2 ({ members_info: [...] }).
 */
export function memberIdFromInfo(json: unknown): string | null {
  const list = Array.isArray(json)
    ? json
    : (json as { members_info?: unknown[] } | null)?.members_info;
  if (!Array.isArray(list)) return null;
  for (const item of list as Array<Record<string, unknown>>) {
    const profile =
      (item?.profile as { team_member_id?: string } | undefined) ??
      ((item?.member_info as { profile?: { team_member_id?: string } } | undefined)?.profile);
    if (profile?.team_member_id) return profile.team_member_id;
  }
  return null;
}

/**
 * Cabecera Dropbox-API-Path-Root con el id de la raíz del equipo. Se envía siempre que haya raíz,
 * también si coincide con el espacio personal: así la ruta nunca cae en el espacio personal por omisión.
 */
export function pathRootHeaderFor(rootNamespaceId: string | null | undefined): string | null {
  if (!rootNamespaceId) return null;
  return asciiJson({ ".tag": "root", root: rootNamespaceId });
}

/** Cabecera Path-Root para una carpeta de equipo (su namespace es el team_folder_id). */
export function pathRootNamespaceFor(namespaceId: string): string {
  return asciiJson({ ".tag": "namespace_id", namespace_id: namespaceId });
}
