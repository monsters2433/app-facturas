"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSessionProfile } from "@/lib/auth";
import { BUCKET } from "@/lib/types";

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
