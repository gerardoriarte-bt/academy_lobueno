import { cuerpoInvalido, exigirRetoAbierto, leerJson, respuesta } from "@/lib/api/reto";
import { ErrorDeProgreso, marcarPaso, pasosHechos } from "@/lib/progress";

/**
 * PUT /api/retos/:slug/pasos/:pasoId  { hecho: boolean, intento: uuid }
 * Marca o desmarca un paso. Gate de desbloqueo en el servidor (I4), idempotente (I5), por id (I6).
 */
export async function PUT(request: Request, ctx: RouteContext<"/api/retos/[slug]/pasos/[pasoId]">) {
  const { slug, pasoId } = await ctx.params;
  const acceso = await exigirRetoAbierto(request, slug);
  if (acceso instanceof Response) return acceso;

  const cuerpo = await leerJson(request);
  if (!cuerpo || typeof cuerpo.hecho !== "boolean" || typeof cuerpo.intento !== "string") return cuerpoInvalido();

  try {
    const { cambio } = await marcarPaso({
      userId: acceso.usuario.id,
      reto: acceso.reto,
      pasoId,
      hecho: cuerpo.hecho,
      intento: cuerpo.intento,
    });
    return respuesta({ ok: true, cambio, hechos: await pasosHechos(acceso.usuario.id, acceso.reto) }, 200);
  } catch (e) {
    if (e instanceof ErrorDeProgreso) {
      return e.motivo === "paso_desconocido"
        ? respuesta({ error: "Ese paso no existe en este reto." }, 404)
        : cuerpoInvalido();
    }
    throw e;
  }
}
