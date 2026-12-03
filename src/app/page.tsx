import { redirect } from "next/navigation";
import { requireProfile } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function Home() {
  const session = await requireProfile();
  redirect(session.role === "admin" ? "/subir" : "/facturas");
}
