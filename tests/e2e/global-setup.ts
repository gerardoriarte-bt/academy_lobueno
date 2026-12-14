import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { asegurarBucket } from "../../lib/storage/index.ts";

export const SUPERADMIN = "ger-e2e@academia.test";
export const PARTICIPANTE = "participante-e2e@academia.test";

/** Deja la base e2e migrada, vacía y con una persona de cada rol. */
export default async function globalSetup() {
  const url =
    process.env.E2E_DATABASE_URL ?? "postgres://academia:academia_local@localhost:54340/academia_e2e";
  const sql = postgres(url, { max: 1, onnotice: () => {} });
  try {
    await migrate(drizzle(sql), { migrationsFolder: "db/migrations" });
    await sql`truncate table avisos_lecturas, avisos, verificaciones_retos, revision_items_reto, nivelacion_tomas, caminos_elegidos, aperturas_retos, progreso_pasos, entregas, desbloqueos_manuales, me_trabe, events, sessions, accounts, verification_tokens, allowlist, users restart identity cascade`;
    await sql`insert into allowlist (email, rol) values (${SUPERADMIN}, 'superadmin'), (${PARTICIPANTE}, 'participante')`;
  } finally {
    await sql.end();
  }
  // El bucket de capturas del e2e (mismos valores que `playwright.config.ts`). Idempotente.
  await asegurarBucket({
    endpoint: "http://127.0.0.1:54341",
    endpointPublico: "http://127.0.0.1:54341",
    region: "us-east-1",
    accessKey: "academia",
    secretKey: "academia_local_minio",
    bucket: process.env.E2E_S3_BUCKET ?? "academia-e2e",
    pathStyle: true,
  });
}
