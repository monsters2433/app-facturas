"use client";

import { useState, useTransition } from "react";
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

function Badge({ label, state, title }: { label: string; state: "ok" | "error" | "pending"; title?: string }) {
  const style =
    state === "ok"
      ? "bg-green-50 text-green-700"
      : state === "error"
        ? "bg-red-50 text-red-700"
        : "bg-gray-100 text-gray-500";
  const mark = state === "ok" ? "✓" : state === "error" ? "✕" : "…";
  return (
    <span title={title} className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${style}`}>
      {mark} {label}
    </span>
  );
}

/** Muestra si la factura llegó a Dropbox y a Holded, con un botón para reintentar lo que falte. */
export function SyncBadges(p: Props) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  if (!p.dropboxOn && !p.holdedOn) return null;

  const dbx = p.dropboxPath ? "ok" : p.dropboxError ? "error" : "pending";
  const hld = p.holdedId ? "ok" : p.holdedError ? "error" : "pending";
  const missing = (p.dropboxOn && dbx !== "ok") || (p.holdedOn && hld !== "ok");

  return (
    <div className="mt-1 flex flex-wrap items-center gap-1.5">
      {p.dropboxOn && <Badge label="Dropbox" state={dbx} title={p.dropboxError ?? p.dropboxPath ?? undefined} />}
      {p.holdedOn && <Badge label="Holded" state={hld} title={p.holdedError ?? undefined} />}
      {missing && (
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
          className="rounded-full px-2 py-0.5 text-xs font-semibold text-brand-700 underline active:bg-brand-50 disabled:opacity-50"
        >
          {pending ? "Enviando…" : "Reintentar"}
        </button>
      )}
      {error && <p className="w-full text-xs text-red-600">{error}</p>}
    </div>
  );
}
