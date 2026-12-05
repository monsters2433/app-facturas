import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { BUCKET } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Genera una URL firmada (válida 60 s) y redirige a ella para descargar el archivo. */
export async function GET(request: NextRequest) {
  const id = request.nextUrl.searchParams.get("id") ?? "";
  if (!UUID_RE.test(id)) {
    return NextResponse.json({ error: "Factura no válida." }, { status: 400 });
  }

  const supabase = await createClient();
  // getClaims() verifica el token en local (claves asimétricas): sin viaje extra a Supabase Auth.
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims?.sub) return NextResponse.json({ error: "No has iniciado sesión." }, { status: 401 });

  // RLS garantiza que solo usuarios con perfil puedan leer la fila.
  const { data: invoice } = await supabase
    .from("invoices")
    .select("file_path, file_name")
    .eq("id", id)
    .maybeSingle();
  if (!invoice) return NextResponse.json({ error: "Factura no encontrada." }, { status: 404 });

  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(invoice.file_path, 60, { download: invoice.file_name || true });
  if (error || !data?.signedUrl) {
    return NextResponse.json({ error: "No se ha podido generar el enlace de descarga." }, { status: 500 });
  }

  const res = NextResponse.redirect(data.signedUrl, 302);
  res.headers.set("Cache-Control", "no-store");
  return res;
}
