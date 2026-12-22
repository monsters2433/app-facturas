import Link from "next/link";
import { LogOut } from "lucide-react";
import { logout } from "@/app/actions";
import type { Role } from "@/lib/types";

const tab = (active: boolean) =>
  `-mb-px flex min-h-11 items-center border-b-2 font-semibold ${
    active ? "border-brand-600 text-brand-700" : "border-transparent text-gray-600"
  }`;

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
    <header className="sticky top-0 z-20 border-b border-gray-200 bg-white pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 pt-1">
        <Link href="/" className="flex min-h-11 items-center gap-2 font-semibold text-ink">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons/icon.svg" alt="" width={24} height={24} className="h-6 w-6 rounded-md" />
          <span className="text-lg">Facturas</span>
        </Link>
        <div className="flex min-w-0 items-center gap-3">
          <span className="hidden truncate text-sm text-gray-500 sm:inline" title={email ?? ""}>
            {email}
          </span>
          <form action={logout}>
            <button type="submit" className="flex min-h-11 items-center gap-1.5 text-sm font-medium text-gray-600 active:text-ink">
              <LogOut size={16} aria-hidden />
              Salir
            </button>
          </form>
        </div>
      </div>
      {role && (
        <nav className="mx-auto flex max-w-2xl gap-6 px-4">
          <Link href="/subir" className={tab(current === "subir")} aria-current={current === "subir" ? "page" : undefined}>
            Subir
          </Link>
          <Link href="/facturas" className={tab(current === "facturas")} aria-current={current === "facturas" ? "page" : undefined}>
            Por meses
          </Link>
        </nav>
      )}
    </header>
  );
}
