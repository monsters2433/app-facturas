import Link from "next/link";
import { logout } from "@/app/actions";
import type { Role } from "@/lib/types";

const tab = (active: boolean) =>
  `rounded-full px-3 py-1.5 font-medium ${active ? "bg-brand-600 text-white" : "bg-brand-50 text-brand-700"}`;

export function AppHeader({
  email,
  role,
  current,
}: {
  email: string | null;
  role: Role;
  /** Pestaña en la que está el usuario, para resaltarla. */
  current?: "subir" | "facturas";
}) {
  return (
    <header className="sticky top-0 z-20 border-b border-black/5 bg-white/90 backdrop-blur pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-3">
        <Link href="/" className="flex items-center gap-2 font-semibold text-ink">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons/icon.svg" alt="" width={32} height={32} className="h-8 w-8 rounded-lg" />
          <span className="text-lg">Facturas</span>
        </Link>
        <div className="flex items-center gap-2">
          <span className="hidden max-w-[12rem] truncate text-sm text-gray-500 sm:inline" title={email ?? ""}>
            {email}
          </span>
          <form action={logout}>
            <button
              type="submit"
              className="min-h-11 rounded-xl border border-gray-200 bg-white px-4 text-sm font-medium text-gray-700 active:bg-gray-100"
            >
              Cerrar sesión
            </button>
          </form>
        </div>
      </div>
      {role && (
        <nav className="mx-auto flex max-w-2xl gap-2 px-4 pb-3 text-sm">
          <Link href="/subir" className={tab(current === "subir")} aria-current={current === "subir" ? "page" : undefined}>
            Subir
          </Link>
          <Link
            href="/facturas"
            className={tab(current === "facturas")}
            aria-current={current === "facturas" ? "page" : undefined}
          >
            Ver por meses
          </Link>
        </nav>
      )}
    </header>
  );
}
