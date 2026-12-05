"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSessionProfile } from "@/lib/auth";
import { isValidIsoDate, parseAmount } from "@/lib/format";
import { BUCKET, isInvoiceStatus } from "@/lib/types";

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
