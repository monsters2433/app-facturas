"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { emailConfigured, escapeHtml, sendMail } from "@/lib/email";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSessionProfile } from "@/lib/auth";
import { formatAmount, formatDate, isValidIsoDate, parseAmount } from "@/lib/format";
import { BUCKET, isInvoiceStatus } from "@/lib/types";
import { dropboxConfigured, uploadToDropbox } from "@/lib/integrations/dropbox";
import { holdedConfigured, uploadToHolded } from "@/lib/integrations/holded";
import { buildSyncEmail, syncEmailRecipients, type SyncPart } from "@/lib/syncEmail";

export type LoginState = { error: string | null; email?: string };

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!email || !password) {
    return { error: "Escribe tu email y tu contraseña.", email };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    const msg =
      error.code === "invalid_credentials" || error.status === 400
        ? "Email o contraseña incorrectos."
        : error.code === "email_not_confirmed"
          ? "Este usuario todavía no está confirmado. Pide al administrador que lo confirme en Supabase."
          : "No se ha podido iniciar sesión. Inténtalo de nuevo en unos segundos.";
    return { error: msg, email };
  }

  revalidatePath("/", "layout");
  redirect("/");
}

export async function logout(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/login");
}

export type DeleteResult = { ok: true } | { ok: false; error: string };

export async function deleteInvoice(id: string): Promise<DeleteResult> {
  const session = await getSessionProfile();
  if (!session) return { ok: false, error: "Tu sesión ha caducado. Vuelve a entrar." };
  if (session.role !== "admin") {
    return { ok: false, error: "Solo el administrador puede borrar facturas." };
  }
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id)) {
    return { ok: false, error: "Factura no válida." };
  }

  const supabase = await createClient();
  const { data: invoice, error: selectError } = await supabase
    .from("invoices")
    .select("id, file_path")
    .eq("id", id)
    .maybeSingle();

  if (selectError) return { ok: false, error: "No se ha podido leer la factura." };
  if (!invoice) return { ok: false, error: "La factura ya no existe." };

  // Primero la fila (así nunca queda una fila apuntando a un archivo borrado)…
  const { error: deleteError } = await supabase.from("invoices").delete().eq("id", id);
  if (deleteError) return { ok: false, error: "No se ha podido borrar la factura." };

  // …y después el archivo. Si fallase, solo quedaría un archivo huérfano invisible.
  await supabase.storage.from(BUCKET).remove([invoice.file_path]);

  revalidatePath("/subir");
  revalidatePath("/facturas");
  return { ok: true };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ActionResult = { ok: true } | { ok: false; error: string };

export type InvoiceEdit = { invoiceDate: string; concept: string; amount: string };

/** Mejora 4: editar fecha, concepto e importe. Admin: cualquiera; cliente: solo las suyas (RLS). */
export async function updateInvoice(id: string, edit: InvoiceEdit): Promise<ActionResult> {
  const session = await getSessionProfile();
  if (!session?.role) return { ok: false, error: "Tu sesión ha caducado. Vuelve a entrar." };
  if (typeof id !== "string" || !UUID_RE.test(id)) return { ok: false, error: "Factura no válida." };
  if (!isValidIsoDate(edit?.invoiceDate)) return { ok: false, error: "La fecha no es válida." };

  const amount = parseAmount(String(edit.amount ?? ""));
  if (Number.isNaN(amount)) return { ok: false, error: "El importe no es válido. Ejemplo: 125,50" };
  const concept = String(edit.concept ?? "").trim().slice(0, 200) || null;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("invoices")
    .update({ invoice_date: edit.invoiceDate, concept, amount })
    .eq("id", id)
    .select("id");

  if (error) return { ok: false, error: "No se han podido guardar los cambios." };
  if (!data || data.length === 0) {
    return { ok: false, error: "No puedes editar esta factura (solo el administrador o quien la subió)." };
  }

  revalidatePath("/subir");
  revalidatePath("/facturas");
  return { ok: true };
}

/** Mejora 9: cambiar el estado (pendiente / revisada / contabilizada). Cualquier usuario con perfil. */
export async function setInvoiceStatus(id: string, status: string): Promise<ActionResult> {
  const session = await getSessionProfile();
  if (!session?.role) return { ok: false, error: "Tu sesión ha caducado. Vuelve a entrar." };
  if (typeof id !== "string" || !UUID_RE.test(id)) return { ok: false, error: "Factura no válida." };
  if (!isInvoiceStatus(status)) return { ok: false, error: "Estado no válido." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("set_invoice_status", { invoice_id: id, new_status: status });
  if (error) return { ok: false, error: "No se ha podido cambiar el estado." };

  revalidatePath("/subir");
  revalidatePath("/facturas");
  return { ok: true };
}

/**
 * Mejora 6: avisa por email a los demás usuarios de que se ha subido una factura.
 * Solo quien la ha subido puede pedir el aviso, y solo durante los 10 minutos siguientes.
 */
export async function notifyUpload(id: string): Promise<ActionResult> {
  if (!emailConfigured()) return { ok: true };
  const session = await getSessionProfile();
  if (!session?.role) return { ok: false, error: "Sin sesión." };
  if (typeof id !== "string" || !UUID_RE.test(id)) return { ok: false, error: "Factura no válida." };

  const supabase = await createClient();
  const { data: inv } = await supabase
    .from("invoices")
    .select("invoice_date, concept, amount, file_name, uploaded_by, created_at")
    .eq("id", id)
    .maybeSingle();
  if (!inv || inv.uploaded_by !== session.userId) return { ok: false, error: "Factura no válida." };
  if (Date.now() - new Date(inv.created_at).getTime() > 10 * 60 * 1000) return { ok: true };

  const { data: recipients } = await supabase.rpc("notification_recipients");
  const to = ((recipients ?? []) as string[]).filter((e) => typeof e === "string" && e.includes("@"));
  if (to.length === 0) return { ok: true };

  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "https";
  const month = inv.invoice_date.slice(0, 7);
  const link = host ? `${proto}://${host}/facturas?mes=${month}` : null;

  const who = session.role === "admin" ? "El administrador" : session.email ?? "El cliente";
  const what = inv.concept || inv.file_name;
  const amount = formatAmount(inv.amount);
  const lines = [
    `${who} ha subido una factura nueva.`,
    "",
    `Concepto: ${what}`,
    `Fecha: ${formatDate(inv.invoice_date)}`,
    ...(amount ? [`Importe: ${amount}`] : []),
    ...(link ? ["", `Verla: ${link}`] : []),
  ];
  const html = `<p>${escapeHtml(lines[0])}</p><ul><li><b>Concepto:</b> ${escapeHtml(what)}</li><li><b>Fecha:</b> ${escapeHtml(
    formatDate(inv.invoice_date),
  )}</li>${amount ? `<li><b>Importe:</b> ${escapeHtml(amount)}</li>` : ""}</ul>${
    link ? `<p><a href="${escapeHtml(link)}">Ver las facturas del mes</a></p>` : ""
  }`;

  try {
    await sendMail(to, `Nueva factura: ${what}`.slice(0, 150), lines.join("\n"), html);
    return { ok: true };
  } catch {
    return { ok: false, error: "No se ha podido enviar el aviso por email." };
  }
}

export type SyncState = "ok" | "error" | "off";
export type SyncResult = { dropbox: SyncState; holded: SyncState; errors: string[] };

/**
 * Copia una factura ya guardada en Dropbox y en la bandeja de Holded.
 * Solo hace lo que falte, así que sirve también para reintentar.
 */
export async function syncInvoice(id: string): Promise<SyncResult> {
  const result: SyncResult = { dropbox: "off", holded: "off", errors: [] };
  const session = await getSessionProfile();
  if (!session?.role) return { ...result, errors: ["Tu sesión ha caducado. Vuelve a entrar."] };
  if (typeof id !== "string" || !UUID_RE.test(id)) return { ...result, errors: ["Factura no válida."] };

  const wantDropbox = dropboxConfigured();
  const wantHolded = holdedConfigured();
  if (!wantDropbox && !wantHolded) return result;

  const supabase = await createClient();
  const { data: inv } = await supabase
    .from("invoices")
    .select("id, file_path, file_name, mime_type, invoice_date, concept, amount, uploaded_by, dropbox_path, holded_id")
    .eq("id", id)
    .maybeSingle();
  if (!inv) return { ...result, errors: ["La factura no existe."] };

  const needDropbox = wantDropbox && !inv.dropbox_path;
  const needHolded = wantHolded && !inv.holded_id;
  if (wantDropbox && !needDropbox) result.dropbox = "ok";
  if (wantHolded && !needHolded) result.holded = "ok";
  if (!needDropbox && !needHolded) return result;

  const { data: file, error: dlError } = await supabase.storage.from(BUCKET).download(inv.file_path);
  if (dlError || !file) return { ...result, errors: ["No se ha podido leer el archivo guardado."] };
  const data = await file.arrayBuffer();

  const [dbx, hld] = await Promise.allSettled([
    needDropbox
      ? uploadToDropbox({ data, invoiceDate: inv.invoice_date, fileName: inv.file_name, concept: inv.concept })
      : Promise.resolve(null),
    needHolded ? uploadToHolded({ data, fileName: inv.file_name, mimeType: inv.mime_type }) : Promise.resolve(null),
  ]);

  const reason = (r: PromiseRejectedResult) =>
    (r.reason instanceof Error ? r.reason.message : String(r.reason)).slice(0, 500);
  const update = {
    p_id: id,
    p_dropbox_path: null as string | null,
    p_dropbox_error: null as string | null,
    p_holded_id: null as string | null,
    p_holded_error: null as string | null,
  };

  if (needDropbox) {
    if (dbx.status === "fulfilled") {
      update.p_dropbox_path = dbx.value;
      result.dropbox = "ok";
    } else {
      update.p_dropbox_error = reason(dbx);
      result.dropbox = "error";
      result.errors.push(`Dropbox: ${update.p_dropbox_error}`);
    }
  }
  if (needHolded) {
    if (hld.status === "fulfilled") {
      update.p_holded_id = hld.value;
      result.holded = "ok";
    } else {
      update.p_holded_error = reason(hld);
      result.holded = "error";
      result.errors.push(`Holded: ${update.p_holded_error}`);
    }
  }

  await supabase.rpc("registrar_sync", update);

  // Aviso por email de cómo ha ido (si falla el correo, la copia ya está hecha).
  const part = (want: boolean, need: boolean, state: SyncState, detail: string | null): SyncPart => ({
    state: !want ? "off" : !need ? "ya" : state === "ok" ? "ok" : "error",
    detail,
  });
  await sendSyncEmail({
    concept: inv.concept || inv.file_name,
    invoiceDate: inv.invoice_date,
    amount: inv.amount,
    fileName: inv.file_name,
    uploader: session.userId === inv.uploaded_by ? (session.email ?? null) : null,
    holded: part(wantHolded, needHolded, result.holded, update.p_holded_error),
    dropbox: part(wantDropbox, needDropbox, result.dropbox, update.p_dropbox_path ?? update.p_dropbox_error),
  }).catch(() => undefined);

  revalidatePath("/subir");
  revalidatePath("/facturas");
  return result;
}

async function sendSyncEmail(opts: {
  concept: string;
  invoiceDate: string;
  amount: number | string | null;
  fileName: string;
  uploader: string | null;
  holded: SyncPart;
  dropbox: SyncPart;
}): Promise<void> {
  if (!emailConfigured()) return;
  const to = syncEmailRecipients(process.env.AVISO_EMAIL);
  if (to.length === 0) return;

  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "https";
  const link = host ? `${proto}://${host}/facturas?mes=${opts.invoiceDate.slice(0, 7)}` : null;

  const mail = buildSyncEmail({
    concept: opts.concept,
    date: formatDate(opts.invoiceDate),
    amount: formatAmount(opts.amount) || null,
    fileName: opts.fileName,
    uploader: opts.uploader,
    holded: opts.holded,
    dropbox: opts.dropbox,
    link,
  });
  await sendMail(to, mail.subject, mail.text, mail.html);
}
