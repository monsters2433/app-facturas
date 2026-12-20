"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setInvoiceStatus } from "@/app/actions";
import { INVOICE_STATUSES, STATUS_LABELS, type InvoiceStatus } from "@/lib/types";

const STYLES: Record<InvoiceStatus, string> = {
  pendiente: "border-amber-200 bg-amber-50 text-amber-800",
  revisada: "border-sky-200 bg-sky-50 text-sky-800",
  contabilizada: "border-brand-200 bg-brand-50 text-brand-700",
};

/** Mejora 9: estado de la factura, editable por cualquier usuario con perfil. */
export function StatusSelect({ id, status }: { id: string; status: InvoiceStatus }) {
  const [value, setValue] = useState<InvoiceStatus>(status);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  return (
    <div className="flex flex-col items-start">
      <select
        aria-label="Estado de la factura"
        value={value}
        disabled={pending}
        onChange={(e) => {
          const next = e.target.value as InvoiceStatus;
          const prev = value;
          setValue(next);
          setError(null);
          startTransition(async () => {
            const res = await setInvoiceStatus(id, next);
            if (!res.ok) {
              setValue(prev);
              setError(res.error);
            } else {
              router.refresh();
            }
          });
        }}
        className={`h-9 rounded-full border px-3 text-xs font-semibold disabled:opacity-60 ${STYLES[value]}`}
      >
        {INVOICE_STATUSES.map((s) => (
          <option key={s} value={s}>
            {STATUS_LABELS[s]}
          </option>
        ))}
      </select>
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}
