"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { updateInvoice } from "@/app/actions";
import { Pencil } from "lucide-react";
import { amountToInput } from "@/lib/format";

/** Mejora 4: editar fecha, concepto e importe de una factura ya subida. */
export function EditInvoice({
  id,
  invoiceDate,
  concept,
  amount,
}: {
  id: string;
  invoiceDate: string;
  concept: string | null;
  amount: number | string | null;
}) {
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(invoiceDate);
  const [text, setText] = useState(concept ?? "");
  const [amountText, setAmountText] = useState(amountToInput(amount));
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => {
          setDate(invoiceDate);
          setText(concept ?? "");
          setAmountText(amountToInput(amount));
          setError(null);
          setOpen(true);
        }}
        aria-label="Editar"
        className="flex h-11 w-10 items-center justify-center rounded-lg text-gray-600 active:bg-gray-100"
      >
        <Pencil size={19} aria-hidden />
      </button>
    );
  }

  const input =
    "block h-11 w-full rounded-lg border border-gray-300 bg-white px-3 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100";

  return (
    <form
      className="order-last mt-1 basis-full space-y-3 rounded-lg bg-gray-50 p-3"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        startTransition(async () => {
          const res = await updateInvoice(id, { invoiceDate: date, concept: text, amount: amountText });
          if (!res.ok) {
            setError(res.error);
            return;
          }
          setOpen(false);
          router.refresh();
        });
      }}
    >
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-4">
        <label className="min-w-0 space-y-1 text-sm font-medium text-gray-700">
          Fecha
          <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className={input} />
        </label>
        <label className="min-w-0 space-y-1 text-sm font-medium text-gray-700">
          Importe (€)
          <input
            type="text"
            inputMode="decimal"
            placeholder="0,00"
            value={amountText}
            onChange={(e) => setAmountText(e.target.value)}
            className={input}
          />
        </label>
      </div>
      <label className="block space-y-1 text-sm font-medium text-gray-700">
        Concepto
        <input type="text" maxLength={200} value={text} onChange={(e) => setText(e.target.value)} className={input} />
      </label>
      {error && (
        <p role="alert" className="rounded-lg bg-red-50 p-2 text-sm text-red-700">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={pending}
          className="min-h-11 flex-1 rounded-lg bg-brand-600 px-4 text-sm font-semibold text-white active:bg-brand-700 disabled:bg-gray-300"
        >
          {pending ? "Guardando…" : "Guardar"}
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => setOpen(false)}
          className="min-h-11 rounded-lg border border-gray-200 bg-white px-4 text-sm font-medium text-gray-700"
        >
          Cancelar
        </button>
      </div>
    </form>
  );
}
