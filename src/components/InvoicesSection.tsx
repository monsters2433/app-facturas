import { createClient } from "@/lib/supabase/server";
import { formatAmount, formatBytes, formatDate, formatMonthLabel, monthRange } from "@/lib/format";
import type { Invoice } from "@/lib/types";
import { MonthPicker } from "./MonthPicker";
import { DeleteButton } from "./DeleteButton";

export async function InvoicesSection({
  month,
  basePath,
  canDelete,
  title = "Facturas",
}: {
  month: string;
  basePath: string;
  canDelete: boolean;
  title?: string;
}) {
  const supabase = await createClient();
  const { from, to } = monthRange(month);
  const { data, error } = await supabase
    .from("invoices")
    .select("id, file_path, file_name, mime_type, size_bytes, invoice_date, concept, amount, uploaded_by, created_at")
    .gte("invoice_date", from)
    .lt("invoice_date", to)
    .order("invoice_date", { ascending: false })
    .order("created_at", { ascending: false });

  const invoices = (data ?? []) as Invoice[];
  const total = invoices.reduce((acc, i) => acc + (i.amount === null ? 0 : Number(i.amount) || 0), 0);
  const hasAmounts = invoices.some((i) => i.amount !== null);

  return (
    <section className="space-y-4">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-xl font-semibold">{title}</h2>
        {invoices.length > 0 && (
          <p className="text-sm text-gray-500">
            {invoices.length} {invoices.length === 1 ? "factura" : "facturas"}
            {hasAmounts && <> · {formatAmount(total)}</>}
          </p>
        )}
      </div>

      <MonthPicker month={month} basePath={basePath} />

      {error ? (
        <p className="rounded-xl bg-red-50 p-4 text-red-700">
          No se han podido cargar las facturas. Recarga la página.
        </p>
      ) : invoices.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-gray-300 bg-white p-8 text-center text-gray-500">
          No hay facturas en {formatMonthLabel(month).toLowerCase()}.
        </p>
      ) : (
        <>
          <a
            href={`/api/zip?month=${month}`}
            className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-brand-600 px-4 text-base font-semibold text-white shadow-sm active:bg-brand-700"
          >
            <span aria-hidden>⬇</span> Descargar todo el mes (ZIP)
          </a>

          <ul className="divide-y divide-gray-100 overflow-hidden rounded-2xl border border-gray-200 bg-white">
            {invoices.map((inv) => {
              const amount = formatAmount(inv.amount);
              const isPdf = inv.mime_type === "application/pdf";
              return (
                <li key={inv.id} className="flex items-center gap-3 p-3">
                  <div
                    aria-hidden
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-xs font-bold ${
                      isPdf ? "bg-red-50 text-red-600" : "bg-brand-50 text-brand-700"
                    }`}
                  >
                    {isPdf ? "PDF" : "IMG"}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{inv.concept || inv.file_name}</p>
                    <p className="truncate text-sm text-gray-500">
                      {formatDate(inv.invoice_date)}
                      {amount && <> · <span className="font-medium text-gray-700">{amount}</span></>}
                      {inv.size_bytes ? <> · {formatBytes(inv.size_bytes)}</> : null}
                    </p>
                  </div>
                  <a
                    href={`/api/descargar?id=${inv.id}`}
                    className="flex min-h-11 items-center rounded-xl bg-brand-50 px-3 text-sm font-semibold text-brand-700 active:bg-brand-100"
                  >
                    Descargar
                  </a>
                  {canDelete && <DeleteButton id={inv.id} label={inv.concept || inv.file_name} />}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
