import { cuerpoInvalido, exigirRetoAbierto, leerJson, respuesta } from "@/lib/api/reto";
import { ErrorDeProgreso, marcarPaso, pasosHechos } from "@/lib/progress";
import { caminoElegido } from "@/lib/progress/caminos";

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
      camino: await caminoElegido(acceso.usuario.id, acceso.reto.slug),
    });
    return respuesta({ ok: true, cambio, hechos: await pasosHechos(acceso.usuario.id, acceso.reto) }, 200);
  } catch (e) {
    if (e instanceof ErrorDeProgreso) {
      if (e.motivo === "paso_desconocido") return respuesta({ error: "Ese paso no existe en este reto." }, 404);
      if (e.motivo === "paso_de_otro_camino") {
        return respuesta({ error: "Ese paso es de otro camino. Elige ese camino para hacerlo." }, 409);
      }
      return cuerpoInvalido();
    }
    throw e;
  }
}
