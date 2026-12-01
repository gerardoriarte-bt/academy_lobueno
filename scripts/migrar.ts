import path from "node:path";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { opcionesDeConexion, urlDeBase } from "../db/conexion.ts";

/**
 * Aplica las migraciones de `db/migrations` SIN drizzle-kit (que es de desarrollo). Se corre dentro
 * de la imagen de producción: `node scripts/migrar.ts` (en ECS, como tarea única antes de actualizar
 * el servicio). Idempotente: las ya aplicadas se saltan. Código de salida distinto de 0 si falla.
 */
const url = urlDeBase();
if (!url) {
  console.error("Falta DATABASE_URL (o DB_HOST, DB_USER, DB_PASSWORD y DB_NAME).");
  process.exit(1);
}
const carpeta = process.env.MIGRATIONS_DIR ?? path.join(process.cwd(), "db", "migrations");
const cliente = postgres(url, { max: 1, ...opcionesDeConexion(url) });
try {
  await migrate(drizzle(cliente), { migrationsFolder: carpeta });
  console.log(`Migraciones aplicadas desde ${carpeta}`);
} catch (e) {
  console.error("La migración falló:", e instanceof Error ? e.message : e);
  process.exitCode = 1;
} finally {
  await cliente.end({ timeout: 5 });
}
