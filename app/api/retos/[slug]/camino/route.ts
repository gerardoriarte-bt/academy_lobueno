import { cuerpoInvalido, exigirRetoAbierto, leerJson, respuesta } from "@/lib/api/reto";
import { ErrorDeCamino, elegirCamino } from "@/lib/progress/caminos";

/**
 * PUT /api/retos/:slug/camino  { camino: string, intento: uuid }
 * Elige o cambia el camino del reto (D13). No toca el progreso de los pasos (I26). Gate de desbloqueo
 * en el servidor (I4).
 */
export async function PUT(request: Request, ctx: RouteContext<"/api/retos/[slug]/camino">) {
  const { slug } = await ctx.params;
  const acceso = await exigirRetoAbierto(request, slug);
  if (acceso instanceof Response) return acceso;

  const cuerpo = await leerJson(request);
  if (!cuerpo || typeof cuerpo.camino !== "string" || typeof cuerpo.intento !== "string") return cuerpoInvalido();

  try {
    const r = await elegirCamino({
      userId: acceso.usuario.id,
      reto: acceso.reto,
      camino: cuerpo.camino,
      intento: cuerpo.intento,
    });
    return respuesta({ ok: true, cambio: r.cambio, camino: cuerpo.camino }, 200);
  } catch (e) {
    if (e instanceof ErrorDeCamino) {
      return e.motivo === "camino_invalido"
        ? respuesta({ error: "Ese camino no existe en este reto." }, 422)
        : cuerpoInvalido();
    }
    throw e;
  }
}
