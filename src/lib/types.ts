export type Role = "admin" | "cliente";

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
};

export const BUCKET = "facturas";
export const MAX_FILE_BYTES = 20 * 1024 * 1024; // 20 MB
