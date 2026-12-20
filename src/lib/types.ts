export type Role = "admin" | "cliente";

export const INVOICE_STATUSES = ["pendiente", "revisada", "contabilizada"] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

export const STATUS_LABELS: Record<InvoiceStatus, string> = {
  pendiente: "Pendiente",
  revisada: "Revisada",
  contabilizada: "Contabilizada",
};

export function isInvoiceStatus(value: unknown): value is InvoiceStatus {
  return typeof value === "string" && (INVOICE_STATUSES as readonly string[]).includes(value);
}

export type Invoice = {
  id: string;
  file_path: string;
  file_name: string;
  mime_type: string | null;
  size_bytes: number | null;
  invoice_date: string; // YYYY-MM-DD
  concept: string | null;
  amount: number | string | null;
  uploaded_by: string | null;
  created_at: string;
  status: InvoiceStatus;
  file_hash: string | null;
  updated_at: string | null;
  dropbox_path?: string | null;
  dropbox_error?: string | null;
  holded_id?: string | null;
  holded_error?: string | null;
};

export const BUCKET = "facturas";
export const MAX_FILE_BYTES = 20 * 1024 * 1024; // 20 MB
