import type { Metadata } from "next";
import { requireProfile } from "@/lib/auth";
import { currentMonth, parseMonth } from "@/lib/format";
import { isInvoiceStatus } from "@/lib/types";
import { AppHeader } from "@/components/AppHeader";
import { fetchInvoices, InvoicesSection } from "@/components/InvoicesSection";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Facturas" };

export default async function FacturasPage({
  searchParams,
}: {
  searchParams: Promise<{ mes?: string | string[]; estado?: string | string[] }>;
}) {
  const { mes, estado } = await searchParams;
  const month = parseMonth(mes) ?? currentMonth();
  const status = isInvoiceStatus(estado) ? estado : null;
  // Sesión y facturas a la vez: dos consultas en paralelo en lugar de una tras otra.
  const [session, data] = await Promise.all([requireProfile(), fetchInvoices(month, status)]);

  return (
    <>
      <AppHeader email={session.email} role={session.role} current="facturas" />
      <main className="mx-auto max-w-2xl px-4 py-6 pb-[calc(2rem+env(safe-area-inset-bottom))]">
        <InvoicesSection month={month} basePath="/facturas" canDelete={session.role === "admin"}
          userId={session.userId}
          isAdmin={session.role === "admin"}
          status={status} data={data} />
      </main>
    </>
  );
}
