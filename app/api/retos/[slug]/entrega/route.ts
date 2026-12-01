import { cuerpoInvalido, exigirRetoAbierto, leerJson, respuesta } from "@/lib/api/reto";
import { enviarEntrega } from "@/lib/entregas";

const MENSAJES = {
  intento_invalido: "No pudimos leer lo que enviaste. Recarga la página e inténtalo de nuevo.",
  vacia: "Escribe tu entrega antes de enviarla.",
  muy_larga: "Tu entrega es demasiado larga. Acórtala e inténtalo de nuevo.",
  link_invalido: "El enlace tiene que empezar con https://. Revísalo y vuelve a intentarlo.",
  tipo_no_soportado: "Subir capturas todavía no está disponible. Avísale a Ger y te ayudamos a entregarla.",
} as const;

/**
 * POST /api/retos/:slug/entrega  { contenido: string, intento: uuid }
 * Entrega de un reto (texto o link; las imágenes son S4). Gate de desbloqueo en el servidor (I4).
 */
export async function POST(request: Request, ctx: RouteContext<"/api/retos/[slug]/entrega">) {
  const { slug } = await ctx.params;
  const acceso = await exigirRetoAbierto(request, slug);
  if (acceso instanceof Response) return acceso;

  const cuerpo = await leerJson(request);
  if (!cuerpo || typeof cuerpo.contenido !== "string" || typeof cuerpo.intento !== "string") return cuerpoInvalido();

  const r = await enviarEntrega({
    userId: acceso.usuario.id,
    reto: acceso.reto,
    contenido: cuerpo.contenido,
    intento: cuerpo.intento,
  });
  if (!r.ok) return respuesta({ error: MENSAJES[r.motivo], motivo: r.motivo }, r.motivo === "tipo_no_soportado" ? 501 : 422);
  return respuesta({ ok: true, creada: r.creada }, r.creada ? 201 : 200);
}
