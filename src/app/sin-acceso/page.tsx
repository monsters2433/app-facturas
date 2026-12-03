import { logout } from "@/app/actions";

export const metadata = { title: "Sin acceso · Facturas" };

export default function SinAccesoPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-6 text-center">
      <h1 className="text-2xl font-semibold">Tu usuario no tiene acceso</h1>
      <p className="text-gray-600">
        Has iniciado sesión, pero tu usuario no tiene un perfil asignado en la aplicación. Pide al
        administrador que revise la tabla <code>profiles</code> en Supabase.
      </p>
      <form action={logout}>
        <button
          type="submit"
          className="min-h-12 w-full rounded-xl bg-brand-600 px-4 font-semibold text-white active:bg-brand-700"
        >
          Cerrar sesión
        </button>
      </form>
    </main>
  );
}
