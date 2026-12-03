/**
 * Lee la configuración pública de Supabase.
 * Acepta tanto la nueva "publishable key" (sb_publishable_...) como la
 * clave "anon" antigua. Las variables NEXT_PUBLIC_* se incrustan en el
 * código del navegador durante el build, por eso se leen de forma literal.
 */
export function getSupabaseEnv(): { url: string; key: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return { url: url.replace(/\/+$/, ""), key };
}

export const MISSING_ENV_MESSAGE =
  "Faltan las variables de entorno NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (o NEXT_PUBLIC_SUPABASE_ANON_KEY). Revisa el README.";

export function requireSupabaseEnv(): { url: string; key: string } {
  const env = getSupabaseEnv();
  if (!env) throw new Error(MISSING_ENV_MESSAGE);
  return env;
}
