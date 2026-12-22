import type { Metadata } from "next";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Entrar · Facturas" };

export default function LoginPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6 py-10">
      <div className="mb-6 flex items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons/icon.svg" alt="" width={40} height={40} className="h-10 w-10 rounded-lg" />
        <h1 className="text-2xl font-semibold">Facturas</h1>
      </div>
      <LoginForm />
    </main>
  );
}
