/**
 * Validación del entorno al arrancar (instrumentation). En producción la app se niega a arrancar si
 * falta algo obligatorio o si hay una variable de desarrollo que jamás puede convivir con ella.
 * Todo se lee del objeto `env` en RUNTIME: `process.env.NODE_ENV` escrito literal lo reemplaza Next
 * por "production" al compilar (lección de S1). Junta TODOS los problemas en un solo mensaje.
 */

import { urlDeBase } from "../../db/conexion.ts";

type Env = Record<string, string | undefined>;

const lleno = (v: string | undefined): v is string => typeof v === "string" && v.trim() !== "";

const HOSTS_LOCALES = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);
/** Hosts donde `sslmode=disable` es aceptable (pruebas locales con Docker). Nunca RDS. */
const HOSTS_SIN_SSL = new Set([...HOSTS_LOCALES, "host.docker.internal"]);

export function hostDeUrl(url: string): string | null {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
}

export const DEMO_PASSWORD_MIN = 16;

/** Modo demo: todo el sitio detrás de una contraseña, datos ficticios y login de pruebas con botones. */
export function modoDemoActivo(env: Env = process.env): boolean {
  return env.MODO_DEMO === "1";
}

/**
 * Demo pública: sin contraseña de sitio (decisión del dueño, 2026-12-01, para mostrar a stakeholders).
 * Solo vale con MODO_DEMO=1. Compensa con: Acceso de solo lectura, sin subida de archivos y noindex.
 */
export function demoPublica(env: Env = process.env): boolean {
  return modoDemoActivo(env) && env.DEMO_PUBLICA === "1";
}

/** Variables obligatorias en producción (con su alias aceptado, si lo hay). */
const OBLIGATORIAS: { nombre: string; alias?: string; soloSinDemo?: boolean }[] = [
  { nombre: "NEXTAUTH_URL" },
  { nombre: "NEXTAUTH_SECRET", alias: "AUTH_SECRET" },
  // En la demo todavía no existe el cliente de Google: se entra con los botones de prueba.
  { nombre: "AUTH_GOOGLE_ID", alias: "GOOGLE_CLIENT_ID", soloSinDemo: true },
  { nombre: "AUTH_GOOGLE_SECRET", alias: "GOOGLE_CLIENT_SECRET", soloSinDemo: true },
  { nombre: "SUPERADMIN_EMAIL" },
  { nombre: "CONTACTOS_SOPORTE", soloSinDemo: true },
  { nombre: "S3_BUCKET" },
];

/** Devuelve la lista de problemas (vacía si el entorno es válido). */
export function problemasDeEntorno(env: Env = process.env): string[] {
  const problemas: string[] = [];
  if (env.NODE_ENV !== "production") return problemas;

  const demo = modoDemoActivo(env);
  const clave = env.DEMO_PASSWORD ?? "";
  if (demo && clave.length < DEMO_PASSWORD_MIN && !demoPublica(env)) {
    problemas.push(`MODO_DEMO=1 exige DEMO_PASSWORD de al menos ${DEMO_PASSWORD_MIN} caracteres.`);
  }
  // El proveedor de pruebas deja entrar a cualquiera de la allowlist sin pasar por Google: solo en la demo.
  if (env.AUTH_TEST_PROVIDER === "1" && !demo) {
    problemas.push(
      "AUTH_TEST_PROVIDER=1 no se permite con NODE_ENV=production (solo en modo demo: MODO_DEMO=1 y DEMO_PASSWORD). Quita la variable del entorno de producción.",
    );
  }
  for (const nombre of ["CONTENIDO_PENDIENTE_ABIERTO", "CONTENT_DIR", "CONTENT_PUBLIC_DIR"]) {
    if (nombre === "CONTENIDO_PENDIENTE_ABIERTO" && demo) continue; // la demo muestra los 17 retos
    if (lleno(env[nombre])) {
      problemas.push(`${nombre} no se permite en producción (es solo para demo y pruebas). Quítala del entorno.`);
    }
  }

  for (const { nombre, alias, soloSinDemo } of OBLIGATORIAS) {
    if (soloSinDemo && demo) continue;
    if (!lleno(env[nombre]) && !(alias && lleno(env[alias]))) {
      problemas.push(`Falta la variable obligatoria ${nombre}${alias ? ` (o ${alias})` : ""}.`);
    }
  }

  const base = urlDeBase(env);
  if (!base) problemas.push("Falta la variable obligatoria DATABASE_URL (o DB_HOST, DB_USER, DB_PASSWORD y DB_NAME).");

  const url = env.NEXTAUTH_URL?.trim();
  if (url) {
    const host = hostDeUrl(url);
    if (!host) problemas.push("NEXTAUTH_URL no es una URL válida.");
    else if (!url.toLowerCase().startsWith("https://") && !HOSTS_LOCALES.has(host)) {
      problemas.push("NEXTAUTH_URL debe empezar con https:// (solo localhost puede usar http).");
    }
  }

  const secreto = (env.NEXTAUTH_SECRET ?? env.AUTH_SECRET)?.trim();
  if (secreto && secreto.length < 32) {
    problemas.push("NEXTAUTH_SECRET es demasiado corto (mínimo 32 caracteres). Genera uno con: openssl rand -base64 32");
  }

  const email = env.SUPERADMIN_EMAIL?.trim();
  if (email && !email.includes("@")) problemas.push("SUPERADMIN_EMAIL no parece un correo.");

  if (base) {
    if (!/^postgres(ql)?:\/\//i.test(base)) problemas.push("DATABASE_URL debe empezar con postgres:// o postgresql://.");
    else if (/[?&]sslmode=disable\b/i.test(base) && !HOSTS_SIN_SSL.has(hostDeUrl(base) ?? "")) {
      problemas.push("DATABASE_URL con sslmode=disable solo se permite hacia localhost: en producción la conexión a la base va cifrada.");
    }
  }
  return problemas;
}

export function validarEntorno(env: Env = process.env): void {
  const problemas = problemasDeEntorno(env);
  if (problemas.length === 0) return;
  throw new Error(
    `La app no puede arrancar en producción: el entorno no es válido.\n${problemas.map((p) => `  - ${p}`).join("\n")}`,
  );
}

/**
 * Se lee del objeto `env` en tiempo de ejecución a propósito: `process.env.NODE_ENV` escrito
 * literal lo reemplaza Next por "production" al compilar.
 */
export function proveedorDePruebaActivo(env: Env = process.env): boolean {
  if (env.AUTH_TEST_PROVIDER !== "1") return false;
  if (env.NODE_ENV !== "production") return true;
  // En producción solo la demo, con su contraseña ya validada al arrancar.
  return modoDemoActivo(env) && ((env.DEMO_PASSWORD ?? "").length >= DEMO_PASSWORD_MIN || demoPublica(env));
}
