import { respuesta, sinCache, usuarioDeLaRequest } from "@/lib/api/reto";
import { urlDeCaptura } from "@/lib/entregas/acceso";

/**
 * GET /api/entregas/:id/archivo — redirige a una URL firmada de vida corta (D4, I19), SOLO para
 * el dueño de la entrega o el superadmin (I3). El bucket es privado: la URL del objeto sin firma
 * no sirve, y esta ruta no firma nada para nadie más.
 */
export async function GET(request: Request, ctx: RouteContext<"/api/entregas/[id]/archivo">) {
  const usuario = await usuarioDeLaRequest(request);
  if (!usuario) return respuesta({ error: "Necesitas iniciar sesión." }, 401);
  const { id } = await ctx.params;

  let r;
  try {
    r = await urlDeCaptura({ id: usuario.id, rol: usuario.rol }, id);
  } catch (e) {
    console.error("No se pudo firmar la URL de la captura:", e instanceof Error ? e.message : e);
    return respuesta({ error: "No pudimos cargar la captura. Inténtalo de nuevo en unos minutos." }, 503);
  }
  if (!r.ok) return respuesta({ error: "No encontramos esa captura." }, 404);
  return new Response(null, { status: 307, headers: { ...sinCache, location: r.url } });
}
