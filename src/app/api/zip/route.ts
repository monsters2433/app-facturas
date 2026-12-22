import { NextResponse, type NextRequest } from "next/server";
import { Zip, ZipPassThrough, strToU8 } from "fflate";
import { createClient } from "@/lib/supabase/server";
import { monthRange, parseMonth } from "@/lib/format";
import { BUCKET } from "@/lib/types";

// fflate es JavaScript puro: funciona en el runtime Node.js serverless de Vercel.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_FILES = 500;

/** Evita nombres repetidos dentro del ZIP: "a.pdf", "a (2).pdf", … */
function uniqueName(name: string, used: Set<string>): string {
  const clean = name.replace(/[/\\:*?"<>|\u0000-\u001f]+/g, "_").trim() || "factura";
  let candidate = clean;
  let n = 2;
  while (used.has(candidate.toLowerCase())) {
    const dot = clean.lastIndexOf(".");
    candidate = dot > 0 ? `${clean.slice(0, dot)} (${n})${clean.slice(dot)}` : `${clean} (${n})`;
    n++;
  }
  used.add(candidate.toLowerCase());
  return candidate;
}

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
  const { data: invoices, error } = await supabase
    .from("invoices")
    .select("id, file_path, file_name, invoice_date, concept, created_at")
    .gte("invoice_date", from)
    .lt("invoice_date", to)
    .order("invoice_date", { ascending: true })
    .limit(MAX_FILES);

  if (error) {
    return NextResponse.json({ error: "No se han podido leer las facturas." }, { status: 500 });
  }
  if (!invoices || invoices.length === 0) {
    return new NextResponse(`No hay facturas en ${month}.`, {
      status: 404,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const zip = new Zip((err, chunk, final) => {
        if (err) {
          controller.error(err);
          return;
        }
        controller.enqueue(chunk);
        if (final) controller.close();
      });

      const used = new Set<string>();
      const missing: string[] = [];

      try {
        // Descarga de 5 en 5 (más rápido) y añade al ZIP conservando el orden.
        for (let i = 0; i < invoices.length; i += 5) {
          const batch = invoices.slice(i, i + 5);
          const files = await Promise.all(batch.map((inv) => supabase.storage.from(BUCKET).download(inv.file_path)));
          for (const [n, inv] of batch.entries()) {
            const { data: blob, error: dlError } = files[n];
            if (dlError || !blob) {
              missing.push(`${inv.invoice_date} - ${inv.file_name}`);
              continue;
            }
            // Prefijo con la fecha para que queden ordenadas al descomprimir.
            const entry = new ZipPassThrough(uniqueName(`${inv.invoice_date}_${inv.file_name}`, used));
            entry.mtime = new Date(inv.created_at);
            zip.add(entry);
            entry.push(new Uint8Array(await blob.arrayBuffer()), true);
          }
        }

        if (missing.length > 0) {
          const note = new ZipPassThrough("ARCHIVOS_NO_DISPONIBLES.txt");
          zip.add(note);
          note.push(
            strToU8(
              `No se han podido incluir estos archivos (inténtalo de nuevo o descárgalos uno a uno):\r\n\r\n${missing.join("\r\n")}\r\n`,
            ),
            true,
          );
        }
        zip.end();
      } catch (e) {
        controller.error(e);
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="facturas-${month}.zip"`,
      "Cache-Control": "no-store",
    },
  });
}
