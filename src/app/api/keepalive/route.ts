import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getSupabaseEnv } from "@/lib/env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Mejora 1: Vercel llama aquí una vez al día (vercel.json → crons) y hacemos una
 * consulta mínima a Supabase para que el proyecto gratuito no se pause por inactividad.
 * Si existe CRON_SECRET, solo acepta la llamada del cron de Vercel.
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret && request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  const env = getSupabaseEnv();
  if (!env) return NextResponse.json({ ok: false, error: "Faltan variables de Supabase." }, { status: 500 });

  const supabase = createClient(env.url, env.key, { auth: { persistSession: false } });
  const { data, error } = await supabase.rpc("ping");
  if (error || data !== 1) {
    return NextResponse.json({ ok: false, error: "Supabase no responde." }, { status: 502 });
  }
  return NextResponse.json({ ok: true, at: new Date().toISOString() }, { headers: { "Cache-Control": "no-store" } });
}
