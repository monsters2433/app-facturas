import { createClient } from "@/lib/supabase/server";
import { formatAmount, formatDate, formatMonthLabel, monthRange } from "@/lib/format";
import Link from "next/link";
import { Download, FileSpreadsheet, FileText, Image as ImageIcon } from "lucide-react";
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
    `flex min-h-11 items-center justify-center rounded-md px-1 text-center text-sm font-semibold ${
      active ? "bg-white text-ink ring-1 ring-gray-300" : "text-gray-600"
    }`;
  const total = invoices.reduce((acc, i) => acc + (i.amount === null ? 0 : Number(i.amount) || 0), 0);
  const hasAmounts = invoices.some((i) => i.amount !== null);

  return (
    <section className="space-y-3">
      <h2 className="text-xl font-semibold">{title}</h2>

      <MonthPicker month={month} basePath={basePath} extraQuery={statusQuery} />

      <nav aria-label="Filtrar por estado" className="grid grid-cols-[2fr_3fr_3fr_4fr] rounded-lg bg-gray-200/60 p-1">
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
        <p className="rounded-lg bg-red-50 p-4 text-red-700">
          No se han podido cargar las facturas. Recarga la página.
        </p>
      ) : invoices.length === 0 ? (
        <p className="rounded-lg border border-gray-200 bg-white p-6 text-center text-gray-500">
          No hay facturas{status ? ` con estado «${STATUS_LABELS[status].toLowerCase()}»` : ""} en{" "}
          {formatMonthLabel(month).toLowerCase()}.
        </p>
      ) : (
        <>
          <div className="flex items-baseline justify-between gap-3 pt-1">
            <p className="text-gray-600">
              {invoices.length} {invoices.length === 1 ? "factura" : "facturas"}
            </p>
            {hasAmounts && (
              <p className="text-gray-600">
                Total <span className="ml-1 text-xl font-semibold tabular-nums text-ink">{formatAmount(total)}</span>
              </p>
            )}
          </div>

          <div className="flex gap-2">
            <a
              href={`/api/zip?month=${month}`}
              className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-lg bg-brand-600 px-3 font-semibold text-white active:bg-brand-700"
            >
              <Download size={18} aria-hidden /> Descargar mes (ZIP)
            </a>
            <a
              href={`/api/csv?month=${month}`}
              className="flex min-h-12 items-center justify-center gap-2 rounded-lg border border-gray-300 bg-white px-3 font-semibold text-ink active:bg-gray-100"
            >
              <FileSpreadsheet size={18} aria-hidden /> CSV
            </a>
          </div>

          <ul className="divide-y divide-gray-200 overflow-hidden rounded-lg border border-gray-200 bg-white">
            {invoices.map((inv) => {
              const amount = formatAmount(inv.amount);
              const Icon = inv.mime_type === "application/pdf" ? FileText : ImageIcon;
              const canEdit = isAdmin || inv.uploaded_by === userId;
              return (
                <li key={inv.id} className="p-3">
                  <div className="flex items-start gap-3">
                    <Icon size={20} aria-hidden className="mt-0.5 shrink-0 text-gray-400" />
                    <div className="min-w-0 flex-1">
                      <p className="break-words font-semibold leading-snug">{inv.concept || inv.file_name}</p>
                      <p className="text-sm text-gray-500">{formatDate(inv.invoice_date)}</p>
                    </div>
                    {amount && <p className="shrink-0 font-semibold tabular-nums">{amount}</p>}
                  </div>
                  <div className="pl-8">
                    <SyncBadges
                      id={inv.id}
                      dropboxPath={inv.dropbox_path}
                      dropboxError={inv.dropbox_error}
                      holdedId={inv.holded_id}
                      holdedError={inv.holded_error}
                      dropboxOn={integrations.dropbox}
                      holdedOn={integrations.holded}
                    />
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-y-2 min-[360px]:pl-8">
                    <StatusSelect id={inv.id} status={inv.status ?? "pendiente"} />
                    <a
                      href={`/api/descargar?id=${inv.id}`}
                      aria-label={`Descargar ${inv.concept || inv.file_name}`}
                      className="ml-auto flex h-11 w-10 items-center justify-center rounded-lg text-brand-700 active:bg-brand-50"
                    >
                      <Download size={20} aria-hidden />
                    </a>
                    {canEdit && (
                      <EditInvoice id={inv.id} invoiceDate={inv.invoice_date} concept={inv.concept} amount={inv.amount} />
                    )}
                    {canDelete && <DeleteButton id={inv.id} label={inv.concept || inv.file_name} />}
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
