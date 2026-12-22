"use client";

/** Pantalla de error en español (en vez de la genérica de Next). */
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-6">
      <h1 className="text-2xl font-semibold">Algo ha fallado</h1>
      <p className="text-gray-600">Comprueba la conexión e inténtalo de nuevo.</p>
      <button type="button" onClick={reset} className="min-h-12 rounded-lg bg-brand-600 px-4 font-semibold text-white active:bg-brand-700">
        Reintentar
      </button>
    </main>
  );
}
