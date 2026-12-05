import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

// En Next.js 16 el antiguo "middleware" se llama "proxy".
export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    // Todo excepto ficheros estáticos, iconos y el manifest de la PWA.
    "/((?!_next/static|_next/image|favicon.ico|icons/|vendor/|sw.js|manifest.webmanifest|apple-icon|icon|robots.txt|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
