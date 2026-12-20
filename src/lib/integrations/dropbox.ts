import "server-only";
import { asciiJson, dropboxPathFor, memberIdFromInfo, pathRootHeaderFor, pathRootNamespaceFor } from "./dropboxPath";

/**
 * Copia de cada factura en Dropbox.
 * Variables en Vercel: DROPBOX_APP_KEY, DROPBOX_APP_SECRET, DROPBOX_REFRESH_TOKEN.
 * Opcional: DROPBOX_FOLDER (carpeta destino). Requiere una app con acceso "Full Dropbox".
 * Con un token de equipo (Dropbox Business) hay que indicar a qué miembro se sube:
 * DROPBOX_MEMBER_ID (dbmid:...) o DROPBOX_MEMBER_EMAIL (se busca el id; permiso members.read).
 * Para guardar dentro de una carpeta de equipo: DROPBOX_TEAM_FOLDER_ID (id numérico) y DROPBOX_FOLDER
 * relativo a esa carpeta (p. ej. 2_Facturas/Recibidas/ALEIX_FACTURAS).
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

let cachedMember: { key: string; id: string } | null = null;

/**
 * Con un token de equipo, Dropbox exige la cabecera Dropbox-API-Select-User.
 * Devuelve el id del miembro, o null si no hay nada configurado (token de usuario normal).
 */
async function getSelectUser(token: string): Promise<string | null> {
  const id = process.env.DROPBOX_MEMBER_ID?.trim();
  if (id) return id;
  const email = process.env.DROPBOX_MEMBER_EMAIL?.trim();
  if (!email) return null;
  const cached = cachedMember;
  if (cached && cached.key === email) return cached.id;
  const res = await fetch("https://api.dropboxapi.com/2/team/members/get_info", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ members: [{ ".tag": "email", email }] }),
    cache: "no-store",
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(
      `Dropbox no ha podido buscar al miembro ${email} (${res.status}). Revisa el permiso members.read de la app o usa DROPBOX_MEMBER_ID. ${text.slice(0, 160)}`.trim(),
    );
  }
  const memberId = memberIdFromInfo(await res.json());
  if (!memberId) throw new Error(`Dropbox no encuentra ningún miembro con el correo ${email}.`);
  cachedMember = { key: email, id: memberId };
  return memberId;
}

/**
 * Las cuentas de empresa tienen un espacio personal (p. ej. "Alejo Lozal") y la raíz del equipo
 * donde están las carpetas compartidas. Sin esta cabecera, las rutas se resuelven en el espacio personal.
 */
async function getPathRootHeader(token: string, selectUser: string | null): Promise<string | null> {
  // Carpeta de equipo fija (DROPBOX_TEAM_FOLDER_ID): las rutas empiezan dentro de esa carpeta.
  const teamFolder = process.env.DROPBOX_TEAM_FOLDER_ID?.trim();
  if (teamFolder) return pathRootNamespaceFor(teamFolder);
  const res = await fetch("https://api.dropboxapi.com/2/users/get_current_account", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, ...(selectUser ? { "Dropbox-API-Select-User": selectUser } : {}) },
    cache: "no-store",
  });
  if (!res.ok) {
    // Sin la raíz no sabemos dónde está el espacio del equipo: mejor fallar que guardar en el espacio personal.
    const text = await res.text().catch(() => "");
    throw new Error(`Dropbox no ha devuelto la raíz del equipo (${res.status}). ${text.slice(0, 160)}`.trim());
  }
  const json = (await res.json()) as { root_info?: { root_namespace_id?: string } };
  return pathRootHeaderFor(json.root_info?.root_namespace_id);
}

/** Sube el archivo y devuelve la ruta final (Dropbox renombra si ya existe). */
export async function uploadToDropbox(opts: {
  data: ArrayBuffer;
  invoiceDate: string;
  fileName: string;
  concept: string | null;
}): Promise<string> {
  const token = await getAccessToken();
  const selectUser = await getSelectUser(token);
  if (process.env.DROPBOX_DEBUG === "1") {
    // Diagnóstico temporal: no sube nada, muestra qué cuenta y qué raíz devuelve Dropbox.
    const acc = await fetch("https://api.dropboxapi.com/2/users/get_current_account", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, ...(selectUser ? { "Dropbox-API-Select-User": selectUser } : {}) },
      cache: "no-store",
    });
    const json = (await acc.json().catch(() => ({}))) as { root_info?: unknown; error?: unknown };
    const teamFolder = process.env.DROPBOX_TEAM_FOLDER_ID?.trim() ?? "(sin definir)";
    throw new Error(
      `DIAG status=${acc.status} teamFolder=${teamFolder} root_info=${JSON.stringify(json.root_info ?? null)} error=${JSON.stringify(json.error ?? null)}`,
    );
  }
  const pathRoot = process.env.DROPBOX_PATH_ROOT === "off" ? null : await getPathRootHeader(token, selectUser);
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
      ...(selectUser ? { "Dropbox-API-Select-User": selectUser } : {}),
      ...(pathRoot ? { "Dropbox-API-Path-Root": pathRoot } : {}),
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
