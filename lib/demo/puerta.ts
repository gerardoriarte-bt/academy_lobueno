import { createHash, timingSafeEqual } from "node:crypto";
import { DEMO_PASSWORD_MIN, demoPublica, modoDemoActivo } from "../auth/entorno.ts";

type Env = Record<string, string | undefined>;

/** Compara en tiempo constante: se comparan los SHA-256 (misma longitud siempre), nunca el texto. */
export function mismaClave(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

/** Contraseña que viene en un header `Authorization: Basic …` (el usuario se ignora). */
export function claveDeBasicAuth(header: string | null | undefined): string | null {
  if (!header) return null;
  const m = /^Basic\s+(\S+)$/i.exec(header.trim());
  if (!m) return null;
  const usuarioYClave = Buffer.from(m[1], "base64").toString("utf8");
  const i = usuarioYClave.indexOf(":");
  return i < 0 ? null : usuarioYClave.slice(i + 1);
}

export type DecisionDemo = "no_aplica" | "pasa" | "pedir_clave";

/**
 * La puerta del modo demo. Sin MODO_DEMO=1 no hace nada (producción real y desarrollo). Con MODO_DEMO=1
 * y sin una DEMO_PASSWORD válida NO deja pasar a nadie (falla cerrada). Se lee del entorno en runtime.
 */
export function decidirPuertaDemo(header: string | null | undefined, env: Env = process.env): DecisionDemo {
  if (!modoDemoActivo(env)) return "no_aplica";
  if (demoPublica(env)) return "pasa";
  const esperada = env.DEMO_PASSWORD ?? "";
  if (esperada.length < DEMO_PASSWORD_MIN) return "pedir_clave";
  const dada = claveDeBasicAuth(header);
  return dada !== null && mismaClave(dada, esperada) ? "pasa" : "pedir_clave";
}
