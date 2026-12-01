import type { BrowserContext } from "@playwright/test";
import postgres from "postgres";
import { cargarContenido } from "../../lib/content/cargar.ts";

export { SUPERADMIN, PARTICIPANTE } from "./global-setup";

const URL_E2E = process.env.E2E_DATABASE_URL ?? "postgres://academia:academia_local@localhost:54340/academia_e2e";

export async function conBase<T>(fn: (sql: postgres.Sql) => Promise<T>): Promise<T> {
  const sql = postgres(URL_E2E, { max: 1, onnotice: () => {} });
  try {
    return await fn(sql);
  } finally {
    await sql.end();
  }
}

export const emailUnico = (prefijo: string) =>
  `${prefijo}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}@academia.test`;

/** Inicia sesión con el proveedor de pruebas (mismo gate que Google). Devuelve a dónde redirige. */
export async function entrarComo(context: BrowserContext, email: string, extra: Record<string, string> = {}) {
  const r = await context.request.post("/api/test-login", { form: { email, ...extra }, maxRedirects: 0 });
  if (r.status() >= 500) throw new Error(`test-login falló con ${r.status()}`);
  return { status: r.status(), destino: new URL(r.headers()["location"] ?? "http://x/").pathname };
}

export async function invitarEnBase(email: string, rol: "participante" | "superadmin" = "participante") {
  await conBase((sql) => sql`insert into allowlist (email, rol) values (${email}, ${rol})`);
}

/** Pasos reales de los retos (ids estables del MDX), para sembrar avance sin repetir ids a mano. */
export function pasosDe(slug: string): string[] {
  const reto = cargarContenido().retos.find((r) => r.slug === slug);
  if (!reto) throw new Error(`No existe el reto ${slug}`);
  return reto.pasos.map((p) => p.id);
}

/** Persona nueva en la allowlist, con sesión abierta en `context`. */
export async function nuevoParticipante(context: BrowserContext, prefijo = "p") {
  const email = emailUnico(prefijo);
  await invitarEnBase(email);
  await entrarComo(context, email);
  return email;
}

/** Siembra entregas y pasos hechos directo en la base (la persona ya tiene que haber ingresado). */
export async function sembrarAvance(
  email: string,
  avance: { entregas?: string[]; pasos?: Record<string, string[]> },
) {
  await conBase(async (sql) => {
    const [u] = await sql`select id from users where email = ${email}`;
    for (const slug of avance.entregas ?? []) {
      await sql`insert into entregas (user_id, reto_slug, reto_version, tipo, contenido, intento)
        values (${u.id}, ${slug}, 1, 'texto', 'Entrega de prueba', gen_random_uuid())`;
    }
    for (const [slug, ids] of Object.entries(avance.pasos ?? {})) {
      for (const paso of ids) {
        await sql`insert into progreso_pasos (user_id, reto_slug, paso_id) values (${u.id}, ${slug}, ${paso})`;
      }
    }
  });
}
