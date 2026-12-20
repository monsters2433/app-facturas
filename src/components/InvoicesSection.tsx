import { createClient } from "@/lib/supabase/server";
import { formatAmount, formatBytes, formatDate, formatMonthLabel, monthRange } from "@/lib/format";
import Link from "next/link";
import { INVOICE_STATUSES, STATUS_LABELS, type Invoice, type InvoiceStatus } from "@/lib/types";
import { MonthPicker } from "./MonthPicker";
import { DeleteButton } from "./DeleteButton";
import { EditInvoice } from "./EditInvoice";
import { StatusSelect } from "./StatusSelect";
import { SyncBadges } from "./SyncBadges";
import { dropboxConfigured } from "@/lib/integrations/dropbox";
import { holdedConfigured } from "@/lib/integrations/holded";

/**
 * Facturas del mes (y estado). La página lo llama a la vez que comprueba la sesión,
 * para no esperar una consulta detrás de la otra. RLS limita lo que se puede leer.
 */
const BASE_COLUMNS =
  "id, file_path, file_name, mime_type, size_bytes, invoice_date, concept, amount, uploaded_by, created_at, status, file_hash, updated_at";
const SYNC_COLUMNS = ", dropbox_path, dropbox_error, holded_id, holded_error";

export async function fetchInvoices(month: string, status: InvoiceStatus | null) {
  const supabase = await createClient();
  const { from, to } = monthRange(month);
  const run = (columns: string) => {
    let query = supabase.from("invoices").select(columns).gte("invoice_date", from).lt("invoice_date", to);
    if (status) query = query.eq("status", status);
    return query.order("invoice_date", { ascending: false }).order("created_at", { ascending: false });
  };
  let { data, error } = await run(BASE_COLUMNS + SYNC_COLUMNS);
  // Si aún no se ha ejecutado la migración de Dropbox/Holded (columna inexistente), la lista sigue funcionando.
  if (error?.code === "42703") ({ data, error } = await run(BASE_COLUMNS));
  return { invoices: (data ?? []) as unknown as Invoice[], error };
}

export function InvoicesSection({
  month,
  basePath,
  canDelete,
  userId,
  isAdmin,
  status = null,
  title = "Facturas",
  data,
  integrations = { dropbox: dropboxConfigured(), holded: holdedConfigured() },
}: {
  month: string;
  basePath: string;
  canDelete: boolean;
  userId: string;
  isAdmin: boolean;
  status?: InvoiceStatus | null;
  title?: string;
  /** Resultado de fetchInvoices(), lanzado por la página en paralelo con la sesión. */
  data: Awaited<ReturnType<typeof fetchInvoices>>;
  /** Qué conexiones tienen sus variables puestas en Vercel. */
  integrations?: { dropbox: boolean; holded: boolean };
}) {
  const { invoices, error } = data;
  const statusQuery = status ? `&estado=${status}` : "";
  const chip = (active: boolean) =>
    `rounded-full border px-3 py-1.5 text-sm font-medium ${
      active ? "border-brand-600 bg-brand-600 text-white" : "border-gray-200 bg-white text-gray-700"
    }`;
  const total = invoices.reduce((acc, i) => acc + (i.amount === null ? 0 : Number(i.amount) || 0), 0);
  const hasAmounts = invoices.some((i) => i.amount !== null);

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 className="text-xl font-semibold">{title}</h2>
        {invoices.length > 0 && (
          <p className="whitespace-nowrap text-sm text-gray-500">
            {invoices.length} {invoices.length === 1 ? "factura" : "facturas"}
            {hasAmounts && <> · {formatAmount(total)}</>}
          </p>
        )}
      </div>

      <MonthPicker month={month} basePath={basePath} extraQuery={statusQuery} />

      <nav aria-label="Filtrar por estado" className="flex flex-wrap gap-2">
        <Link href={`${basePath}?mes=${month}`} scroll={false} className={chip(!status)}>
          Todas
        </Link>
        {INVOICE_STATUSES.map((s) => (
          <Link key={s} href={`${basePath}?mes=${month}&estado=${s}`} scroll={false} className={chip(status === s)}>
            {STATUS_LABELS[s]}
          </Link>
        ))}
      </nav>

      {error ? (
        <p className="rounded-xl bg-red-50 p-4 text-red-700">
          No se han podido cargar las facturas. Recarga la página.
        </p>
      ) : invoices.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-gray-300 bg-white p-8 text-center text-gray-500">
          No hay facturas{status ? ` con estado «${STATUS_LABELS[status].toLowerCase()}»` : ""} en{" "}
          {formatMonthLabel(month).toLowerCase()}.
        </p>
      ) : (
        <>
          <a
            href={`/api/zip?month=${month}`}
            className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-brand-600 px-4 text-base font-semibold text-white shadow-sm active:bg-brand-700"
          >
            <span aria-hidden>⬇</span> Descargar todo el mes (ZIP)
          </a>
          <a
            href={`/api/csv?month=${month}`}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-brand-200 bg-white px-4 text-base font-semibold text-brand-700 active:bg-brand-50"
          >
            <span aria-hidden>📊</span> Exportar a Excel (CSV)
          </a>

          <ul className="divide-y divide-gray-100 overflow-hidden rounded-2xl border border-gray-200 bg-white">
            {invoices.map((inv) => {
              const amount = formatAmount(inv.amount);
              const isPdf = inv.mime_type === "application/pdf";
              const canEdit = isAdmin || inv.uploaded_by === userId;
              return (
                <li key={inv.id} className="flex flex-wrap items-center gap-2 p-3">
                  {/* Fila 1: icono, datos y estado a todo el ancho, para que el título y la fecha no se corten en el móvil */}
                  <div className="flex min-w-0 basis-full items-start gap-3">
                    <div
                      aria-hidden
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-xs font-bold ${
                        isPdf ? "bg-red-50 text-red-600" : "bg-brand-50 text-brand-700"
                      }`}
                    >
                      {isPdf ? "PDF" : "IMG"}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="break-words font-medium leading-snug">{inv.concept || inv.file_name}</p>
                      <p className="text-sm text-gray-500">
                        {formatDate(inv.invoice_date)}
                        {amount && <> · <span className="font-medium text-gray-700">{amount}</span></>}
                        {inv.size_bytes ? <> · {formatBytes(inv.size_bytes)}</> : null}
                      </p>
                      <SyncBadges
                        id={inv.id}
                        dropboxPath={inv.dropbox_path}
                        dropboxError={inv.dropbox_error}
                        holdedId={inv.holded_id}
                        holdedError={inv.holded_error}
                        dropboxOn={integrations.dropbox}
                        holdedOn={integrations.holded}
                      />
                      <div className="mt-2">
                        <StatusSelect id={inv.id} status={inv.status ?? "pendiente"} />
                      </div>
                    </div>
                  </div>
                  {/* Fila 2: acciones */}
                  <a
                    href={`/api/descargar?id=${inv.id}`}
                    className="flex min-h-11 items-center rounded-xl bg-brand-50 px-3 text-sm font-semibold text-brand-700 active:bg-brand-100"
                  >
                    Descargar
                  </a>
                  {canEdit && (
                    <EditInvoice id={inv.id} invoiceDate={inv.invoice_date} concept={inv.concept} amount={inv.amount} />
                  )}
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
