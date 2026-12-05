/**
 * Esqueleto que se ve al instante mientras el servidor prepara la página
 * (al cambiar de mes, de estado o de pantalla), en vez de quedarse la anterior congelada.
 */
export function PageSkeleton({ withUpload = false }: { withUpload?: boolean }) {
  return (
    <div aria-busy="true" aria-live="polite">
      <span className="sr-only">Cargando…</span>
      <header className="sticky top-0 z-20 border-b border-black/5 bg-white/90 backdrop-blur pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2 font-semibold text-ink">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icons/icon.svg" alt="" width={32} height={32} className="h-8 w-8 rounded-lg" />
            <span className="text-lg">Facturas</span>
          </div>
          <div className="h-11 w-32 rounded-xl bg-gray-100" />
        </div>
        <div className="mx-auto flex max-w-2xl gap-2 px-4 pb-3">
          <div className="h-8 w-16 rounded-full bg-brand-50" />
          <div className="h-8 w-28 rounded-full bg-brand-50" />
        </div>
      </header>
      <main className="mx-auto max-w-2xl animate-pulse space-y-4 px-4 py-6">
        {withUpload && <div className="h-56 rounded-2xl bg-gray-100" />}
        <div className="h-7 w-40 rounded-lg bg-gray-100" />
        <div className="h-12 rounded-2xl bg-gray-100" />
        <div className="flex gap-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-8 w-20 rounded-full bg-gray-100" />
          ))}
        </div>
        <div className="space-y-px overflow-hidden rounded-2xl border border-gray-200 bg-white">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex items-center gap-3 p-3">
              <div className="h-11 w-11 rounded-xl bg-gray-100" />
              <div className="flex-1 space-y-2">
                <div className="h-4 w-2/3 rounded bg-gray-100" />
                <div className="h-3 w-1/3 rounded bg-gray-100" />
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
