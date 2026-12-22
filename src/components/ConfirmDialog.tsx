"use client";

import { useEffect, useRef } from "react";

/** Confirmación propia (sustituye a window.confirm) sobre el elemento <dialog>. */
export function ConfirmDialog({
  title,
  message,
  confirmLabel,
  cancelLabel,
  danger = false,
  onConfirm,
  onCancel,
}: {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    return () => d?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
      className="w-[min(22rem,calc(100vw-2rem))] rounded-lg bg-white p-4 text-left"
    >
      <h3 className="text-lg font-semibold">{title}</h3>
      <p className="mt-1 break-words text-gray-600">{message}</p>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <button type="button" onClick={onCancel} className="min-h-12 rounded-lg border border-gray-300 bg-white px-3 font-semibold text-ink active:bg-gray-100">
          {cancelLabel}
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className={`min-h-12 rounded-lg px-3 font-semibold text-white ${danger ? "bg-red-700 active:bg-red-800" : "bg-brand-600 active:bg-brand-700"}`}
        >
          {confirmLabel}
        </button>
      </div>
    </dialog>
  );
}
