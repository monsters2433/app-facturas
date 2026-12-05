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
  // getClaims() comprueba la firma del token en local con la clave pública (ES256) del
  // proyecto, en vez de preguntar a Supabase Auth en cada página como hacía getUser().
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", claims.sub)
    .maybeSingle();

  const role = profile?.role === "admin" || profile?.role === "cliente" ? profile.role : null;
  const email = typeof claims.email === "string" ? claims.email : null;
  return { userId: claims.sub, email, role };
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
