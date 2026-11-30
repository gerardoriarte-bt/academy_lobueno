import { NextResponse } from "next/server";
import { proveedorDePruebaActivo } from "@/lib/auth/entorno";
import { iniciarSesionDePrueba } from "@/lib/auth/login-prueba";
import { COOKIES_DE_SESION } from "@/lib/auth/sesion";

const COOKIE = COOKIES_DE_SESION[0];

/**
 * Login del proveedor de pruebas (e2e y desarrollo). DOS barreras independientes:
 *  (a) este archivo se llama `route.prueba.ts`: Next solo lo trata como ruta si el build corrió
 *      con AUTH_TEST_PROVIDER=1 (`pageExtensions` en next.config.ts). Sin eso la ruta no existe.
 *  (b) el chequeo de abajo, en tiempo de ejecución (nunca en NODE_ENV=production).
 */
export async function POST(request: Request) {
  if (!proveedorDePruebaActivo()) {
    return new NextResponse(null, { status: 404 });
  }
  const datos = await request.formData();
  const email = String(datos.get("email") ?? "");
  const emailVerificado = datos.get("verificado") !== "0";

  const resultado = await iniciarSesionDePrueba({ email, emailVerificado });
  if (!resultado.ok) {
    return NextResponse.redirect(new URL("/pide-acceso", request.url), 303);
  }
  const respuesta = NextResponse.redirect(new URL("/", request.url), 303);
  respuesta.cookies.set(COOKIE, resultado.sessionToken, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    expires: resultado.expires,
  });
  return respuesta;
}
