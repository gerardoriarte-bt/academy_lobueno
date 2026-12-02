import { NextResponse, type NextRequest } from "next/server";
import { evaluarAccesoAdmin } from "@/lib/auth/guard";
import { respuestaSinPermiso } from "@/lib/auth/pagina-403";
import { tieneToma1 } from "@/lib/nivelacion/toma";
import { decidirPuertaDemo } from "@/lib/demo/puerta";
import { modoDemoActivo } from "@/lib/auth/entorno";
import { cookiesDesdeHeader, tokenDeSesionActiva, usuarioDesdeToken } from "@/lib/auth/sesion";

/**
 * Primera barrera, con códigos HTTP reales. NO es la única: el layout, cada página, cada server
 * action y cada /api/admin/* repiten el chequeo con la misma regla (lib/auth/guard.ts).
 * Lee la base en cada request (D5, I22).
 */
/** La demo no se indexa en buscadores (sobre todo la pública). */
function conNoindex(res: NextResponse): NextResponse {
  if (modoDemoActivo()) res.headers.set("X-Robots-Tag", "noindex, nofollow");
  return res;
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  // MODO DEMO: todo el sitio (también /ingresar y las rutas que el matcher dejaba afuera) queda
  // detrás de la contraseña. Sin MODO_DEMO=1 esto no hace nada.
  if (decidirPuertaDemo(request.headers.get("authorization")) === "pedir_clave") {
    return new Response("Demo protegida: se necesita la contraseña.", {
      status: 401,
      headers: { "WWW-Authenticate": 'Basic realm="Demo Academy LoBueno", charset="UTF-8"', "Cache-Control": "no-store" },
    });
  }
  if (EXCLUIDAS_SIN_SESION.test(pathname.slice(1))) return conNoindex(NextResponse.next());
  const token = await tokenDeSesionActiva(cookiesDesdeHeader(request.headers.get("cookie")));
  const esApi = pathname.startsWith("/api/");

  if (pathname === "/admin" || pathname.startsWith("/admin/") || pathname.startsWith("/api/admin/")) {
    const decision = await evaluarAccesoAdmin(token);
    if (decision.tipo === "ok") return conNoindex(NextResponse.next());
    if (esApi) {
      return decision.tipo === "sin_sesion"
        ? Response.json({ error: "Necesitas iniciar sesión." }, { status: 401 })
        : Response.json({ error: "Esta sección es solo para el superadmin." }, { status: 403 });
    }
    if (decision.tipo === "sin_sesion") return NextResponse.redirect(new URL("/ingresar", request.url));
    return respuestaSinPermiso();
  }

  const usuario = await usuarioDesdeToken(token);
  if (!usuario) {
    if (esApi) return Response.json({ error: "Necesitas iniciar sesión." }, { status: 401 });
    return NextResponse.redirect(new URL("/ingresar", request.url));
  }
  // I18: sin la toma 1 de la nivelación, inicio, catálogo y retos redirigen con un 307 real. Es la
  // primera barrera; cada página repite el chequeo (`requireNivelado`) y la API de retos también.
  // D7: el superadmin no pasa por la nivelación.
  const esPantallaDeRetos = pathname === "/" || pathname === "/catalogo" || pathname.startsWith("/catalogo/") || pathname === "/mapa" || pathname.startsWith("/reto/");
  if (esPantallaDeRetos && usuario.rol !== "superadmin" && !(await tieneToma1(usuario.id))) {
    return NextResponse.redirect(new URL("/nivelacion", request.url));
  }
  return conNoindex(NextResponse.next());
}

/**
 * Rutas que NO piden sesión (antes las dejaba afuera el matcher). El matcher ahora cubre todo menos
 * `/api/salud`, para que la puerta de la demo también proteja estas; la regla de sesión es la misma.
 */
const EXCLUIDAS_SIN_SESION =
  /^(_next\/static|_next\/image|favicon\.ico|ingresar|pide-acceso|sin-permiso|api\/auth|api\/test-login)|\.(png|svg|ico|webp|jpg)$/;

export const config = {
  matcher: ["/((?!api/salud).*)"],
};
