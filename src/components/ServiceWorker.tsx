"use client";

import { useEffect } from "react";

/** Registra /sw.js (solo se usa para "Compartir con Facturas" en Android). */
export function ServiceWorker() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => undefined);
  }, []);
  return null;
}
