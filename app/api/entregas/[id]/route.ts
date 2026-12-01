import { respuesta, usuarioDeLaRequest } from "@/lib/api/reto";
import { leerEntregaAutorizada } from "@/lib/entregas/acceso";

/**
 * GET /api/entregas/:id — una entrega, SOLO para su dueño o el superadmin (I3).
 * Cualquier otra persona recibe 404, igual que si el id no existiera.
 * Una captura no trae URL: se pide por `/api/entregas/:id/archivo`.
 */
export async function GET(request: Request, ctx: RouteContext<"/api/entregas/[id]">) {
  const usuario = await usuarioDeLaRequest(request);
  if (!usuario) return respuesta({ error: "Necesitas iniciar sesión." }, 401);
  const { id } = await ctx.params;

  const r = await leerEntregaAutorizada({ id: usuario.id, rol: usuario.rol }, id);
  if (!r.ok) return respuesta({ error: "No encontramos esa entrega." }, 404);
  const e = r.entrega;
  return respuesta(
    {
      id: e.id,
      retoSlug: e.retoSlug,
      tipo: e.tipo,
      estado: e.estado,
      contenido: e.contenido,
      comentario: e.comentario,
      creadaEn: e.creadaEn.toISOString(),
      revisadaEn: e.revisadaEn?.toISOString() ?? null,
      archivo: e.claveArchivo ? `/api/entregas/${e.id}/archivo` : null,
    },
    200,
  );
}
