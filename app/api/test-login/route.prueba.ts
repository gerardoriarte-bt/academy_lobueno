import { NextResponse } from "next/server";
import { proveedorDePruebaActivo } from "@/lib/auth/entorno";
import { iniciarSesionDePrueba } from "@/lib/auth/login-prueba";
import { enProduccion, nombreCookieSesion } from "@/lib/auth/cookies";

/**
 * Redirección con el origen que VE el navegador: detrás de un balanceador `request.url` trae el host
 * interno del contenedor (0.0.0.0:3000). Se usan los headers `Host` y `X-Forwarded-*` del proxy.
 */
function redirigir(request: Request, ruta: string) {
  const h = request.headers;
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? new URL(request.url).host;
  const proto = h.get("x-forwarded-proto")?.split(",")[0]?.trim() ?? new URL(request.url).protocol.replace(":", "");
  return new NextResponse(null, { status: 303, headers: { Location: new URL(ruta, `${proto}://${host}`).toString() } });
}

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
    return redirigir(request, "/pide-acceso");
  }
  const respuesta = redirigir(request, "/");
  respuesta.cookies.set(nombreCookieSesion(), resultado.sessionToken, {
    httpOnly: true,
    secure: enProduccion(), // solo la demo llega aquí en producción (I25)
    sameSite: "lax",
    path: "/",
    expires: resultado.expires,
  });
  return respuesta;
}
