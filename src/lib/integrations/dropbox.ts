import "server-only";
import { asciiJson, dropboxPathFor } from "./dropboxPath";

/**
 * Copia de cada factura en Dropbox.
 * Variables en Vercel: DROPBOX_APP_KEY, DROPBOX_APP_SECRET, DROPBOX_REFRESH_TOKEN.
 * Opcional: DROPBOX_FOLDER (carpeta destino). Requiere una app con acceso "Full Dropbox".
 * Si faltan, no se copia nada y la subida funciona igual.
 */
export function dropboxConfigured(): boolean {
  return Boolean(
    process.env.DROPBOX_APP_KEY && process.env.DROPBOX_APP_SECRET && process.env.DROPBOX_REFRESH_TOKEN,
  );
}

async function getAccessToken(): Promise<string> {
  const res = await fetch("https://api.dropboxapi.com/oauth2/token", {
    method: "POST",
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: process.env.DROPBOX_REFRESH_TOKEN!.trim(),
      client_id: process.env.DROPBOX_APP_KEY!.trim(),
      client_secret: process.env.DROPBOX_APP_SECRET!.trim(),
    }),
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Dropbox no acepta las credenciales (${res.status}). Revisa las variables DROPBOX_* en Vercel.`);
  }
  const json = (await res.json()) as { access_token?: string };
  if (!json.access_token) throw new Error("Dropbox no ha devuelto un token.");
  return json.access_token;
}

/** Sube el archivo y devuelve la ruta final (Dropbox renombra si ya existe). */
export async function uploadToDropbox(opts: {
  data: ArrayBuffer;
  invoiceDate: string;
  fileName: string;
  concept: string | null;
}): Promise<string> {
  const token = await getAccessToken();
  const path = dropboxPathFor(
    opts.invoiceDate,
    opts.fileName,
    opts.concept,
    process.env.DROPBOX_FOLDER || undefined,
  );
  const res = await fetch("https://content.dropboxapi.com/2/files/upload", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/octet-stream",
      "Dropbox-API-Arg": asciiJson({ path, mode: "add", autorename: true, mute: false }),
    },
    body: opts.data,
    cache: "no-store",
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Dropbox ha rechazado el archivo (${res.status}). ${text.slice(0, 200)}`.trim());
  }
  const json = (await res.json()) as { path_display?: string };
  return json.path_display ?? path;
}
