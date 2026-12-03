import type { Metadata } from "next";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Entrar · Facturas" };

export default function LoginPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6 py-10">
      <div className="mb-8 flex flex-col items-center gap-3 text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons/icon.svg" alt="" width={72} height={72} className="h-18 w-18 rounded-2xl shadow-sm" />
        <h1 className="text-3xl font-bold">Facturas</h1>
        <p className="text-gray-500">Entra con tu email y contraseña.</p>
      </div>
      <LoginForm />
    </main>
  );
}
