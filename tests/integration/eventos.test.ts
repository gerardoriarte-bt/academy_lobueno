import { count, eq, sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { getDb } from "../../db/index.ts";
import { events } from "../../db/schema.ts";
import { claveLogin, crearAdapter } from "../../lib/auth/adapter.ts";
import { registrarEvento, TIPOS_DE_EVENTO } from "../../lib/events/index.ts";
import { cerrarDb, limpiarBase, personaConSesion } from "../helpers/db.ts";

const filasDe = async (tipo: string) => getDb().select().from(events).where(eq(events.tipo, tipo));

beforeEach(limpiarBase);
afterAll(cerrarDb);

describe("I13 / I17 · el login se registra una sola vez", () => {
  it("un login crea 1 evento `login` con el usuario y la hora del servidor", async () => {
    const p = await personaConSesion("ana@example.com");
    const filas = await filasDe("login");
    expect(filas).toHaveLength(1);
    expect(filas[0].userId).toBe(p.userId);
    expect(filas[0].idempotencyKey).toBe(claveLogin(p.token));
  });

  it("repetir la creación de la MISMA sesión no duplica el evento", async () => {
    const p = await personaConSesion("ana@example.com");
    const adapter = crearAdapter();
    await getDb().execute(sql`delete from sessions where session_token = ${p.token}`);
    await adapter.createSession!({ sessionToken: p.token, userId: p.userId, expires: new Date(Date.now() + 60_000) });
    expect(await filasDe("login")).toHaveLength(1);
  });

  it("una sesión nueva (otro login) sí es otro evento", async () => {
    const p = await personaConSesion("ana@example.com");
    await crearAdapter().createSession!({
      sessionToken: "otra-sesion",
      userId: p.userId,
      expires: new Date(Date.now() + 60_000),
    });
    expect(await filasDe("login")).toHaveLength(2);
  });
});

describe("I13 / I17 · idempotencia real contra Postgres", () => {
  it("3 inserciones en paralelo con la misma idempotency_key dejan 1 fila", async () => {
    const p = await personaConSesion("ana@example.com");
    const evento = {
      tipo: "paso_completado" as const,
      userId: p.userId,
      retoId: "tu-primer-bot",
      retoVersion: 1,
      pasoId: "paso-3",
      idempotencyKey: "intento-1",
    };
    const r = await Promise.all([registrarEvento(evento), registrarEvento(evento), registrarEvento(evento)]);
    expect(r.filter(Boolean)).toHaveLength(1);
    const [{ n }] = await getDb().select({ n: count() }).from(events).where(eq(events.tipo, "paso_completado"));
    expect(n).toBe(1);
  });

  it("marcar, desmarcar, marcar = 3 eventos (claves distintas por intento)", async () => {
    const p = await personaConSesion("ana@example.com");
    const base = { userId: p.userId, retoId: "r", pasoId: "paso-1" };
    await registrarEvento({ ...base, tipo: "paso_completado", idempotencyKey: "k1" });
    await registrarEvento({ ...base, tipo: "paso_desmarcado", idempotencyKey: "k2" });
    await registrarEvento({ ...base, tipo: "paso_completado", idempotencyKey: "k3" });
    const [{ n }] = await getDb().select({ n: count() }).from(events).where(eq(events.pasoId, "paso-1"));
    expect(n).toBe(3);
  });

  it("un created_at que manda el cliente se ignora: queda la hora del servidor", async () => {
    const p = await personaConSesion("ana@example.com");
    await registrarEvento({
      tipo: "reto_abierto",
      userId: p.userId,
      idempotencyKey: "con-hora-falsa",
      // Un cliente malicioso intenta fijar su hora.
      createdAt: new Date("2001-01-01T00:00:00Z"),
      created_at: "2001-01-01T00:00:00Z",
    } as never);
    const [{ distancia }] = await getDb()
      .select({ distancia: sql<number>`abs(extract(epoch from (now() - ${events.createdAt})))::float` })
      .from(events)
      .where(eq(events.idempotencyKey, "con-hora-falsa"));
    expect(distancia).toBeLessThan(30);
  });

  it("la base misma pone created_at: un insert sin hora recibe la del servidor", async () => {
    await getDb().execute(sql`insert into events (tipo, idempotency_key) values ('login', 'crudo')`);
    const [{ distancia }] = await getDb()
      .select({ distancia: sql<number>`abs(extract(epoch from (now() - ${events.createdAt})))::float` })
      .from(events)
      .where(eq(events.idempotencyKey, "crudo"));
    expect(distancia).toBeLessThan(30);
  });

  it("un tipo fuera del catálogo se rechaza y el catálogo trae los 15 eventos de docs/admin-metricas.md §4", async () => {
    await expect(
      registrarEvento({ tipo: "inventado" as never, userId: null, idempotencyKey: "x" }),
    ).rejects.toThrow(/desconocido/);
    expect(TIPOS_DE_EVENTO).toHaveLength(15);
  });
});
