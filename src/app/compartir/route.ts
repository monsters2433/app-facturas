import { NextResponse, type NextRequest } from "next/server";

/**
 * Si el service worker aún no está activo, Android envía el archivo compartido aquí.
 * No podemos pasárselo a la página, así que llevamos a "Subir" con un aviso.
 */
export async function POST(request: NextRequest) {
  return NextResponse.redirect(new URL("/subir?compartido=0", request.url), 303);
}
