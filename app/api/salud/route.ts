import { sql } from "drizzle-orm";
import { getDb } from "@/db";

/**
 * Chequeo de salud para el balanceador y el contenedor. Público a propósito (sin sesión) y sin
 * exponer nada: solo `{ ok: true }` si la base responde un `select 1`, o 503 `{ ok: false }`.
 */
export async function GET() {
  try {
    await getDb().execute(sql`select 1`);
    return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ ok: false }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
