import { renderToStaticMarkup } from "react-dom/server";
import { and, count, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db/index.ts";
import { aperturasRetos, caminosElegidos, entregas, events, progresoPasos } from "../../db/schema.ts";
import { getRetos } from "../../lib/content/retos.ts";
import { aMeta } from "../../lib/content/tipos.ts";
import { enviarEntrega, normalizarImpacto } from "../../lib/entregas/index.ts";
import { ErrorDeProgreso, marcarPaso, pasosHechos } from "../../lib/progress/index.ts";
import { ErrorDeCamino, avanceDelReto, caminoElegido, elegirCamino, pasosEfectivos } from "../../lib/progress/caminos.ts";
import { calcularEstados, datosVacios, desbloquearManualmente, estadosDe, puedeAbrir } from "../../lib/unlock/index.ts";
import { cookiesActuales } from "../helpers/next-headers.ts";
import { RESPUESTAS_BASE, cerrarDb, limpiarBase, personaConSesion, retoDePrueba, uuid } from "../helpers/db.ts";

const estado = vi.hoisted(() => ({ token: null as string | null }));
vi.mock("next/headers", () => {
  const lista = () => (estado.token ? [{ name: "next-auth.session-token", value: estado.token }] : []);
  return {
    cookies: async () => ({
      get: (nombre: string) => lista().find((c) => c.name === nombre),
      getAll: () => lista(),
    }),
    headers: async () => new Headers({ host: "localhost:3100" }),
  };
});
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ refresh() {}, push() {}, replace() {} }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/server", async (original) => ({ ...(await original<typeof import("next/server")>()), connection: async () => {} }));

beforeEach(async () => {
  await limpiarBase();
  estado.token = null;
  cookiesActuales.cookies = {};
});
afterAll(cerrarDb);

const db = () => getDb();

/** Reto con 2 pasos comunes y un camino por herramienta (D13). */
const CAMINOS = [{ id: "google" }, { id: "claude" }];
const RC = retoDePrueba(
  "rc",
  1,
  [
    { id: "comun-1" },
    { id: "g-1", camino: "google" },
    { id: "g-2", camino: "google" },
    { id: "c-1", camino: "claude" },
    { id: "comun-2" },
  ],
  { caminos: CAMINOS },
);
const contarPasos = async (userId: string) =>
  (await db().select().from(progresoPasos).where(eq(progresoPasos.userId, userId))).map((f) => f.pasoId).sort();
const marca = (userId: string, pasoId: string, camino: string | null) =>
  marcarPaso({ userId, reto: RC, pasoId, hecho: true, intento: uuid(), camino });
const elige = (userId: string, camino: string) => elegirCamino({ userId, reto: RC, camino, intento: uuid() });

describe("I26 · cambiar de camino no borra ni duplica el progreso común; se completa con comunes + camino elegido", () => {
  it("al cambiar de camino los pasos comunes (y los del otro camino) siguen guardados, una sola vez", async () => {
    const p = await personaConSesion("ana@academia.test");
    await elige(p.userId, "google");
    await marca(p.userId, "comun-1", "google");
    await marca(p.userId, "g-1", "google");
    expect(await contarPasos(p.userId)).toEqual(["comun-1", "g-1"]);

    await elige(p.userId, "claude");
    await marca(p.userId, "c-1", "claude");
    // Nada se borró ni se duplicó al cambiar: lo común y lo de Google siguen ahí, 1 fila cada uno.
    expect(await contarPasos(p.userId)).toEqual(["c-1", "comun-1", "g-1"]);

    // Ir y volver varias veces tampoco crea ni quita filas.
    for (const c of ["google", "claude", "google", "claude", "google"]) await elige(p.userId, c);
    expect(await contarPasos(p.userId)).toEqual(["c-1", "comun-1", "g-1"]);
    expect(await db().select().from(caminosElegidos).where(eq(caminosElegidos.userId, p.userId))).toHaveLength(1);
    expect(await caminoElegido(p.userId, "rc")).toBe("google");
  });

  it("el avance cuenta los pasos comunes más los del camino elegido: ni los de otro camino ni dobles", async () => {
    const p = await personaConSesion("ana@academia.test");
    await elige(p.userId, "google");
    for (const id of ["comun-1", "g-1"]) await marca(p.userId, id, "google");
    await elige(p.userId, "claude");
    await marca(p.userId, "c-1", "claude");
    const hechos = await pasosHechos(p.userId, RC);

    // Con Claude: comunes (2) + c-1 = 3 pasos; hechos: comun-1 y c-1 (g-1 NO cuenta).
    expect(avanceDelReto(RC, "claude", hechos)).toEqual({ hechos: 2, total: 3, completo: false });
    // Con Google: comunes (2) + g-1, g-2 = 4 pasos; hechos: comun-1 y g-1.
    expect(avanceDelReto(RC, "google", hechos)).toEqual({ hechos: 2, total: 4, completo: false });
    expect(pasosEfectivos(RC.pasos, "claude").map((x) => x.id)).toEqual(["comun-1", "c-1", "comun-2"]);
  });

  it("el reto se completa con los comunes + los del camino elegido, y no antes", async () => {
    const p = await personaConSesion("ana@academia.test");
    await elige(p.userId, "claude");
    for (const id of ["comun-1", "comun-2"]) await marca(p.userId, id, "claude");
    // Solo comunes: falta el paso de Claude.
    expect(avanceDelReto(RC, "claude", await pasosHechos(p.userId, RC)).completo).toBe(false);
    await marca(p.userId, "c-1", "claude");
    expect(avanceDelReto(RC, "claude", await pasosHechos(p.userId, RC))).toEqual({ hechos: 3, total: 3, completo: true });
    // Cambiar a Google: ahora faltan los pasos de Google (lo común se conserva), no está completo.
    await elige(p.userId, "google");
    expect(avanceDelReto(RC, "google", await pasosHechos(p.userId, RC))).toEqual({ hechos: 2, total: 4, completo: false });
  });

  it("sin camino elegido no se completa, aunque todos los pasos comunes estén hechos", async () => {
    const p = await personaConSesion("ana@academia.test");
    for (const id of ["comun-1", "comun-2"]) await marca(p.userId, id, null);
    expect(avanceDelReto(RC, null, await pasosHechos(p.userId, RC))).toEqual({ hechos: 2, total: 2, completo: false });
  });

  it("un reto sin caminos se completa con todos sus pasos (no cambia lo de siempre)", () => {
    const simple = retoDePrueba("s", 1, ["a", "b"]);
    expect(avanceDelReto(simple, null, ["a"])).toEqual({ hechos: 1, total: 2, completo: false });
    expect(avanceDelReto(simple, null, ["a", "b"])).toEqual({ hechos: 2, total: 2, completo: true });
  });

  it("no se puede marcar un paso de otro camino (nada se guarda ni se emite)", async () => {
    const p = await personaConSesion("ana@academia.test");
    await elige(p.userId, "claude");
    await expect(marca(p.userId, "g-1", "claude")).rejects.toMatchObject({ motivo: "paso_de_otro_camino" });
    await expect(marca(p.userId, "g-1", null)).rejects.toBeInstanceOf(ErrorDeProgreso);
    expect(await contarPasos(p.userId)).toEqual([]);
    expect(await db().select().from(events).where(eq(events.tipo, "paso_completado"))).toHaveLength(0);
  });

  it("elegir: un camino que el reto no tiene se rechaza; el mismo camino otra vez no emite nada; el cambio emite `camino_elegido`", async () => {
    const p = await personaConSesion("ana@academia.test");
    await expect(elige(p.userId, "n8n")).rejects.toBeInstanceOf(ErrorDeCamino);
    await expect(elegirCamino({ userId: p.userId, reto: RC, camino: "google", intento: "no-es-uuid" })).rejects.toMatchObject({ motivo: "intento_invalido" });
    expect(await elige(p.userId, "google")).toEqual({ cambio: true, anterior: null });
    expect(await elige(p.userId, "google")).toEqual({ cambio: false, anterior: "google" });
    expect(await elige(p.userId, "claude")).toEqual({ cambio: true, anterior: "google" });
    const evs = await db().select().from(events).where(eq(events.tipo, "camino_elegido"));
    expect(evs.map((e) => e.props)).toEqual(
      expect.arrayContaining([
        { camino: "google", anterior: null },
        { camino: "claude", anterior: "google" },
      ]),
    );
    expect(evs).toHaveLength(2);
  });

  it("3 elecciones paralelas del mismo camino dejan 1 fila y 1 evento", async () => {
    const p = await personaConSesion("ana@academia.test");
    await Promise.all([1, 2, 3].map(() => elige(p.userId, "claude")));
    expect(await db().select().from(caminosElegidos).where(eq(caminosElegidos.userId, p.userId))).toHaveLength(1);
    expect(await db().select().from(events).where(eq(events.tipo, "camino_elegido"))).toHaveLength(1);
  });

  it("elecciones paralelas repetidas: cada cambio deja un solo evento (la carrera no se esconde tras abrir conexiones)", async () => {
    const p = await personaConSesion("ana@academia.test");
    for (let ronda = 1; ronda <= 20; ronda++) {
      const camino = ronda % 2 ? "claude" : "google";
      const r = await Promise.all([1, 2, 3, 4].map(() => elige(p.userId, camino)));
      expect(r.filter((x) => x.cambio), `ronda ${ronda}`).toHaveLength(1);
      expect(await db().select().from(events).where(eq(events.tipo, "camino_elegido"))).toHaveLength(ronda);
    }
    expect(await db().select().from(caminosElegidos).where(eq(caminosElegidos.userId, p.userId))).toHaveLength(1);
  });

  it("la elección es por persona: lo que elige Ana no cambia lo de Beto", async () => {
    const ana = await personaConSesion("ana@academia.test");
    const beto = await personaConSesion("beto@academia.test");
    await elige(ana.userId, "google");
    await elige(beto.userId, "claude");
    expect(await caminoElegido(ana.userId, "rc")).toBe("google");
    expect(await caminoElegido(beto.userId, "rc")).toBe("claude");
  });
});

describe("I26 · por la API y la página (contenido de prueba: ruta demo)", () => {
  const RETOS = getRetos().map(aMeta);
  const RUTA = RETOS.find((r) => r.slug === "reto-con-caminos")!;

  async function api(ruta: "camino" | "pasos", p: { cookie: string } | null, cuerpo: unknown, pasoId?: string) {
    const url = `http://localhost/api/retos/${RUTA.slug}/${ruta}`;
    const headers: Record<string, string> = { "content-type": "application/json" };
    if (p) headers.cookie = p.cookie;
    const init = { method: "PUT", headers, body: JSON.stringify(cuerpo) };
    if (ruta === "camino") {
      const m = await import("../../app/api/retos/[slug]/camino/route.ts");
      return m.PUT(new Request(url, init), { params: Promise.resolve({ slug: RUTA.slug }) } as never);
    }
    const m = await import("../../app/api/retos/[slug]/pasos/[pasoId]/route.ts");
    return m.PUT(new Request(`${url}/${pasoId}`, init), { params: Promise.resolve({ slug: RUTA.slug, pasoId: pasoId ?? "" }) } as never);
  }

  it("la ruta está bloqueada para un participante: PUT /camino da 403 y no guarda nada; sin sesión, 401", async () => {
    const ana = await personaConSesion("ana@academia.test");
    const r = await api("camino", ana, { camino: "google", intento: uuid() });
    expect(r.status).toBe(403);
    expect((await api("camino", null, { camino: "google", intento: uuid() })).status).toBe(401);
    expect(await db().select().from(caminosElegidos)).toHaveLength(0);
  });

  it("con el reto abierto: elegir, cambiar y marcar; el paso de otro camino da 409 y el común se conserva al cambiar", async () => {
    const ger = await personaConSesion("ger@academia.test", "superadmin");
    const ana = await personaConSesion("ana@academia.test");
    await desbloquearManualmente({ adminId: ger.userId, userId: ana.userId, retoSlug: RUTA.slug }, RETOS);

    expect((await api("camino", ana, { camino: "n8n", intento: uuid() })).status).toBe(422);
    expect((await api("camino", ana, { camino: "claude" })).status).toBe(400);
    expect((await api("camino", ana, { camino: "google", intento: uuid() })).status).toBe(200);

    expect((await api("pasos", ana, { hecho: true, intento: uuid() }, "comun-uno")).status).toBe(200);
    expect((await api("pasos", ana, { hecho: true, intento: uuid() }, "g-uno")).status).toBe(200);
    // Paso de Claude con camino Google: 409, nada guardado.
    expect((await api("pasos", ana, { hecho: true, intento: uuid() }, "c-uno")).status).toBe(409);

    expect((await api("camino", ana, { camino: "claude", intento: uuid() })).status).toBe(200);
    expect((await api("pasos", ana, { hecho: true, intento: uuid() }, "c-uno")).status).toBe(200);
    expect(await contarPasos(ana.userId)).toEqual(["c-uno", "comun-uno", "g-uno"]);
    // Con Claude elegido, el paso de Google ya no se puede tocar (aunque lo hizo antes y sigue guardado).
    expect((await api("pasos", ana, { hecho: true, intento: uuid() }, "g-uno")).status).toBe(409);
    expect(await contarPasos(ana.userId)).toEqual(["c-uno", "comun-uno", "g-uno"]);
    expect((await api("camino", ana, { camino: "google", intento: uuid() })).status).toBe(200);
    expect((await api("pasos", ana, { hecho: true, intento: uuid() }, "c-uno")).status).toBe(409);
  });

  it("la página muestra el selector de caminos y solo los pasos del camino elegido", async () => {
    const ger = await personaConSesion("ger@academia.test", "superadmin");
    estado.token = ger.token;
    cookiesActuales.cookies = { "next-auth.session-token": ger.token };
    const { default: Pagina } = await import("../../app/(participante)/reto/[slug]/page.tsx");
    const arbol = JSON.stringify(await Pagina({ params: Promise.resolve({ slug: RUTA.slug }) } as never));
    expect(arbol).toContain('"caminoInicial":null');
    expect(arbol).toContain("Con Google");
    expect(arbol).toContain("Con Claude");
  });
});

describe("I27 · agregar o reordenar retos nunca re-bloquea un reto que la persona ya tenía abierto (D15)", () => {
  const A = retoDePrueba("a", 1);
  const B = retoDePrueba("b", 2);
  const C = retoDePrueba("c", 3);

  const entregar = (userId: string, reto: ReturnType<typeof retoDePrueba>) =>
    enviarEntrega({ userId, reto, contenido: "listo", intento: uuid() });

  it("insertar un reto ANTES de uno abierto no lo vuelve a bloquear (y a quien no lo tenía abierto sí lo frena)", async () => {
    const ana = await personaConSesion("ana@academia.test");
    const beto = await personaConSesion("beto@academia.test");
    await entregar(ana.userId, A);
    // Ana abre su catálogo: B está abierto y queda guardado.
    expect((await estadosDe(ana.userId, [A, B, C])).estados.get("b")?.estado).toBe("disponible");
    expect((await db().select().from(aperturasRetos).where(eq(aperturasRetos.userId, ana.userId))).map((f) => f.retoSlug).sort()).toEqual(["a", "b"]);

    // Entra un reto nuevo entre A y B: A(1), X(2), B(3), C(4).
    const X = retoDePrueba("x", 2);
    const nuevo = [A, X, retoDePrueba("b", 3), retoDePrueba("c", 4)];
    const { estados } = await estadosDe(ana.userId, nuevo);
    expect(estados.get("b")?.estado).toBe("disponible"); // Ana ya lo tenía abierto
    expect(estados.get("x")?.estado).toBe("disponible"); // y el nuevo también se abre (A está entregado)
    expect(estados.get("c")?.estado).toBe("bloqueado");

    // Control: Beto entregó A pero nunca vio B abierto en la base (sin aperturas): B sí queda tras X.
    await db().insert((await import("../../db/schema.ts")).entregas).values({ userId: beto.userId, retoSlug: "a", tipo: "texto", contenido: "x", intento: uuid() });
    const control = calcularEstados(nuevo, (await (await import("../../lib/unlock/index.ts")).cargarDatos([beto.userId])).get(beto.userId)!);
    expect(control.get("b")).toMatchObject({ estado: "bloqueado", previo: { id: "x" } });
  });

  it("reordenar (C pasa al frente) tampoco re-bloquea lo que ya estaba abierto", async () => {
    const ana = await personaConSesion("ana@academia.test");
    await entregar(ana.userId, A);
    await estadosDe(ana.userId, [A, B, C]);
    await entregar(ana.userId, B);
    await estadosDe(ana.userId, [A, B, C]);
    expect((await estadosDe(ana.userId, [A, B, C])).estados.get("c")?.estado).toBe("disponible");
    // C se mueve al orden 1 y A, B se corren: C(1) A(2) B(3).
    const reordenado = [retoDePrueba("c", 1), retoDePrueba("a", 2), retoDePrueba("b", 3)];
    const { estados } = await estadosDe(ana.userId, reordenado);
    expect(estados.get("c")?.estado).toBe("disponible");
    expect(estados.get("a")?.estado).toBe("completado");
    expect(estados.get("b")?.estado).toBe("completado");
  });

  it("la apertura queda guardada con su evento `reto_desbloqueado` UNA sola vez, aunque se calcule muchas veces en paralelo", async () => {
    const ana = await personaConSesion("ana@academia.test");
    await entregar(ana.userId, A);
    await Promise.all([1, 2, 3, 4].map(() => estadosDe(ana.userId, [A, B, C])));
    await estadosDe(ana.userId, [A, B, C]);
    const filas = await db().select().from(aperturasRetos).where(eq(aperturasRetos.userId, ana.userId));
    expect(filas.map((f) => f.retoSlug).sort()).toEqual(["a", "b"]);
    const evs = await db().select().from(events).where(and(eq(events.userId, ana.userId), eq(events.tipo, "reto_desbloqueado")));
    expect(evs.map((e) => e.retoId).sort()).toEqual(["a", "b"]);
  });

  it("un reto en borrador (pendiente) no se abre por haber estado «abierto»: sigue en «Próximamente»", () => {
    const d = datosVacios();
    d.abiertos.add("b");
    const e = calcularEstados([A, retoDePrueba("b", 2, ["a"], { estado: "borrador" })], d);
    expect(e.get("b")?.estado).toBe("proximamente");
  });

  it("puedeAbrir (el gate de la API) respeta la apertura guardada tras insertar un reto antes", async () => {
    const ana = await personaConSesion("ana@academia.test");
    await entregar(ana.userId, A);
    await estadosDe(ana.userId, [A, B]);
    const nuevo = [A, retoDePrueba("x", 2), retoDePrueba("b", 3)];
    expect(await puedeAbrir(ana.userId, "b", nuevo)).toMatchObject({ ok: true });
  });

  it("al ENTREGAR por la API se guarda la apertura del siguiente, sin esperar a que la persona abra otra página", async () => {
    const RETOS = getRetos().map(aMeta);
    const [primero, segundo] = RETOS.filter((r) => r.recorrido === "tronco-comun" && r.estado === "publicado").sort((a, b) => a.orden - b.orden);
    const ana = await personaConSesion("ana@academia.test");
    const m = await import("../../app/api/retos/[slug]/entrega/route.ts");
    const r = await m.POST(
      new Request(`http://localhost/api/retos/${primero.slug}/entrega`, {
        method: "POST",
        headers: { "content-type": "application/json", cookie: ana.cookie },
        body: JSON.stringify({ contenido: "Mi prompt", intento: uuid() }),
      }),
      { params: Promise.resolve({ slug: primero.slug }) } as never,
    );
    expect(r.status).toBe(201);
    const abiertos = (await db().select().from(aperturasRetos).where(eq(aperturasRetos.userId, ana.userId))).map((f) => f.retoSlug);
    expect(abiertos).toEqual(expect.arrayContaining([primero.slug, segundo.slug]));
  });
});

describe("D12 · el área recomienda, no limita", () => {
  const html = async (slug: string, cuerpo: "catalogo" | "inicio" = "catalogo") => {
    const { default: Pagina } =
      cuerpo === "catalogo"
        ? await import("../../app/(participante)/catalogo/page.tsx")
        : await import("../../app/(participante)/page.tsx");
    void slug;
    return renderToStaticMarkup(await Pagina());
  };
  const como = (p: { token: string }) => {
    estado.token = p.token;
    cookiesActuales.cookies = { "next-auth.session-token": p.token };
  };

  it("quien respondió «Otra» ve el mismo catálogo (tronco y rutas) y ninguna ruta destacada", async () => {
    const otra = await personaConSesion("otra@academia.test", "participante", { respuestas: { ...RESPUESTAS_BASE, E1: "otra" } });
    como(otra);
    const pagina = await html("");
    expect(pagina).toContain("Tronco común");
    expect(pagina).toContain("Ruta de prueba");
    expect(pagina).toContain("Reto con caminos");
    expect(pagina).not.toContain("Recomendada para tu área");
  });

  it("quien es del área recomendada ve la ruta destacada, y el resto del catálogo igual", async () => {
    const legal = await personaConSesion("legal@academia.test", "participante", { respuestas: { ...RESPUESTAS_BASE, E1: "legal" } });
    como(legal);
    const pagina = await html("");
    expect(pagina).toContain("Recomendada para tu área");
    expect(pagina).toContain("Reto con caminos");
    const marketing = await personaConSesion("mkt@academia.test");
    como(marketing);
    expect(await html("")).not.toContain("Recomendada para tu área");
  });

  it("el inicio lista las rutas de content/rutas.yml con su conteo real", async () => {
    const ana = await personaConSesion("ana@academia.test");
    como(ana);
    const pagina = await html("", "inicio");
    expect(pagina).toContain("Ruta de prueba");
    expect(pagina).toMatch(/1 reto · Nivel 3/);
  });

  it("un participante «Otra» puede abrir (por la API) un reto de una ruta cuando lo tiene desbloqueado", async () => {
    const ger = await personaConSesion("ger@academia.test", "superadmin");
    const otra = await personaConSesion("otra@academia.test", "participante", { respuestas: { ...RESPUESTAS_BASE, E1: "otra" } });
    const RETOS = getRetos().map(aMeta);
    await desbloquearManualmente({ adminId: ger.userId, userId: otra.userId, retoSlug: "reto-con-caminos" }, RETOS);
    const m = await import("../../app/api/retos/[slug]/camino/route.ts");
    const r = await m.PUT(
      new Request("http://localhost/api/retos/reto-con-caminos/camino", {
        method: "PUT",
        headers: { "content-type": "application/json", cookie: otra.cookie },
        body: JSON.stringify({ camino: "google", intento: uuid() }),
      }),
      { params: Promise.resolve({ slug: "reto-con-caminos" }) } as never,
    );
    expect(r.status).toBe(200);
  });
});

describe("pregunta de impacto de la entrega", () => {
  const R = retoDePrueba("rp", 1, ["a"], { entrega: { tipo: "texto" } });
  const conPregunta = { ...R, entrega: { tipo: "texto" as const, pregunta: { texto: "¿Cuántos minutos por semana te ahorraría?", tipo: "numero" as const } } };

  it("normalizarImpacto: número con coma o punto, vacío = sin respuesta, basura = inválido", () => {
    expect(normalizarImpacto({ tipo: "numero" }, "45")).toEqual({ ok: true, valor: "45" });
    expect(normalizarImpacto({ tipo: "numero" }, " 12,5 ")).toEqual({ ok: true, valor: "12.5" });
    expect(normalizarImpacto({ tipo: "numero" }, "")).toEqual({ ok: true, valor: null });
    expect(normalizarImpacto({ tipo: "numero" }, undefined)).toEqual({ ok: true, valor: null });
    for (const malo of ["abc", "-5", "1e9", "12 minutos", "1.234.5"]) expect(normalizarImpacto({ tipo: "numero" }, malo)).toEqual({ ok: false });
    expect(normalizarImpacto({ tipo: "texto" }, "x".repeat(501))).toEqual({ ok: false });
    expect(normalizarImpacto({ tipo: "texto" }, "  mucho  ")).toEqual({ ok: true, valor: "mucho" });
  });

  it("la respuesta se guarda EN la entrega, con la pregunta que se hizo", async () => {
    const p = await personaConSesion("ana@academia.test");
    expect(await enviarEntrega({ userId: p.userId, reto: conPregunta, contenido: "listo", impacto: "45", intento: uuid() })).toEqual({ ok: true, creada: true });
    const [f] = await db().select().from(entregas).where(eq(entregas.userId, p.userId));
    expect(f).toMatchObject({ impactoPregunta: "¿Cuántos minutos por semana te ahorraría?", impactoRespuesta: "45" });
  });

  it("es opcional: sin respuesta la entrega se envía y no guarda pregunta", async () => {
    const p = await personaConSesion("ana@academia.test");
    expect(await enviarEntrega({ userId: p.userId, reto: conPregunta, contenido: "listo", intento: uuid() })).toEqual({ ok: true, creada: true });
    const [f] = await db().select().from(entregas).where(eq(entregas.userId, p.userId));
    expect(f.impactoRespuesta).toBeNull();
    expect(f.impactoPregunta).toBeNull();
  });

  it("una respuesta que no es número se rechaza y NO crea la entrega ni el evento", async () => {
    const p = await personaConSesion("ana@academia.test");
    expect(await enviarEntrega({ userId: p.userId, reto: conPregunta, contenido: "listo", impacto: "mucho", intento: uuid() })).toEqual({ ok: false, motivo: "impacto_invalido" });
    expect(await db().select().from(entregas)).toHaveLength(0);
    expect(await db().select({ n: count() }).from(events).where(eq(events.tipo, "entrega_enviada"))).toEqual([{ n: 0 }]);
  });

  it("un reto sin pregunta ignora lo que llegue en `impacto`", async () => {
    const p = await personaConSesion("ana@academia.test");
    await enviarEntrega({ userId: p.userId, reto: R, contenido: "listo", impacto: "99", intento: uuid() });
    const [f] = await db().select().from(entregas).where(eq(entregas.userId, p.userId));
    expect(f.impactoRespuesta).toBeNull();
  });
});
