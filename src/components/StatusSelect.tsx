"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setInvoiceStatus } from "@/app/actions";
import { INVOICE_STATUSES, STATUS_LABELS, type InvoiceStatus } from "@/lib/types";

// Solo "pendiente" lleva color: es lo único que pide atención.
const STYLES: Record<InvoiceStatus, string> = {
  pendiente: "border-amber-300 bg-amber-50 text-amber-900",
  revisada: "border-gray-300 bg-white text-gray-700",
  contabilizada: "border-gray-300 bg-white text-gray-700",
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
        className={`h-11 w-[8.75rem] rounded-lg border px-2 font-medium disabled:opacity-60 ${STYLES[value]}`}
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
