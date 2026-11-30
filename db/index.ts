import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema.ts";

export type Db = PostgresJsDatabase<typeof schema>;

const g = globalThis as unknown as { __academiaDb?: { sql: ReturnType<typeof postgres>; db: Db } };

/** Conexión única por proceso (también en dev, donde Next recarga módulos). */
export function getDb(): Db {
  if (!g.__academiaDb) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("Falta DATABASE_URL.");
    const sql = postgres(url, { max: 10, onnotice: () => {} });
    g.__academiaDb = { sql, db: drizzle(sql, { schema }) };
  }
  return g.__academiaDb.db;
}

/** Para scripts y tests: cierra el pool. */
export async function cerrarDb(): Promise<void> {
  if (g.__academiaDb) {
    const { sql } = g.__academiaDb;
    g.__academiaDb = undefined;
    await sql.end({ timeout: 5 });
  }
}

export * as tablas from "./schema.ts";
