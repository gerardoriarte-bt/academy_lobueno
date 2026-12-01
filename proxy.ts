import { NextResponse, type NextRequest } from "next/server";
import { evaluarAccesoAdmin } from "@/lib/auth/guard";
import { respuestaSinPermiso } from "@/lib/auth/pagina-403";
import { cookiesDesdeHeader, tokenDeSesionActiva, usuarioDesdeToken } from "@/lib/auth/sesion";

/**
 * Primera barrera, con códigos HTTP reales. NO es la única: el layout, cada página, cada server
 * action y cada /api/admin/* repiten el chequeo con la misma regla (lib/auth/guard.ts).
 * Lee la base en cada request (D5, I22).
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const token = await tokenDeSesionActiva(cookiesDesdeHeader(request.headers.get("cookie")));
  const esApi = pathname.startsWith("/api/");

  if (pathname === "/admin" || pathname.startsWith("/admin/") || pathname.startsWith("/api/admin/")) {
    const decision = await evaluarAccesoAdmin(token);
    if (decision.tipo === "ok") return NextResponse.next();
    if (esApi) {
      return decision.tipo === "sin_sesion"
        ? Response.json({ error: "Necesitas iniciar sesión." }, { status: 401 })
        : Response.json({ error: "Esta sección es solo para el superadmin." }, { status: 403 });
    }
    if (decision.tipo === "sin_sesion") return NextResponse.redirect(new URL("/ingresar", request.url));
    return respuestaSinPermiso();
  }

  if (!(await usuarioDesdeToken(token))) {
    if (esApi) return Response.json({ error: "Necesitas iniciar sesión." }, { status: 401 });
    return NextResponse.redirect(new URL("/ingresar", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon\\.ico|.*\\.png$|.*\\.svg$|.*\\.ico$|.*\\.webp$|.*\\.jpg$|ingresar|pide-acceso|sin-permiso|api/auth|api/test-login).*)",
  ],
};
