import type { Options } from "postgres";

type Env = Record<string, string | undefined>;

/**
 * URL de conexión. `DATABASE_URL` manda; si no está, se arma con `DB_HOST`, `DB_USER`, `DB_PASSWORD` y
 * `DB_NAME` (`DB_PORT` por defecto 5432). En AWS la contraseña de RDS la gestiona Secrets Manager y ECS
 * la entrega como variable suelta: aquí se codifica para que un carácter raro no rompa la URL.
 */
export function urlDeBase(env: Env = process.env): string | undefined {
  const directa = env.DATABASE_URL?.trim();
  if (directa) return directa;
  const { DB_HOST: host, DB_USER: usuario, DB_PASSWORD: clave, DB_NAME: nombre } = env;
  if (!host?.trim() || !usuario || !clave || !nombre?.trim()) return undefined;
  const puerto = env.DB_PORT?.trim() || "5432";
  return `postgres://${encodeURIComponent(usuario)}:${encodeURIComponent(clave)}@${host.trim()}:${puerto}/${nombre.trim()}`;
}

/**
 * Opciones de conexión del driver `postgres`, compartidas por la app (`db/index.ts`) y por la
 * migración (`scripts/migrar.ts`). SSL: en producción SIEMPRE cifrada (RDS); fuera de producción,
 * solo si la URL lo pide (`sslmode=require|verify-*|prefer`). `sslmode=disable` en la URL la apaga
 * (la validación de entorno solo lo deja pasar hacia localhost). El entorno se lee en runtime.
 */
export function sslDeConexion(url: string, env: Env = process.env): "require" | false {
  const modo = /[?&]sslmode=([^&]+)/i.exec(url)?.[1]?.toLowerCase();
  if (modo === "disable") return false;
  if (env.NODE_ENV === "production") return "require";
  return modo && modo !== "allow" ? "require" : false;
}

export function opcionesDeConexion(url: string, env: Env = process.env): Options<Record<string, never>> {
  return { ssl: sslDeConexion(url, env), onnotice: () => {} };
}
