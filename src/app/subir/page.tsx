import type { Metadata } from "next";
import { requireProfile } from "@/lib/auth";
import { currentMonth, parseMonth } from "@/lib/format";
import { AppHeader } from "@/components/AppHeader";
import { InvoicesSection } from "@/components/InvoicesSection";
import { UploadForm } from "@/components/UploadForm";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Subir factura · Facturas" };

export default async function SubirPage({
  searchParams,
}: {
  searchParams: Promise<{ mes?: string | string[] }>;
}) {
  const session = await requireProfile();
  const { mes } = await searchParams;
  const month = parseMonth(mes) ?? currentMonth();

  return (
    <>
      <AppHeader email={session.email} role={session.role} />
      <main className="mx-auto max-w-2xl space-y-8 px-4 py-6 pb-[calc(2rem+env(safe-area-inset-bottom))]">
        <UploadForm />
        <InvoicesSection month={month} basePath="/subir" canDelete={session.role === "admin"} title="Facturas subidas" />
      </main>
    </>
  );
}
