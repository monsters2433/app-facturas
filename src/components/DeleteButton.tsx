"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Trash2 } from "lucide-react";
import { deleteInvoice } from "@/app/actions";
import { ConfirmDialog } from "./ConfirmDialog";

export function DeleteButton({ id, label }: { id: string; label: string }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const [asking, setAsking] = useState(false);

  return (
    <div className="flex flex-col items-end">
      <button
        type="button"
        disabled={pending}
        onClick={() => setAsking(true)}
        aria-label={pending ? "Borrando" : "Borrar"}
        className="flex h-11 w-10 items-center justify-center rounded-lg text-red-700 active:bg-red-50 disabled:opacity-50"
      >
        {pending ? <LoaderCircle size={19} aria-hidden className="animate-spin" /> : <Trash2 size={19} aria-hidden />}
      </button>
      {asking && (
        <ConfirmDialog
          title="Borrar factura"
          message={`«${label}» se borrará para siempre. No se puede deshacer.`}
          confirmLabel="Borrar"
          cancelLabel="Conservar"
          danger
          onCancel={() => setAsking(false)}
          onConfirm={() => {
            setAsking(false);
            setError(null);
            startTransition(async () => {
              const res = await deleteInvoice(id);
              if (!res.ok) setError(res.error);
              else router.refresh();
            });
          }}
        />
      )}
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}
