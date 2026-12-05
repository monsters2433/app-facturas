import { STATUS_LABELS, type Invoice } from "@/lib/types";

/** Celda CSV segura: comillas escapadas y sin fórmulas (evita inyección en Excel). */
export function csvCell(value: unknown): string {
  let s = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[";\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Importe con coma decimal, como lo espera Excel en español. */
function amountCell(amount: Invoice["amount"]): string {
  if (amount === null || amount === undefined || amount === "") return "";
  const n = typeof amount === "string" ? Number(amount) : amount;
  return Number.isFinite(n) ? n.toFixed(2).replace(".", ",") : "";
}

export type CsvInvoice = Pick<Invoice, "invoice_date" | "concept" | "amount" | "status" | "file_name" | "created_at">;

/** CSV con separador ";" y BOM UTF-8: se abre bien con doble clic en Excel en español. */
export function invoicesToCsv(invoices: CsvInvoice[]): string {
  const header = ["Fecha", "Concepto", "Importe (€)", "Estado", "Archivo", "Subida el"];
  const rows = invoices.map((inv) => [
    csvCell(inv.invoice_date),
    csvCell(inv.concept),
    amountCell(inv.amount),
    csvCell(STATUS_LABELS[inv.status] ?? inv.status),
    csvCell(inv.file_name),
    csvCell(inv.created_at.slice(0, 10)),
  ]);
  return "﻿" + [header.map(csvCell), ...rows].map((r) => r.join(";")).join("\r\n") + "\r\n";
}
