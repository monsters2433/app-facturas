import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { monthRange, parseMonth } from "@/lib/format";
import { invoicesToCsv, type CsvInvoice } from "@/lib/csv";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Mejora 5: listado del mes en CSV (fecha, concepto, importe, estado, archivo). */
export async function GET(request: NextRequest) {
  const month = parseMonth(request.nextUrl.searchParams.get("month"));
  if (!month) {
    return NextResponse.json({ error: "Mes no válido. Usa el formato AAAA-MM." }, { status: 400 });
  }

  const supabase = await createClient();
  // getClaims() verifica el token en local (claves asimétricas): sin viaje extra a Supabase Auth.
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims?.sub) return NextResponse.json({ error: "No has iniciado sesión." }, { status: 401 });

  const { from, to } = monthRange(month);
  const { data, error } = await supabase
    .from("invoices")
    .select("invoice_date, concept, amount, status, file_name, created_at")
    .gte("invoice_date", from)
    .lt("invoice_date", to)
    .order("invoice_date", { ascending: true })
    .order("created_at", { ascending: true });

  if (error) {
    return NextResponse.json({ error: "No se han podido leer las facturas." }, { status: 500 });
  }

  return new NextResponse(invoicesToCsv((data ?? []) as CsvInvoice[]), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="facturas-${month}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
