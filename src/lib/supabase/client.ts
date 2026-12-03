"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireSupabaseEnv } from "@/lib/env";

let browserClient: SupabaseClient | undefined;

/** Cliente de Supabase para el navegador (usa la sesión guardada en cookies). */
export function createClient(): SupabaseClient {
  if (browserClient) return browserClient;
  const { url, key } = requireSupabaseEnv();
  browserClient = createBrowserClient(url, key);
  return browserClient;
}
