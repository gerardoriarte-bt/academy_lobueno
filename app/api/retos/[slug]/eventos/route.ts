import { cuerpoInvalido, exigirRetoAbierto, leerJson, respuesta } from "@/lib/api/reto";
import { registrarEvento } from "@/lib/events";
import { esUuid } from "@/lib/progress";

const TIPOS_PERMITIDOS = ["reto_abierto", "paso_abierto", "ayuda_abierta", "recurso_abierto"] as const;
type TipoPermitido = (typeof TIPOS_PERMITIDOS)[number];

/**
 * POST /api/retos/:slug/eventos  { tipo, pasoId?, recursoUrl?, recursoTipo?, intento: uuid }
 * Eventos de uso que el cliente avisa (I17): reto abierto, paso abierto, «Si algo falla», recurso.
 * La hora la pone el servidor (I13); la clave sale del intento del cliente.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/retos/[slug]/eventos">) {
  const { slug } = await ctx.params;
  const acceso = await exigirRetoAbierto(request, slug);
  if (acceso instanceof Response) return acceso;

  const cuerpo = await leerJson(request);
  if (
    !cuerpo ||
    typeof cuerpo.tipo !== "string" ||
    !(TIPOS_PERMITIDOS as readonly string[]).includes(cuerpo.tipo) ||
    !esUuid(cuerpo.intento)
  ) {
    return cuerpoInvalido();
  }
  const tipo = cuerpo.tipo as TipoPermitido;

  let pasoId: string | undefined;
  if (tipo === "paso_abierto") {
    if (typeof cuerpo.pasoId !== "string" || !acceso.reto.pasos.some((p) => p.id === cuerpo.pasoId)) {
      return respuesta({ error: "Ese paso no existe en este reto." }, 404);
    }
    pasoId = cuerpo.pasoId;
  }
  const props: Record<string, unknown> = {};
  if (tipo === "recurso_abierto") {
    if (typeof cuerpo.recursoUrl !== "string" || typeof cuerpo.recursoTipo !== "string") return cuerpoInvalido();
    props.recurso_url = cuerpo.recursoUrl.slice(0, 500);
    props.tipo = cuerpo.recursoTipo.slice(0, 30);
  }

  const nuevo = await registrarEvento({
    tipo,
    userId: acceso.usuario.id,
    retoId: acceso.reto.id,
    retoVersion: acceso.reto.version,
    pasoId,
    props,
    idempotencyKey: `${tipo}:${acceso.usuario.id}:${cuerpo.intento}`,
  });
  return respuesta({ ok: true, registrado: nuevo }, nuevo ? 201 : 200);
}
