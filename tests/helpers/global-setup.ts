import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

/** Aplica las migraciones a la base de pruebas una vez antes de toda la corrida. */
export default async function setup() {
  const url =
    process.env.TEST_DATABASE_URL ?? "postgres://academia:academia_local@localhost:54340/academia_test";
  const sql = postgres(url, { max: 1, onnotice: () => {} });
  try {
    await migrate(drizzle(sql), { migrationsFolder: "db/migrations" });
  } finally {
    await sql.end();
  }
}
