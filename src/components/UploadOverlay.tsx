"use client";

import { useEffect, useRef } from "react";
import { LoaderCircle } from "lucide-react";

/** Fondo borroso y aviso en el centro mientras se sube una factura. */
export function UploadOverlay({ step, progress }: { step: string; progress: number | null }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    return () => d?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label="Subiendo factura"
      onCancel={(e) => e.preventDefault()}
      className="upload-overlay w-[min(18rem,calc(100vw-2rem))] rounded-lg bg-white p-6 text-center outline-none"
    >
      <LoaderCircle size={36} aria-hidden className="mx-auto animate-spin text-brand-600" />
      <p className="mt-3 text-lg font-semibold">Subiendo factura</p>
      <p aria-live="polite" className="text-sm text-gray-500">
        {step}
        {progress !== null && ` ${progress}%`}
      </p>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-gray-100">
        <div className="h-full rounded-full bg-brand-600 transition-all" style={{ width: `${progress ?? 8}%` }} />
      </div>
    </dialog>
  );
}
