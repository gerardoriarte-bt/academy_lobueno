import { cuerpoInvalido, leerJson, respuesta, usuarioDeLaRequest } from "@/lib/api/reto";
import { validarRespuestas } from "@/lib/nivelacion/cuestionario";
import { FRASE_NIVEL, registrarToma1 } from "@/lib/nivelacion/toma";

/**
 * Envía la TOMA 1 de la nivelación (I11, I18). La persona sale SIEMPRE de la sesión: no hay `userId`
 * en el cuerpo, así nadie envía ni lee la de otra (I3). Idempotente: si la toma 1 ya existe,
 * responde 200 con la guardada y no cambia nada (doble clic, dos pestañas). Nada de GET: las
 * respuestas crudas no se sirven por API; solo las ve el superadmin en Admin · Personas.
 * TODO (fuera del piloto): tomas 2 y 3.
 */
export async function POST(request: Request) {
  const usuario = await usuarioDeLaRequest(request);
  if (!usuario) return respuesta({ error: "Necesitas iniciar sesión." }, 401);

  const cuerpo = await leerJson(request);
  if (!cuerpo) return cuerpoInvalido();
  const validadas = validarRespuestas(cuerpo.respuestas);
  if (!validadas.ok) return respuesta({ error: validadas.error }, 400);

  const { toma, creada } = await registrarToma1(usuario.id, validadas.respuestas);
  // A la persona nunca se le devuelve un puntaje numérico, solo el nivel en lenguaje humano.
  return respuesta({ ok: true, creada, nivel: toma.nivel, ...FRASE_NIVEL[toma.nivel] }, creada ? 201 : 200);
}
