import { and, count, eq, sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { getDb } from "../../db/index.ts";
import { events, progresoPasos } from "../../db/schema.ts";
import { ErrorDeProgreso, marcarPaso, pasosHechos } from "../../lib/progress/index.ts";
import { cerrarDb, limpiarBase, personaConSesion, retoDePrueba, uuid } from "../helpers/db.ts";

beforeEach(limpiarBase);
afterAll(cerrarDb);

const filas = async (userId: string, retoSlug = "reto-t") =>
  getDb()
    .select()
    .from(progresoPasos)
    .where(and(eq(progresoPasos.userId, userId), eq(progresoPasos.retoSlug, retoSlug)));
const eventosDe = async (userId: string, tipo: string) =>
  getDb()
    .select()
    .from(events)
    .where(and(eq(events.userId, userId), eq(events.tipo, tipo)));

describe("I5 · marcar y desmarcar un paso es idempotente (Postgres real, requests paralelos)", () => {
  it("3 marcas en paralelo con el MISMO intento dejan 1 fila y 1 evento", async () => {
    const p = await personaConSesion("ana@academia.test");
    const reto = retoDePrueba("reto-t", 1);
    const intento = uuid();
    const r = await Promise.all(
      [1, 2, 3].map(() => marcarPaso({ userId: p.userId, reto, pasoId: "a", hecho: true, intento })),
    );
    expect(r.filter((x) => x.cambio)).toHaveLength(1);
    expect(await filas(p.userId)).toHaveLength(1);
    expect(await eventosDe(p.userId, "paso_completado")).toHaveLength(1);
  });

  it("3 marcas en paralelo con intentos DISTINTOS (dos pestañas, doble clic) dejan 1 fila y 1 evento", async () => {
    const p = await personaConSesion("ana@academia.test");
    const reto = retoDePrueba("reto-t", 1);
    const r = await Promise.all(
      [1, 2, 3].map(() => marcarPaso({ userId: p.userId, reto, pasoId: "a", hecho: true, intento: uuid() })),
    );
    expect(r.filter((x) => x.cambio)).toHaveLength(1);
    expect(await filas(p.userId)).toHaveLength(1);
    expect(await eventosDe(p.userId, "paso_completado")).toHaveLength(1);
  });

  it("3 desmarcas en paralelo dejan 0 filas y 1 solo evento `paso_desmarcado`", async () => {
    const p = await personaConSesion("ana@academia.test");
    const reto = retoDePrueba("reto-t", 1);
    await marcarPaso({ userId: p.userId, reto, pasoId: "a", hecho: true, intento: uuid() });
    await Promise.all(
      [1, 2, 3].map(() => marcarPaso({ userId: p.userId, reto, pasoId: "a", hecho: false, intento: uuid() })),
    );
    expect(await filas(p.userId)).toHaveLength(0);
    expect(await eventosDe(p.userId, "paso_desmarcado")).toHaveLength(1);
  });

  it("desmarcar un paso que nunca se marcó no inventa un evento", async () => {
    const p = await personaConSesion("ana@academia.test");
    const r = await marcarPaso({ userId: p.userId, reto: retoDePrueba("reto-t", 1), pasoId: "a", hecho: false, intento: uuid() });
    expect(r.cambio).toBe(false);
    expect(await eventosDe(p.userId, "paso_desmarcado")).toHaveLength(0);
  });

  it("la BASE misma rechaza una segunda fila (user, reto, paso): el unique existe", async () => {
    const p = await personaConSesion("ana@academia.test");
    const insertar = () =>
      getDb().execute(
        sql`insert into progreso_pasos (user_id, reto_slug, paso_id) values (${p.userId}, 'reto-t', 'a')`,
      );
    await insertar();
    await expect(insertar()).rejects.toThrow();
    expect(await filas(p.userId)).toHaveLength(1);
  });

  it("dos personas pueden marcar el mismo paso (el unique incluye al usuario)", async () => {
    const a = await personaConSesion("ana@academia.test");
    const b = await personaConSesion("beto@academia.test");
    const reto = retoDePrueba("reto-t", 1);
    await marcarPaso({ userId: a.userId, reto, pasoId: "a", hecho: true, intento: uuid() });
    await marcarPaso({ userId: b.userId, reto, pasoId: "a", hecho: true, intento: uuid() });
    expect(await filas(a.userId)).toHaveLength(1);
    expect(await filas(b.userId)).toHaveLength(1);
  });

  it("un intento que no es UUID se rechaza y no toca nada", async () => {
    const p = await personaConSesion("ana@academia.test");
    await expect(
      marcarPaso({ userId: p.userId, reto: retoDePrueba("reto-t", 1), pasoId: "a", hecho: true, intento: "no-es-uuid" }),
    ).rejects.toBeInstanceOf(ErrorDeProgreso);
    expect(await filas(p.userId)).toHaveLength(0);
  });
});

describe("I17 · cada acción emite su evento, con la clave del intento", () => {
  it("marcar → desmarcar → marcar = 3 eventos y 1 fila", async () => {
    const p = await personaConSesion("ana@academia.test");
    const reto = retoDePrueba("reto-t", 1);
    await marcarPaso({ userId: p.userId, reto, pasoId: "a", hecho: true, intento: uuid() });
    await marcarPaso({ userId: p.userId, reto, pasoId: "a", hecho: false, intento: uuid() });
    await marcarPaso({ userId: p.userId, reto, pasoId: "a", hecho: true, intento: uuid() });
    expect(await eventosDe(p.userId, "paso_completado")).toHaveLength(2);
    expect(await eventosDe(p.userId, "paso_desmarcado")).toHaveLength(1);
    expect(await filas(p.userId)).toHaveLength(1);
  });

  it("el evento lleva usuario, reto, versión del reto y paso; la hora es del servidor", async () => {
    const p = await personaConSesion("ana@academia.test");
    await marcarPaso({ userId: p.userId, reto: retoDePrueba("reto-t", 1), pasoId: "b", hecho: true, intento: uuid() });
    const [e] = await eventosDe(p.userId, "paso_completado");
    expect(e).toMatchObject({ userId: p.userId, retoId: "reto-t", retoVersion: 1, pasoId: "b" });
    const [{ distancia }] = await getDb()
      .select({ distancia: sql<number>`abs(extract(epoch from (now() - ${events.createdAt})))::float` })
      .from(events)
      .where(eq(events.id, e.id));
    expect(distancia).toBeLessThan(30);
  });

  it("reintentar un intento VIEJO después de otro cambio no revierte el estado ni suma eventos", async () => {
    const p = await personaConSesion("ana@academia.test");
    const reto = retoDePrueba("reto-t", 1);
    const primero = uuid();
    await marcarPaso({ userId: p.userId, reto, pasoId: "a", hecho: true, intento: primero });
    await marcarPaso({ userId: p.userId, reto, pasoId: "a", hecho: false, intento: uuid() });
    const retry = await marcarPaso({ userId: p.userId, reto, pasoId: "a", hecho: true, intento: primero });
    expect(retry.cambio).toBe(false);
    expect(await filas(p.userId)).toHaveLength(0);
    const [{ n }] = await getDb().select({ n: count() }).from(events).where(eq(events.userId, p.userId));
    // login + marcar + desmarcar
    expect(n).toBe(3);
  });
});

describe("I6 · el progreso se ancla a ids estables, no a posiciones", () => {
  it("se guarda el ID del paso, no su índice", async () => {
    const p = await personaConSesion("ana@academia.test");
    await marcarPaso({ userId: p.userId, reto: retoDePrueba("reto-t", 1, ["a", "b", "c"]), pasoId: "b", hecho: true, intento: uuid() });
    const [f] = await filas(p.userId);
    expect(f.pasoId).toBe("b");
  });

  it("reordenar los pasos de un reto con progreso no mueve lo hecho", async () => {
    const p = await personaConSesion("ana@academia.test");
    await marcarPaso({ userId: p.userId, reto: retoDePrueba("reto-t", 1, ["a", "b", "c"]), pasoId: "b", hecho: true, intento: uuid() });
    expect(await pasosHechos(p.userId, retoDePrueba("reto-t", 1, ["a", "b", "c"]))).toEqual(["b"]);
    // Ger reordena: ahora «b» es el tercero y «a» el segundo.
    const reordenado = retoDePrueba("reto-t", 1, ["c", "a", "b"]);
    expect(await pasosHechos(p.userId, reordenado)).toEqual(["b"]);
    expect(await pasosHechos(p.userId, retoDePrueba("reto-t", 1, ["b", "c", "a"]))).toEqual(["b"]);
  });

  it("agregar un paso al principio no corre el progreso hacia otro paso", async () => {
    const p = await personaConSesion("ana@academia.test");
    await marcarPaso({ userId: p.userId, reto: retoDePrueba("reto-t", 1, ["a", "b", "c"]), pasoId: "a", hecho: true, intento: uuid() });
    const conNuevo = retoDePrueba("reto-t", 1, ["nuevo", "a", "b", "c"]);
    expect(await pasosHechos(p.userId, conNuevo)).toEqual(["a"]);
    // Y se puede marcar el nuevo sin pisar «a».
    await marcarPaso({ userId: p.userId, reto: conNuevo, pasoId: "nuevo", hecho: true, intento: uuid() });
    expect(await pasosHechos(p.userId, conNuevo)).toEqual(["nuevo", "a"]);
  });

  it("un paso retirado del reto deja de contar, sin romper nada", async () => {
    const p = await personaConSesion("ana@academia.test");
    await marcarPaso({ userId: p.userId, reto: retoDePrueba("reto-t", 1, ["a", "b", "c"]), pasoId: "c", hecho: true, intento: uuid() });
    expect(await pasosHechos(p.userId, retoDePrueba("reto-t", 1, ["a", "b"]))).toEqual([]);
  });

  it("un id que el reto no tiene se rechaza (no se puede marcar «3»)", async () => {
    const p = await personaConSesion("ana@academia.test");
    await expect(
      marcarPaso({ userId: p.userId, reto: retoDePrueba("reto-t", 1, ["a", "b", "c"]), pasoId: "3", hecho: true, intento: uuid() }),
    ).rejects.toMatchObject({ motivo: "paso_desconocido" });
    expect(await filas(p.userId)).toHaveLength(0);
  });
});
