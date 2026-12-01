import { cuerpoInvalido, exigirRetoAbierto, leerJson, respuesta } from "@/lib/api/reto";
import { registrarMeTrabe } from "@/lib/ayuda";

const MENSAJES = {
  intento_invalido: "No pudimos leer lo que enviaste. Recarga la página e inténtalo de nuevo.",
  paso_desconocido: "Ese paso no existe en este reto.",
  motivo_invalido: "Elige qué te pasó para que Ger sepa cómo ayudarte.",
  texto_muy_largo: "Tu mensaje es demasiado largo. Acórtalo e inténtalo de nuevo.",
} as const;

/**
 * POST /api/retos/:slug/me-trabe  { pasoId, motivo, texto?, intento: uuid }
 * Nunca anónimo (I21): la persona sale de la sesión; el paso es obligatorio.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/retos/[slug]/me-trabe">) {
  const { slug } = await ctx.params;
  const acceso = await exigirRetoAbierto(request, slug);
  if (acceso instanceof Response) return acceso;

  const cuerpo = await leerJson(request);
  if (
    !cuerpo ||
    typeof cuerpo.pasoId !== "string" ||
    typeof cuerpo.motivo !== "string" ||
    typeof cuerpo.intento !== "string" ||
    (cuerpo.texto !== undefined && cuerpo.texto !== null && typeof cuerpo.texto !== "string")
  ) {
    return cuerpoInvalido();
  }

  const r = await registrarMeTrabe({
    userId: acceso.usuario.id,
    reto: acceso.reto,
    pasoId: cuerpo.pasoId,
    motivo: cuerpo.motivo,
    texto: (cuerpo.texto as string | null | undefined) ?? null,
    intento: cuerpo.intento,
  });
  if (!r.ok) return respuesta({ error: MENSAJES[r.motivo], motivo: r.motivo }, r.motivo === "paso_desconocido" ? 404 : 422);
  return respuesta({ ok: true, creado: r.creado }, r.creado ? 201 : 200);
}
