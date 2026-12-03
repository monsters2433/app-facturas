"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteInvoice } from "@/app/actions";

export function DeleteButton({ id, label }: { id: string; label: string }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  return (
    <div className="flex flex-col items-end">
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (!window.confirm(`¿Borrar la factura «${label}»? No se puede deshacer.`)) return;
          setError(null);
          startTransition(async () => {
            const res = await deleteInvoice(id);
            if (!res.ok) setError(res.error);
            else router.refresh();
          });
        }}
        className="min-h-11 rounded-xl px-3 text-sm font-medium text-red-600 active:bg-red-50 disabled:opacity-50"
      >
        {pending ? "Borrando…" : "Borrar"}
      </button>
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}
