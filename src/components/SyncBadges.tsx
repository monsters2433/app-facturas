"use client";

import { useState, useTransition } from "react";
import { Check, CircleAlert, Clock } from "lucide-react";
import { useRouter } from "next/navigation";
import { syncInvoice } from "@/app/actions";

type Props = {
  id: string;
  dropboxPath?: string | null;
  dropboxError?: string | null;
  holdedId?: string | null;
  holdedError?: string | null;
  dropboxOn: boolean;
  holdedOn: boolean;
};

/** Muestra si la factura llegó a Dropbox y a Holded, con un botón para reintentar lo que falte. */
export function SyncBadges(p: Props) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  if (!p.dropboxOn && !p.holdedOn) return null;

  const targets = [
    p.dropboxOn && { name: "Dropbox", ok: Boolean(p.dropboxPath), error: p.dropboxError },
    p.holdedOn && { name: "Holded", ok: Boolean(p.holdedId), error: p.holdedError },
  ].filter((t) => !!t);
  const sent = targets.filter((t) => t.ok).map((t) => t.name);
  const missing = targets.filter((t) => !t.ok);
  const failed = missing.some((t) => t.error);

  return (
    <div className="mt-1 text-sm">
      {sent.length > 0 && (
        <p className="flex items-center gap-1 text-gray-500">
          <Check size={14} aria-hidden /> Enviada a {sent.join(" y ")}
        </p>
      )}
      {missing.length > 0 && (
        <p className={`flex flex-wrap items-center gap-x-2 ${failed ? "text-red-700" : "text-gray-500"}`}>
          <span className="flex items-center gap-1">
            {failed ? <CircleAlert size={14} aria-hidden /> : <Clock size={14} aria-hidden />}
            {failed ? "No enviada a" : "Pendiente de enviar a"} {missing.map((t) => t.name).join(" y ")}
          </span>
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              setError(null);
              startTransition(async () => {
                const res = await syncInvoice(p.id);
                if (res.errors.length) setError(res.errors.join(" · "));
                router.refresh();
              });
            }}
            className="min-h-11 font-semibold text-brand-700 underline disabled:opacity-50"
          >
            {pending ? "Enviando…" : "Reintentar"}
          </button>
        </p>
      )}
      {error && <p className="break-words text-red-700">{error}</p>}
    </div>
  );
}
