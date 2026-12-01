import { and, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { getDb } from "../../db/index.ts";
import { desbloqueosManuales, entregas, events } from "../../db/schema.ts";
import { enviarEntrega } from "../../lib/entregas/index.ts";
import { calcularEstados, datosVacios, desbloquearManualmente, estadosDe, puedeAbrir } from "../../lib/unlock/index.ts";
import { cerrarDb, limpiarBase, personaConSesion, retoDePrueba, uuid } from "../helpers/db.ts";

beforeEach(limpiarBase);
afterAll(cerrarDb);

const R1 = retoDePrueba("r1", 1);
const R2 = retoDePrueba("r2", 2);
const R3 = retoDePrueba("r3", 3);
const RETOS = [R1, R2, R3];

describe("I4 / I7 · regla de desbloqueo (pura)", () => {
  it("el primero está abierto y el resto bloqueado, cada uno apuntando al que falta", () => {
    const e = calcularEstados(RETOS, datosVacios());
    expect(e.get("r1")?.estado).toBe("disponible");
    expect(e.get("r2")).toMatchObject({ estado: "bloqueado", previo: { id: "r1" } });
    expect(e.get("r3")).toMatchObject({ estado: "bloqueado", previo: { id: "r2" } });
  });

  it("con una entrega del N se abre el N+1, y SOLO el N+1", () => {
    const d = datosVacios();
    d.entregados.add("r1");
    const e = calcularEstados(RETOS, d);
    expect(e.get("r1")?.estado).toBe("completado");
    expect(e.get("r2")?.estado).toBe("disponible");
    expect(e.get("r3")?.estado).toBe("bloqueado");
  });

  it("marcar todos los pasos NO abre el siguiente: hace falta la entrega", () => {
    const d = datosVacios();
    d.pasosHechos.set("r1", new Set(["a", "b", "c"]));
    const e = calcularEstados(RETOS, d);
    expect(e.get("r1")?.estado).toBe("en-curso");
    expect(e.get("r2")?.estado).toBe("bloqueado");
  });

  it("el desbloqueo manual abre ESE reto y no los demás", () => {
    const d = datosVacios();
    d.desbloqueados.add("r3");
    const e = calcularEstados(RETOS, d);
    expect(e.get("r2")?.estado).toBe("bloqueado");
    expect(e.get("r3")?.estado).toBe("disponible");
  });

  it("un reto en borrador es «Próximamente» aunque lo anterior esté entregado", () => {
    const d = datosVacios();
    d.entregados.add("r1");
    const e = calcularEstados([R1, retoDePrueba("r2", 2, ["a"], { estado: "borrador" })], d);
    expect(e.get("r2")?.estado).toBe("proximamente");
  });

  it("todas las rutas se abren al terminar TODO el tronco común, y dentro de cada una se sigue el orden (D12)", () => {
    const a1 = retoDePrueba("a-1", 1, ["a"], { recorrido: "ruta", ruta: "agentes" });
    const a2 = retoDePrueba("a-2", 2, ["a"], { recorrido: "ruta", ruta: "agentes" });
    const b1 = retoDePrueba("b-1", 1, ["a"], { recorrido: "ruta", ruta: "creativa" });
    const todos = [...RETOS, a1, a2, b1];
    const d = datosVacios();
    d.entregados.add("r1");
    d.entregados.add("r2");
    expect(calcularEstados(todos, d).get("a-1")).toMatchObject({ estado: "bloqueado", previo: { id: "r3" } });
    expect(calcularEstados(todos, d).get("b-1")).toMatchObject({ estado: "bloqueado", previo: { id: "r3" } });
    d.entregados.add("r3");
    const e = calcularEstados(todos, d);
    // Las dos rutas se abren juntas; el segundo de cada ruta espera al primero.
    expect(e.get("a-1")?.estado).toBe("disponible");
    expect(e.get("b-1")?.estado).toBe("disponible");
    expect(e.get("a-2")).toMatchObject({ estado: "bloqueado", previo: { id: "a-1" } });
    d.entregados.add("a-1");
    expect(calcularEstados(todos, d).get("a-2")?.estado).toBe("disponible");
    // Terminar una ruta no abre ni cierra la otra.
    expect(calcularEstados(todos, d).get("b-1")?.estado).toBe("disponible");
  });

  it("D14: un reto con `bloquea: false` queda abierto con su recorrido y NO frena lo siguiente", () => {
    const libre = retoDePrueba("libre", 4, ["a"], { bloquea: false });
    const r5 = retoDePrueba("r5", 5);
    const ruta1 = retoDePrueba("ruta-1", 1, ["a"], { recorrido: "ruta", ruta: "agentes" });
    const libreEnRuta = retoDePrueba("ruta-libre", 2, ["a"], { recorrido: "ruta", ruta: "agentes", bloquea: false });
    const todos = [R1, R2, R3, libre, r5, ruta1, libreEnRuta];
    const d = datosVacios();
    let e = calcularEstados(todos, d);
    // Abierto desde el primer día, aunque esté en la posición 4 del tronco.
    expect(e.get("libre")?.estado).toBe("disponible");
    // El que bloquea de la ruta y el libre de la ruta siguen cerrados hasta terminar el tronco.
    expect(e.get("ruta-libre")?.estado).toBe("bloqueado");
    d.entregados.add("r1");
    d.entregados.add("r2");
    d.entregados.add("r3");
    e = calcularEstados(todos, d);
    // r5 se abre con r3 entregado: «libre» (sin entregar) no lo frena.
    expect(e.get("r5")?.estado).toBe("disponible");
    // Las rutas siguen cerradas porque r5 SÍ bloquea y no está entregado; «libre» no cuenta.
    expect(e.get("ruta-1")).toMatchObject({ estado: "bloqueado", previo: { id: "r5" } });
    expect(e.get("ruta-libre")?.estado).toBe("bloqueado");
    // Con todo lo que bloquea entregado, la ruta se abre (también su reto libre) aunque «libre» siga sin entregar.
    d.entregados.add("r5");
    e = calcularEstados(todos, d);
    expect(e.get("libre")?.estado).toBe("disponible");
    expect(e.get("ruta-1")?.estado).toBe("disponible");
    expect(e.get("ruta-libre")?.estado).toBe("disponible");
  });

  it("D14: un reto del tronco que bloquea y no está entregado SÍ mantiene cerradas las rutas", () => {
    const ruta1 = retoDePrueba("ruta-1", 1, ["a"], { recorrido: "ruta", ruta: "agentes" });
    const d = datosVacios();
    d.entregados.add("r1");
    d.entregados.add("r2");
    expect(calcularEstados([...RETOS, ruta1], d).get("ruta-1")?.estado).toBe("bloqueado");
  });
});

describe("I7 · contra la base: la entrega enviada abre el siguiente", () => {
  it("antes de entregar, r2 está bloqueado; al enviar la entrega de r1 (sin esperar a Ger), se abre", async () => {
    const p = await personaConSesion("ana@academia.test");
    const antes = await puedeAbrir(p.userId, "r2", RETOS);
    expect(antes).toMatchObject({ ok: false, motivo: "bloqueado" });

    const r = await enviarEntrega({ userId: p.userId, reto: R1, contenido: "mi prompt", intento: uuid() });
    expect(r).toEqual({ ok: true, creada: true });
    // La entrega queda en estado `enviada`: nadie la aprobó y aun así se abre.
    const [fila] = await getDb().select().from(entregas).where(eq(entregas.userId, p.userId));
    expect(fila.estado).toBe("enviada");

    const despues = await puedeAbrir(p.userId, "r2", RETOS);
    expect(despues).toMatchObject({ ok: true });
    expect(await puedeAbrir(p.userId, "r3", RETOS)).toMatchObject({ ok: false, motivo: "bloqueado" });
  });

  it("que Ger pida un ajuste NO vuelve a bloquear lo ya abierto", async () => {
    const p = await personaConSesion("ana@academia.test");
    await enviarEntrega({ userId: p.userId, reto: R1, contenido: "mi prompt", intento: uuid() });
    await getDb().update(entregas).set({ estado: "ajuste_pedido", comentario: "Falta el formato", revisadaEn: new Date() }).where(eq(entregas.userId, p.userId));
    expect(await puedeAbrir(p.userId, "r2", RETOS)).toMatchObject({ ok: true });
    const { estados } = await estadosDe(p.userId, RETOS);
    expect(estados.get("r1")?.estado).toBe("completado");
  });

  it("la entrega de OTRA persona no abre nada para mí", async () => {
    const a = await personaConSesion("ana@academia.test");
    const b = await personaConSesion("beto@academia.test");
    await enviarEntrega({ userId: a.userId, reto: R1, contenido: "mi prompt", intento: uuid() });
    expect(await puedeAbrir(a.userId, "r2", RETOS)).toMatchObject({ ok: true });
    expect(await puedeAbrir(b.userId, "r2", RETOS)).toMatchObject({ ok: false, motivo: "bloqueado" });
  });

  it("un reto que no existe da `no_existe`; uno en borrador, `proximamente`", async () => {
    const p = await personaConSesion("ana@academia.test");
    expect(await puedeAbrir(p.userId, "fantasma", RETOS)).toEqual({ ok: false, motivo: "no_existe" });
    const borrador = [R1, retoDePrueba("r2", 2, ["a"], { estado: "borrador" })];
    expect(await puedeAbrir(p.userId, "r2", borrador)).toMatchObject({ ok: false, motivo: "proximamente" });
  });
});

describe("I7 · desbloqueo manual del superadmin, registrado como evento", () => {
  it("abre el reto, guarda quién lo hizo y emite `desbloqueo_manual` para la persona", async () => {
    const admin = await personaConSesion("ger@academia.test", "superadmin");
    const p = await personaConSesion("ana@academia.test");
    expect(await puedeAbrir(p.userId, "r3", RETOS)).toMatchObject({ ok: false });

    const r = await desbloquearManualmente({ adminId: admin.userId, userId: p.userId, retoSlug: "r3" }, RETOS);
    expect(r).toEqual({ ok: true, yaEstaba: false });
    expect(await puedeAbrir(p.userId, "r3", RETOS)).toMatchObject({ ok: true });

    const [fila] = await getDb().select().from(desbloqueosManuales).where(eq(desbloqueosManuales.userId, p.userId));
    expect(fila).toMatchObject({ retoSlug: "r3", adminId: admin.userId });
    const evs = await getDb()
      .select()
      .from(events)
      .where(and(eq(events.userId, p.userId), eq(events.tipo, "desbloqueo_manual")));
    expect(evs).toHaveLength(1);
    expect(evs[0]).toMatchObject({ retoId: "r3", props: { admin_id: admin.userId } });
  });

  it("repetirlo (doble clic, dos pestañas en paralelo) no duplica la fila ni el evento", async () => {
    const admin = await personaConSesion("ger@academia.test", "superadmin");
    const p = await personaConSesion("ana@academia.test");
    const r = await Promise.all(
      [1, 2, 3].map(() => desbloquearManualmente({ adminId: admin.userId, userId: p.userId, retoSlug: "r3" }, RETOS)),
    );
    expect(r.filter((x) => x.ok && !x.yaEstaba)).toHaveLength(1);
    expect(await getDb().select().from(desbloqueosManuales)).toHaveLength(1);
    const evs = await getDb().select().from(events).where(eq(events.tipo, "desbloqueo_manual"));
    expect(evs).toHaveLength(1);
  });

  it("no se puede desbloquear un borrador, un reto inexistente ni a una persona inexistente", async () => {
    const admin = await personaConSesion("ger@academia.test", "superadmin");
    const p = await personaConSesion("ana@academia.test");
    const retos = [R1, retoDePrueba("r2", 2, ["a"], { estado: "borrador" })];
    expect(await desbloquearManualmente({ adminId: admin.userId, userId: p.userId, retoSlug: "r2" }, retos)).toEqual({
      ok: false,
      motivo: "reto_no_disponible",
    });
    expect(await desbloquearManualmente({ adminId: admin.userId, userId: p.userId, retoSlug: "x" }, retos)).toEqual({
      ok: false,
      motivo: "reto_no_existe",
    });
    expect(await desbloquearManualmente({ adminId: admin.userId, userId: "no-existe", retoSlug: "r1" }, retos)).toEqual({
      ok: false,
      motivo: "persona_no_existe",
    });
    expect(await getDb().select().from(desbloqueosManuales)).toHaveLength(0);
  });
});

describe("I5 · enviar la entrega es idempotente", () => {
  it("3 envíos en paralelo (mismo intento) dejan 1 entrega y 1 evento `entrega_enviada`", async () => {
    const p = await personaConSesion("ana@academia.test");
    const intento = uuid();
    const r = await Promise.all(
      [1, 2, 3].map(() => enviarEntrega({ userId: p.userId, reto: R1, contenido: "mi prompt", intento })),
    );
    expect(r.filter((x) => x.ok && x.creada)).toHaveLength(1);
    expect(await getDb().select().from(entregas)).toHaveLength(1);
    expect(await getDb().select().from(events).where(eq(events.tipo, "entrega_enviada"))).toHaveLength(1);
  });

  it("3 envíos en paralelo con intentos DISTINTOS (dos pestañas) dejan 1 entrega y 1 evento", async () => {
    const p = await personaConSesion("ana@academia.test");
    const r = await Promise.all(
      [1, 2, 3].map(() => enviarEntrega({ userId: p.userId, reto: R1, contenido: "mi prompt", intento: uuid() })),
    );
    expect(r.filter((x) => x.ok && x.creada)).toHaveLength(1);
    expect(await getDb().select().from(entregas)).toHaveLength(1);
    expect(await getDb().select().from(events).where(eq(events.tipo, "entrega_enviada"))).toHaveLength(1);
  });

  it("tras pedir un ajuste, el reenvío es una entrega NUEVA vinculada a la anterior (I20)", async () => {
    const p = await personaConSesion("ana@academia.test");
    await enviarEntrega({ userId: p.userId, reto: R1, contenido: "versión 1", intento: uuid() });
    await getDb().update(entregas).set({ estado: "ajuste_pedido", comentario: "Falta el formato", revisadaEn: new Date() }).where(eq(entregas.userId, p.userId));
    const r = await enviarEntrega({ userId: p.userId, reto: R1, contenido: "versión 2", intento: uuid() });
    expect(r).toEqual({ ok: true, creada: true });
    const filas = await getDb().select().from(entregas).where(eq(entregas.userId, p.userId));
    expect(filas).toHaveLength(2);
    const original = filas.find((f) => f.contenido === "versión 1")!;
    const nueva = filas.find((f) => f.contenido === "versión 2")!;
    expect(original.estado).toBe("ajuste_pedido");
    expect(nueva.entregaAnteriorId).toBe(original.id);
  });

  it("rechaza vacía, link sin https e imagen sin archivo", async () => {
    const p = await personaConSesion("ana@academia.test");
    const link = retoDePrueba("rl", 1, ["a"], { entrega: { tipo: "link" } });
    const img = retoDePrueba("ri", 1, ["a"], { entrega: { tipo: "imagen" } });
    expect(await enviarEntrega({ userId: p.userId, reto: R1, contenido: "   ", intento: uuid() })).toMatchObject({ ok: false, motivo: "vacia" });
    for (const malo of ["javascript:alert(1)", "http://inseguro.test", "no es un link"]) {
      expect(await enviarEntrega({ userId: p.userId, reto: link, contenido: malo, intento: uuid() })).toMatchObject({ ok: false, motivo: "link_invalido" });
    }
    expect(await enviarEntrega({ userId: p.userId, reto: link, contenido: "https://ejemplo.test/doc", intento: uuid() })).toEqual({ ok: true, creada: true });
    expect(await enviarEntrega({ userId: p.userId, reto: img, contenido: "x", intento: uuid() })).toMatchObject({ ok: false, motivo: "archivo_requerido" });
    expect(await getDb().select().from(entregas)).toHaveLength(1);
  });
});
