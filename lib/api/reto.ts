import { correoContacto } from "../contacto.ts";
import { puedeAbrirPara } from "../unlock/index.ts";
import { retosDelCatalogo } from "../unlock/index.ts";
import { retosVisiblesPara } from "../nivelacion/area.ts";
import { tieneToma1 } from "../nivelacion/toma.ts";
import { cookiesDesdeHeader, tokenDeSesionActiva, usuarioDesdeToken, type UsuarioSesion } from "../auth/sesion.ts";
import type { RetoMeta } from "../content/tipos.ts";

export const sinCache = { "cache-control": "no-store" };

export function respuesta(cuerpo: Record<string, unknown>, status: number) {
  return Response.json(cuerpo, { status, headers: sinCache });
}

/** Sesión de la request (la base se lee en cada llamada: I22). */
export async function usuarioDeLaRequest(request: Request): Promise<UsuarioSesion | null> {
  return usuarioDesdeToken(await tokenDeSesionActiva(cookiesDesdeHeader(request.headers.get("cookie"))));
}

/**
 * Entrada común de todo endpoint `/api/retos/[slug]/*`: sesión (401), reto existente (404) y
 * gate de desbloqueo EN EL SERVIDOR (403, I4). Devuelve el usuario y el reto, o la `Response`.
 */
export async function exigirRetoAbierto(
  request: Request,
  slug: string,
): Promise<{ usuario: UsuarioSesion; reto: RetoMeta } | Response> {
  const usuario = await usuarioDeLaRequest(request);
  if (!usuario) return respuesta({ error: "Necesitas iniciar sesión." }, 401);

  const esSuperadmin = usuario.rol === "superadmin";
  // I18: sin la toma 1 de la nivelación no hay retos, tampoco por API. D7: el superadmin no pasa por ahí.
  if (!esSuperadmin && !(await tieneToma1(usuario.id))) {
    return respuesta(
      { error: "Antes de empezar, completa la nivelación.", motivo: "sin_nivelacion" },
      403,
    );
  }

  // D8: quien respondió «Otra» solo ve retos `areas: [todas]`; para el resto, el reto «no existe».
  // D7: el superadmin abre cualquier reto (también borrador); el área y el desbloqueo no lo frenan.
  const acceso = await puedeAbrirPara(
    usuario,
    slug,
    esSuperadmin ? retosDelCatalogo() : await retosVisiblesPara(usuario.id),
  );
  if (!acceso.ok) {
    if (acceso.motivo === "no_existe") return respuesta({ error: "Ese reto no existe." }, 404);
    const previo = acceso.previo;
    return respuesta(
      {
        error:
          acceso.motivo === "proximamente"
            ? "Este reto todavía no está listo."
            : `Este reto todavía está bloqueado. Termina el reto ${previo?.orden ?? acceso.reto.orden - 1} para abrirlo.`,
        motivo: acceso.motivo,
        contacto: correoContacto(),
      },
      403,
    );
  }
  return { usuario, reto: acceso.reto };
}

/** Cuerpo JSON como objeto, o null si no lo es. Exige `application/json` (defensa extra contra formularios de otros sitios). */
export async function leerJson(request: Request): Promise<Record<string, unknown> | null> {
  if (!(request.headers.get("content-type") ?? "").includes("application/json")) return null;
  try {
    const cuerpo: unknown = await request.json();
    return cuerpo && typeof cuerpo === "object" && !Array.isArray(cuerpo) ? (cuerpo as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export const cuerpoInvalido = () => respuesta({ error: "No pudimos leer lo que enviaste. Recarga la página e inténtalo de nuevo." }, 400);
