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

/**
 * Siembra la toma 1 de la nivelación DIRECTO en la base para que los e2e de S1–S4 pasen el gate (I18)
 * sin debilitarlo. Los e2e de la nivelación en sí usan `{ nivelar: "0" }` y hacen la encuesta de verdad.
 */
export async function nivelarEnBase(email: string) {
  await conBase(async (sql) => {
    await sql`insert into nivelacion_tomas (user_id, toma, respuestas, cuestionario_version, scoring_version, nivel, uso, criterio, area)
      select id, 1, ${sql.json({ E1: "marketing", EMPRESA: "buentipo", E2: "no", E3: "dias-0", E4: { gemini: "no", chatgpt: "no", claude: "no", copilot: "no", otra: "no" }, E6: [], E7: "no-uso", E8: "tal-cual", E9: "envio", E10: "pego-empresa", E11: "no", E12: "nada", E13: "no-se-habla", E14: "no-se-empezar", E15: "30min", E17: "no" })},
        '3', '2', 1, 0, 0, 'marketing' from users where email = ${email.trim().toLowerCase()}
      on conflict do nothing`;
  });
}

/** Inicia sesión con el proveedor de pruebas (mismo gate que Google). Devuelve a dónde redirige. `nivelar: "0"` no siembra la toma 1. */
export async function entrarComo(context: BrowserContext, email: string, extra: Record<string, string> = {}) {
  const { nivelar, ...form } = extra;
  const r = await context.request.post("/api/test-login", { form: { email, ...form }, maxRedirects: 0 });
  if (r.status() >= 500) throw new Error(`test-login falló con ${r.status()}`);
  if (nivelar !== "0" && r.status() < 400 && new URL(r.headers()["location"] ?? "http://x/").pathname === "/") {
    await nivelarEnBase(email);
  }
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
