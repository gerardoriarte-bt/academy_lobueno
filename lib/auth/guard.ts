import { cookiesDesdeHeader, tokenDeSesionActiva, usuarioDesdeToken, type UsuarioSesion } from "./sesion.ts";

export type DecisionAcceso =
  | { tipo: "ok"; usuario: UsuarioSesion }
  | { tipo: "sin_sesion" }
  | { tipo: "prohibido"; usuario: UsuarioSesion };

/** Única regla de acceso a /admin. La usan el proxy, el layout, las páginas, las acciones y /api/admin. */
export async function evaluarAccesoAdmin(token: string | null | undefined): Promise<DecisionAcceso> {
  const usuario = await usuarioDesdeToken(token);
  if (!usuario) return { tipo: "sin_sesion" };
  if (usuario.rol !== "superadmin") return { tipo: "prohibido", usuario };
  return { tipo: "ok", usuario };
}

/** Para route handlers: devuelve el usuario o la `Response` de rechazo (401 / 403). */
export async function exigirSuperadminEnApi(request: Request): Promise<UsuarioSesion | Response> {
  const decision = await evaluarAccesoAdmin(await tokenDeSesionActiva(cookiesDesdeHeader(request.headers.get("cookie"))));
  if (decision.tipo === "sin_sesion") {
    return Response.json({ error: "Necesitas iniciar sesión." }, { status: 401 });
  }
  if (decision.tipo === "prohibido") {
    return Response.json({ error: "Esta sección es solo para el superadmin." }, { status: 403 });
  }
  return decision.usuario;
}
