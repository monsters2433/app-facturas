import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Role } from "@/lib/types";

export type SessionProfile = {
  userId: string;
  email: string | null;
  role: Role | null;
};

/** Usuario actual y su rol (null si no hay sesión). Se cachea por petición. */
export const getSessionProfile = cache(async (): Promise<SessionProfile | null> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  const role = profile?.role === "admin" || profile?.role === "cliente" ? profile.role : null;
  return { userId: user.id, email: user.email ?? null, role };
});

/** Exige sesión con perfil válido; si no, redirige. */
export async function requireProfile(): Promise<SessionProfile & { role: Role }> {
  const session = await getSessionProfile();
  if (!session) redirect("/login");
  if (!session.role) redirect("/sin-acceso");
  return session as SessionProfile & { role: Role };
}

export async function requireAdmin(): Promise<SessionProfile & { role: "admin" }> {
  const session = await requireProfile();
  if (session.role !== "admin") redirect("/facturas");
  return session as SessionProfile & { role: "admin" };
}
