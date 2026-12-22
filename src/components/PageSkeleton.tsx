import { SectionTabs } from "./SectionTabs";

/**
 * Esqueleto que se ve al instante mientras el servidor prepara la página
 * (al cambiar de mes, de estado o de pantalla), en vez de quedarse la anterior congelada.
 */
export function PageSkeleton({ withUpload = false }: { withUpload?: boolean }) {
  return (
    <div aria-busy="true" aria-live="polite">
      <span className="sr-only">Cargando…</span>
      <header className="sticky top-0 z-20 border-b border-gray-200 bg-white pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex max-w-2xl items-center px-4 pt-1">
          <div className="flex min-h-11 items-center gap-2 font-semibold text-ink">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icons/icon.svg" alt="" width={24} height={24} className="h-6 w-6 rounded-md" />
            <span className="text-lg">Facturas</span>
          </div>
        </div>
        <SectionTabs current={withUpload ? "subir" : "facturas"} />
      </header>
      <main className="mx-auto max-w-2xl animate-pulse space-y-4 px-4 py-6">
        {withUpload && <div className="h-56 rounded-lg bg-gray-100" />}
        <div className="h-7 w-40 rounded-lg bg-gray-100" />
        <div className="h-12 rounded-lg bg-gray-100" />
        <div className="flex gap-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-8 w-20 rounded-md bg-gray-100" />
          ))}
        </div>
        <div className="space-y-px overflow-hidden rounded-lg border border-gray-200 bg-white">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex items-center gap-3 p-3">
              <div className="h-11 w-11 rounded-lg bg-gray-100" />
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
