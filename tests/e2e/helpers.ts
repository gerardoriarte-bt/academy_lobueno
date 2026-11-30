import type { BrowserContext } from "@playwright/test";
import postgres from "postgres";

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
