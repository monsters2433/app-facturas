import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-6">
      <h1 className="text-2xl font-semibold">Esta página no existe</h1>
      <Link href="/" className="flex min-h-12 items-center justify-center rounded-lg bg-brand-600 px-4 font-semibold text-white active:bg-brand-700">
        Volver al inicio
      </Link>
    </main>
  );
}
