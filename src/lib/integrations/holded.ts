import "server-only";

/**
 * Envío de cada factura a la Bandeja de entrada de Holded (API v2), que la lee sola.
 * Variable en Vercel: HOLDED_API_KEY, con el permiso inbox:inbox.write.
 * Docs: https://www.holded.com/en-us/developers/api-reference/inbox/upload-a-document
 * Si falta, no se envía nada y la subida funciona igual.
 */
export function holdedConfigured(): boolean {
  return Boolean(process.env.HOLDED_API_KEY);
}

function post(field: string, blob: Blob, fileName: string): Promise<Response> {
  const form = new FormData();
  form.append(field, blob, fileName);
  return fetch("https://api.holded.com/api/v2/inbox", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.HOLDED_API_KEY!.trim()}`, Accept: "application/json" },
    body: form,
    cache: "no-store",
  });
}

/** Sube el archivo a la bandeja de Holded y devuelve el id del documento recibido. */
export async function uploadToHolded(opts: {
  data: ArrayBuffer;
  fileName: string;
  mimeType: string | null;
}): Promise<string> {
  const blob = new Blob([opts.data], { type: opts.mimeType ?? "application/octet-stream" });

  // La documentación llama al campo "document" en el esquema y "file" en el ejemplo:
  // probamos el primero y, si Holded dice que falta, el segundo.
  let res = await post("document", blob, opts.fileName);
  if (res.status === 400 || res.status === 422) {
    const retry = await post("file", blob, opts.fileName);
    if (retry.ok || retry.status !== 400) res = retry;
  }

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    const hint =
      res.status === 401
        ? "La clave de Holded no es válida."
        : res.status === 403
          ? "La clave de Holded no tiene el permiso de la bandeja de entrada (inbox:inbox.write)."
          : res.status === 422
            ? "Holded no acepta este archivo (tipo, tamaño o imagen menor de 200 px)."
            : res.status === 429
              ? "Holded ha recibido demasiadas peticiones; reinténtalo en un minuto."
              : "Holded ha rechazado el archivo.";
    throw new Error(`${hint} (${res.status}) ${text.slice(0, 200)}`.trim());
  }
  const json = (await res.json().catch(() => ({}))) as { id?: string | number };
  return json.id != null ? String(json.id) : "ok";
}
