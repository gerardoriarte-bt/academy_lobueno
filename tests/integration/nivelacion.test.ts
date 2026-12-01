import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { and, eq, sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db/index.ts";
import { events, nivelacionTomas, users } from "../../db/schema.ts";
import { listarPersonas } from "../../lib/admin/personas.ts";
import { esRecomendada, ordenarAplicaciones } from "../../lib/content/rutas.ts";
import { areaDe, nivelRecalculado, obtenerToma1, registrarToma1, tieneToma1, tomasDe } from "../../lib/nivelacion/toma.ts";
import { CUESTIONARIO_VERSION, type Respuestas } from "../../lib/nivelacion/cuestionario.ts";
import { calcularNivel, SCORING_VERSION, UMBRALES_V2 } from "../../lib/nivelacion/score.ts";
import { cookiesActuales } from "../helpers/next-headers.ts";
import { cerrarDb, crearEntrada, limpiarBase, personaConSesion, uuid } from "../helpers/db.ts";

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
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/server", async (original) => ({ ...(await original<typeof import("next/server")>()), connection: async () => {} }));

beforeEach(async () => {
  await limpiarBase();
  estado.token = null;
  cookiesActuales.cookies = {};
});
afterAll(cerrarDb);

const HERR_NINGUNA = { gemini: "no", chatgpt: "no", claude: "no", copilot: "no", otra: "no" };
const RESPUESTAS: Respuestas = {
  E1: "marketing",
  EMPRESA: "buentipo",
  E2: "no",
  E3: "dias-5",
  E4: { ...HERR_NINGUNA, gemini: "empresa" },
  E5: "Redactar un correo a un cliente",
  E6: ["redactar", "resumir", "ideas"],
  E7: "asistentes-plantillas",
  E8: "verifico",
  E9: "reviso-puntos",
  E10: "quito-datos",
  E11: "si",
  E12: "1-3h",
  E13: "fomenta",
  E14: "no-confio",
  E15: "1h",
  E16: "Resumir las actas de las reuniones",
  E17: "si",
};
// dias-5 4 + 3 opciones→2 + asistentes 3 = 9; criterio 2 + 2 = 4 → nivel 3
const NIVEL_RESPUESTAS = 3;

const ALTAS: Respuestas = {
  ...RESPUESTAS,
  E1: "legal",
  E3: "dias-0",
  E4: HERR_NINGUNA,
  E6: [],
  E7: "no-uso",
  E8: "tal-cual",
  E9: "envio",
  E16: "Otra cosa",
};

type Persona = Awaited<ReturnType<typeof personaConSesion>>;

async function enviar(cookie: string | undefined, cuerpo: unknown, contentType = "application/json") {
  const { POST } = await import("../../app/api/nivelacion/route.ts");
  const headers: Record<string, string> = { "content-type": contentType };
  if (cookie) headers.cookie = cookie;
  return POST(new Request("http://localhost/api/nivelacion", { method: "POST", headers, body: JSON.stringify(cuerpo) }));
}
const filas = () => getDb().select().from(nivelacionTomas);
const comoPersona = (p: Persona) => {
  estado.token = p.token;
  cookiesActuales.cookies = { "next-auth.session-token": p.token };
};
const esRedireccion = (e: unknown) => String((e as { digest?: string }).digest ?? "").startsWith("NEXT_REDIRECT");
const destino = (e: unknown) => String((e as { digest?: string }).digest ?? "");

describe("I18 · el gate de la toma 1 vive en el servidor", () => {
  const paginas = async () => ({
    inicio: (await import("../../app/(participante)/page.tsx")).default as () => Promise<React.ReactElement>,
    catalogo: (await import("../../app/(participante)/catalogo/page.tsx")).default as () => Promise<React.ReactElement>,
    reto: async () =>
      (await import("../../app/(participante)/reto/[slug]/page.tsx")).default({
        params: Promise.resolve({ slug: "prompts-que-sirven" }),
      } as never) as Promise<React.ReactElement>,
  });

  for (const nombre of ["inicio", "catalogo", "reto"] as const) {
    it(`${nombre}: sin toma 1 redirige a /nivelacion y NO renderiza contenido; con toma 1 se ve`, async () => {
      const p = await personaConSesion("ana@academia.test", "participante", { nivelar: false });
      comoPersona(p);
      const pag = await paginas();
      const llamar = () => (nombre === "reto" ? pag.reto() : pag[nombre]());
      const error = await llamar().then(
        () => null,
        (e) => e,
      );
      expect(esRedireccion(error)).toBe(true);
      expect(destino(error)).toContain("/nivelacion");

      expect((await enviar(p.cookie, { respuestas: RESPUESTAS })).status).toBe(201);
      const elemento = await llamar(); // no lanza redirect
      // (el detalle del reto usa el router de Next: no se puede renderizar fuera de la app)
      if (nombre !== "reto") expect(renderToStaticMarkup(elemento).length).toBeGreaterThan(200);
    });
  }

  it("el borrador a medias NO es una toma: respuestas incompletas → 400, 0 filas, el gate sigue cerrado", async () => {
    const p = await personaConSesion("ana@academia.test", "participante", { nivelar: false });
    const incompleta: Record<string, unknown> = { ...RESPUESTAS };
    delete incompleta.E14;
    const r = await enviar(p.cookie, { respuestas: incompleta });
    expect(r.status).toBe(400);
    expect(await filas()).toHaveLength(0);
    expect(await tieneToma1(p.userId)).toBe(false);
    comoPersona(p);
    const error = await (await paginas()).inicio().then(
      () => null,
      (e) => e,
    );
    expect(destino(error)).toContain("/nivelacion");
  });

  it("la pantalla /nivelacion no redirige a quien no la hizo (si no, sería un bucle)", async () => {
    const p = await personaConSesion("ana@academia.test", "participante", { nivelar: false });
    comoPersona(p);
    const { default: Pagina } = await import("../../app/(participante)/nivelacion/page.tsx");
    const html = renderToStaticMarkup(await Pagina());
    expect(html).toContain("¿En qué área trabajas?");
  });

  const endpoints = async (p: Persona | null) => {
    const R1 = "prompts-que-sirven";
    const cookie = p?.cookie;
    const h = { "content-type": "application/json", ...(cookie ? { cookie } : {}) };
    const ctx = { params: Promise.resolve({ slug: R1 }) } as never;
    const pasos = await import("../../app/api/retos/[slug]/pasos/[pasoId]/route.ts");
    const entrega = await import("../../app/api/retos/[slug]/entrega/route.ts");
    const trabe = await import("../../app/api/retos/[slug]/me-trabe/route.ts");
    const ev = await import("../../app/api/retos/[slug]/eventos/route.ts");
    const req = (url: string, method: string, body: unknown) =>
      new Request(`http://localhost/api/retos/${R1}/${url}`, { method, headers: h, body: JSON.stringify(body) });
    return {
      pasos: () =>
        pasos.PUT(req("pasos/abrir-gemini", "PUT", { hecho: true, intento: uuid() }), {
          params: Promise.resolve({ slug: R1, pasoId: "abrir-gemini" }),
        } as never),
      entrega: () => entrega.POST(req("entrega", "POST", { contenido: "Mi prompt", intento: uuid() }), ctx),
      trabe: () => trabe.POST(req("me-trabe", "POST", { pasoId: "abrir-gemini", motivo: "otro", intento: uuid() }), ctx),
      eventos: () => ev.POST(req("eventos", "POST", { tipo: "reto_abierto", intento: uuid() }), ctx),
    };
  };

  for (const nombre of ["pasos", "entrega", "trabe", "eventos"] as const) {
    it(`API ${nombre}: sin toma 1 → 403 «sin_nivelacion» y no guarda nada; con toma 1 pasa`, async () => {
      const p = await personaConSesion("ana@academia.test", "participante", { nivelar: false });
      const r = await (await endpoints(p))[nombre]();
      expect(r.status).toBe(403);
      expect(await r.json()).toMatchObject({ motivo: "sin_nivelacion" });
      expect(await getDb().select().from(events).where(eq(events.userId, p.userId))).toHaveLength(1); // solo `login`
      await enviar(p.cookie, { respuestas: RESPUESTAS });
      expect([200, 201]).toContain((await (await endpoints(p))[nombre]()).status);
    });
  }

  it("D7: el superadmin NO pasa por la nivelación: entra al inicio, al catálogo, al reto y a la API sin toma 1", async () => {
    const admin = await personaConSesion("ger@academia.test", "superadmin", { nivelar: false });
    comoPersona(admin);
    const pag = await paginas();
    expect(renderToStaticMarkup(await pag.inicio()).length).toBeGreaterThan(200);
    expect(renderToStaticMarkup(await pag.catalogo()).length).toBeGreaterThan(200);
    await expect(pag.reto()).resolves.toBeDefined(); // no redirige a /nivelacion
    expect((await (await endpoints(admin)).pasos()).status).toBe(200);
    // y un PARTICIPANTE sin toma 1 sigue fuera (mata «el gate se saltea para todos»)
    const ana = await personaConSesion("ana@academia.test", "participante", { nivelar: false });
    expect((await (await endpoints(ana)).pasos()).status).toBe(403);
    comoPersona(ana);
    expect(destino(await pag.inicio().then(() => null, (e) => e))).toContain("/nivelacion");
  });

  it("D7: el superadmin PUEDE hacer la encuesta si quiere (queda una toma suya)", async () => {
    const admin = await personaConSesion("ger@academia.test", "superadmin", { nivelar: false });
    expect((await enviar(admin.cookie, { respuestas: RESPUESTAS })).status).toBe(201);
    expect(await filas()).toHaveLength(1);
  });

  it("sin sesión: 401 y no se crea nada", async () => {
    expect((await enviar(undefined, { respuestas: RESPUESTAS })).status).toBe(401);
    expect(await filas()).toHaveLength(0);
  });

  it("cada pantalla del participante (menos /nivelacion) llama a requireNivelado", () => {
    const raiz = join(process.cwd(), "app", "(participante)");
    const paginasEncontradas: string[] = [];
    const recorrer = (dir: string) => {
      for (const n of readdirSync(dir)) {
        const ruta = join(dir, n);
        if (statSync(ruta).isDirectory()) recorrer(ruta);
        else if (n === "page.tsx") paginasEncontradas.push(ruta);
      }
    };
    recorrer(raiz);
    expect(paginasEncontradas.length).toBeGreaterThanOrEqual(4);
    for (const ruta of paginasEncontradas) {
      if (ruta.includes(`${join("(participante)", "nivelacion")}`)) continue;
      expect(readFileSync(ruta, "utf8"), ruta).toContain("requireNivelado()");
    }
  });
});

describe("I11 · la toma 1 es inmutable", () => {
  it("enviar dos veces con respuestas DISTINTAS deja UNA fila y conserva la primera", async () => {
    const p = await personaConSesion("ana@academia.test", "participante", { nivelar: false });
    expect((await enviar(p.cookie, { respuestas: RESPUESTAS })).status).toBe(201);
    const segunda = await enviar(p.cookie, { respuestas: ALTAS });
    expect(segunda.status).toBe(200);
    expect(await segunda.json()).toMatchObject({ creada: false, titulo: "Avanzado" });
    const todas = await filas();
    expect(todas).toHaveLength(1);
    expect(todas[0].respuestas).toMatchObject({ E3: "dias-5", E16: "Resumir las actas de las reuniones" });
    expect(todas[0].nivel).toBe(NIVEL_RESPUESTAS);
    expect(todas[0].area).toBe("marketing");
  });

  it("6 envíos PARALELOS reales (doble clic / dos pestañas) dejan 1 fila y 1 evento", async () => {
    const p = await personaConSesion("ana@academia.test", "participante", { nivelar: false });
    const rs = await Promise.all(
      Array.from({ length: 6 }, (_, i) => enviar(p.cookie, { respuestas: i % 2 ? ALTAS : RESPUESTAS })),
    );
    expect(rs.filter((r) => r.status === 201)).toHaveLength(1);
    expect(rs.filter((r) => r.status === 200)).toHaveLength(5);
    expect(await filas()).toHaveLength(1);
    const evs = await getDb().select().from(events).where(and(eq(events.userId, p.userId), eq(events.tipo, "nivelacion_completada")));
    expect(evs).toHaveLength(1);
  });

  it("la lib no sobreescribe: registrarToma1 dos veces devuelve la original", async () => {
    const p = await personaConSesion("ana@academia.test", "participante", { nivelar: false });
    const a = await registrarToma1(p.userId, RESPUESTAS);
    const b = await registrarToma1(p.userId, ALTAS);
    expect(a.creada).toBe(true);
    expect(b.creada).toBe(false);
    expect(b.toma.id).toBe(a.toma.id);
    expect(b.toma.nivel).toBe(NIVEL_RESPUESTAS);
    expect((await tomasDe(p.userId)).map((t) => t.toma)).toEqual([1]);
  });

  it("la BASE rechaza UPDATE y DELETE directos sobre la toma 1 (defensa en la base, no solo en la app)", async () => {
    const p = await personaConSesion("ana@academia.test", "participante", { nivelar: false });
    await registrarToma1(p.userId, RESPUESTAS);
    const db = getDb();
    await expect(db.update(nivelacionTomas).set({ nivel: 1 })).rejects.toThrow();
    await expect(db.update(nivelacionTomas).set({ respuestas: { E1: "legal" } }).where(eq(nivelacionTomas.userId, p.userId))).rejects.toThrow();
    await expect(db.execute(sql`update nivelacion_tomas set uso = 0`)).rejects.toThrow();
    await expect(db.delete(nivelacionTomas).where(eq(nivelacionTomas.userId, p.userId))).rejects.toThrow();
    const [t] = await filas();
    expect(t.nivel).toBe(NIVEL_RESPUESTAS);
    expect(t.respuestas).toMatchObject({ E3: "dias-5" });
  });

  it("la base rechaza una 2.ª fila con la misma (persona, toma) y valores fuera de rango", async () => {
    const p = await personaConSesion("ana@academia.test", "participante", { nivelar: false });
    await registrarToma1(p.userId, RESPUESTAS);
    const base = { userId: p.userId, respuestas: {}, cuestionarioVersion: "3", scoringVersion: "2", nivel: 1, uso: 0, criterio: 0 };
    await expect(getDb().insert(nivelacionTomas).values({ ...base, toma: 1 })).rejects.toThrow();
    await expect(getDb().insert(nivelacionTomas).values({ ...base, toma: 4 })).rejects.toThrow();
    await expect(getDb().insert(nivelacionTomas).values({ ...base, toma: 2, nivel: 7 })).rejects.toThrow();
  });

  it("borrar a la persona (cascada) sí se lleva su toma: el trigger solo frena el DELETE directo", async () => {
    const p = await personaConSesion("ana@academia.test", "participante", { nivelar: false });
    await registrarToma1(p.userId, RESPUESTAS);
    await getDb().delete(users).where(eq(users.id, p.userId));
    expect(await filas()).toHaveLength(0);
  });

  it("las re-tomas son filas nuevas y la toma 1 sigue intacta (el esquema ya lo permite)", async () => {
    const p = await personaConSesion("ana@academia.test", "participante", { nivelar: false });
    await registrarToma1(p.userId, RESPUESTAS);
    await getDb().insert(nivelacionTomas).values({
      userId: p.userId, toma: 2, respuestas: { ...ALTAS }, cuestionarioVersion: "3", scoringVersion: "2", nivel: 1, uso: 0, criterio: 0, area: "legal",
    });
    expect((await tomasDe(p.userId)).map((t) => t.toma)).toEqual([1, 2]);
    expect((await obtenerToma1(p.userId))!.nivel).toBe(NIVEL_RESPUESTAS);
  });
});

describe("I18 · respuestas crudas y versiones; el nivel se recalcula", () => {
  it("guarda respuestas crudas, cuestionario_version, scoring_version, y el evento sin el texto libre", async () => {
    const p = await personaConSesion("ana@academia.test", "participante", { nivelar: false });
    await enviar(p.cookie, { respuestas: RESPUESTAS });
    const [t] = await filas();
    expect(t.respuestas).toEqual(RESPUESTAS);
    expect(t.cuestionarioVersion).toBe(CUESTIONARIO_VERSION);
    expect(t.scoringVersion).toBe(SCORING_VERSION);
    expect({ nivel: t.nivel, uso: t.uso, criterio: t.criterio }).toEqual({ nivel: 3, uso: 9, criterio: 4 });
    const [ev] = await getDb().select().from(events).where(eq(events.tipo, "nivelacion_completada"));
    expect(ev.userId).toBe(p.userId);
    expect(ev.props).toEqual({ toma: 1, nivel: 3, uso: 9, criterio: 4 });
    expect(JSON.stringify(ev)).not.toContain("actas");
    expect(ev.createdAt).toBeInstanceOf(Date);
  });

  it("Δ sin cambios reales = 0 aunque un umbral cambie: se recalcula desde las respuestas crudas, no desde el `nivel` guardado", async () => {
    const p = await personaConSesion("ana@academia.test", "participante", { nivelar: false });
    await registrarToma1(p.userId, RESPUESTAS);
    // «segunda toma» con exactamente las mismas respuestas (fila nueva)
    await getDb().insert(nivelacionTomas).values({
      userId: p.userId, toma: 2, respuestas: RESPUESTAS as never, cuestionarioVersion: "3", scoringVersion: "2",
      ...calcularNivel(RESPUESTAS), area: "marketing",
    });
    const [t1, t2] = await tomasDe(p.userId);
    const umbralesNuevos = { ...UMBRALES_V2, avanzadoMinUso: 10 }; // cambia el nivel que saldría hoy
    expect(nivelRecalculado(t1, umbralesNuevos).nivel - nivelRecalculado(t2, umbralesNuevos).nivel).toBe(0);
    // y el `nivel` guardado de una fila vieja NO sirve para comparar con una nueva calculada con otros umbrales:
    expect(nivelRecalculado(t1, umbralesNuevos).nivel).not.toBe(t1.nivel);
    expect(nivelRecalculado(t1).nivel).toBe(t1.nivel);
  });

  it("el cliente no decide el nivel: campos extra (nivel, userId) se rechazan o se ignoran", async () => {
    const p = await personaConSesion("ana@academia.test", "participante", { nivelar: false });
    const otra = await personaConSesion("beto@academia.test", "participante", { nivelar: false });
    expect((await enviar(p.cookie, { respuestas: { ...RESPUESTAS, nivel: 3 } })).status).toBe(400);
    expect((await enviar(p.cookie, { respuestas: ALTAS, userId: otra.userId, nivel: 3 })).status).toBe(201);
    const [t] = await filas();
    expect(t.userId).toBe(p.userId);
    expect(t.nivel).toBe(1);
    expect(await tieneToma1(otra.userId)).toBe(false);
  });

  it("rechaza lo que no es JSON y las opciones inventadas, sin guardar nada", async () => {
    const p = await personaConSesion("ana@academia.test", "participante", { nivelar: false });
    expect((await enviar(p.cookie, { respuestas: RESPUESTAS }, "text/plain")).status).toBe(400);
    expect((await enviar(p.cookie, { respuestas: { ...RESPUESTAS, E3: "mil" } })).status).toBe(400);
    expect((await enviar(p.cookie, {})).status).toBe(400);
    expect(await filas()).toHaveLength(0);
  });
});

describe("I3 · nadie ve las respuestas de otra persona salvo el superadmin", () => {
  it("no existe lectura por API (solo POST) y la pantalla muestra SIEMPRE el resultado de quien pregunta", async () => {
    const modulo = await import("../../app/api/nivelacion/route.ts");
    expect(Object.keys(modulo).filter((k) => /^(GET|PUT|PATCH|DELETE)$/.test(k))).toEqual([]);

    const ana = await personaConSesion("ana@academia.test", "participante", { nivelar: false });
    const beto = await personaConSesion("beto@academia.test", "participante", { nivelar: false });
    await enviar(ana.cookie, { respuestas: ALTAS }); // nivel 1
    await enviar(beto.cookie, { respuestas: RESPUESTAS }); // nivel 3
    const { default: Pagina } = await import("../../app/(participante)/nivelacion/page.tsx");
    comoPersona(ana);
    const htmlAna = renderToStaticMarkup(await Pagina());
    expect(htmlAna).toContain("Nivel inicial");
    expect(htmlAna).not.toContain("Nivel avanzado");
    expect(htmlAna).not.toContain("actas");
    comoPersona(beto);
    expect(renderToStaticMarkup(await Pagina())).toContain("Nivel avanzado");
  });

  it("la respuesta del POST nunca trae el puntaje ni las respuestas", async () => {
    const p = await personaConSesion("ana@academia.test", "participante", { nivelar: false });
    const cuerpo = JSON.stringify(await (await enviar(p.cookie, { respuestas: RESPUESTAS })).json());
    expect(cuerpo).not.toMatch(/"(uso|criterio|respuestas|P\d+)"|actas/);
  });

  it("la pantalla de la persona no muestra puntajes ni E16 de nadie", async () => {
    const ana = await personaConSesion("ana@academia.test", "participante", { nivelar: false });
    await enviar(ana.cookie, { respuestas: RESPUESTAS });
    comoPersona(ana);
    const { default: Pagina } = await import("../../app/(participante)/nivelacion/page.tsx");
    const html = renderToStaticMarkup(await Pagina());
    expect(html).not.toContain("actas");
    expect(html).not.toMatch(/puntaje|puntos|\d+ de \d+/i);
  });

  it("Admin · Personas: el superadmin ve nivel, área y E16 de cada persona; el superadmin no aparece (D7)", async () => {
    const ana = await personaConSesion("ana@academia.test", "participante", { nivelar: false });
    await personaConSesion("ger@academia.test", "superadmin", { nivelar: false });
    await crearEntrada("zoe@academia.test");
    await enviar(ana.cookie, { respuestas: RESPUESTAS });
    const filasP = await listarPersonas();
    expect(filasP.map((f) => f.email)).toEqual(["ana@academia.test", "zoe@academia.test"]);
    expect(filasP[0]).toMatchObject({ nivel: "Avanzado", area: "Marketing", tarea: "Resumir las actas de las reuniones" });
    expect(filasP[1]).toMatchObject({ nivel: null, tarea: null });

    const admin = await personaConSesion("ger2@academia.test", "superadmin");
    comoPersona(admin);
    const { default: Personas } = await import("../../app/admin/personas/page.tsx");
    const html = renderToStaticMarkup(await Personas());
    expect(html).toContain("Resumir las actas de las reuniones");
    expect(html).toContain("Avanzado · Marketing");
  });

  it("un participante NO llega al panel que muestra E16 (I2: redirige a /sin-permiso)", async () => {
    const ana = await personaConSesion("ana@academia.test");
    comoPersona(ana);
    const { default: Personas } = await import("../../app/admin/personas/page.tsx");
    const error = await Personas().then(() => null, (e) => e);
    expect(esRedireccion(error)).toBe(true);
    expect(destino(error)).toContain("/sin-permiso");
  });
});

describe("I3 · /nivelacion muestra SOLO la toma de quien la pide", () => {
  it("Ana SIN toma y Beto CON toma: la pantalla de Ana es la encuesta, no «Nivel …»", async () => {
    const ana = await personaConSesion("ana@academia.test", "participante", { nivelar: false });
    const beto = await personaConSesion("beto@academia.test", "participante", { nivelar: false });
    await enviar(beto.cookie, { respuestas: RESPUESTAS }); // Beto: nivel avanzado
    expect(await tieneToma1(ana.userId)).toBe(false);
    const { default: Pagina } = await import("../../app/(participante)/nivelacion/page.tsx");
    comoPersona(ana);
    const htmlAna = renderToStaticMarkup(await Pagina());
    expect(htmlAna).toContain("¿En qué área trabajas?");
    expect(htmlAna).not.toMatch(/Nivel (inicial|intermedio|avanzado)/);
    expect(htmlAna).not.toContain("Ya completaste tu evaluación inicial");
    comoPersona(beto);
    expect(renderToStaticMarkup(await Pagina())).toContain("Nivel avanzado");
  });
});

describe("D7 + I22 · un superadmin degradado pierde el bypass en la siguiente request", () => {
  const R2 = "tu-primer-bot";
  const PASO_R2 = "duplicar-plantilla";
  const llamar = async (cookie: string, ruta: "pasos" | "entrega" | "me-trabe" | "eventos") => {
    const h = { "content-type": "application/json", cookie };
    const ctx = { params: Promise.resolve({ slug: R2 }) } as never;
    const url = `http://localhost/api/retos/${R2}/${ruta}`;
    if (ruta === "pasos") {
      const m = await import("../../app/api/retos/[slug]/pasos/[pasoId]/route.ts");
      return m.PUT(new Request(`${url}/${PASO_R2}`, { method: "PUT", headers: h, body: JSON.stringify({ hecho: true, intento: uuid() }) }), {
        params: Promise.resolve({ slug: R2, pasoId: PASO_R2 }),
      } as never);
    }
    const body = {
      entrega: { contenido: "x", intento: uuid() },
      "me-trabe": { pasoId: PASO_R2, motivo: "otro", intento: uuid() },
      eventos: { tipo: "reto_abierto", intento: uuid() },
    }[ruta];
    const m = {
      entrega: () => import("../../app/api/retos/[slug]/entrega/route.ts"),
      "me-trabe": () => import("../../app/api/retos/[slug]/me-trabe/route.ts"),
      eventos: () => import("../../app/api/retos/[slug]/eventos/route.ts"),
    }[ruta];
    return (await m()).POST(new Request(url, { method: "POST", headers: h, body: JSON.stringify(body) }), ctx);
  };

  for (const ruta of ["pasos", "entrega", "me-trabe", "eventos"] as const) {
    it(`API ${ruta}: con rol superadmin pasa; degradado en la allowlist, la MISMA sesión recibe 403 «bloqueado»`, async () => {
      const ger = await personaConSesion("ger@academia.test", "superadmin");
      expect([401, 403, 404]).not.toContain((await llamar(ger.cookie, ruta)).status);
      await getDb().execute(sql`update allowlist set rol = 'participante' where email = 'ger@academia.test'`);
      const r = await llamar(ger.cookie, ruta);
      expect(r.status).toBe(403);
      expect(await r.json()).toMatchObject({ motivo: "bloqueado" });
    });
  }

  it("la página del reto bloqueado y /admin también cambian en la siguiente request", async () => {
    const ger = await personaConSesion("ger@academia.test", "superadmin");
    comoPersona(ger);
    const { default: Pagina } = await import("../../app/(participante)/reto/[slug]/page.tsx");
    await getDb().execute(sql`update allowlist set rol = 'participante' where email = 'ger@academia.test'`);
    const html = renderToStaticMarkup(await Pagina({ params: Promise.resolve({ slug: R2 }) } as never));
    expect(html).toContain("Este reto todavía está bloqueado");
    const { default: Personas } = await import("../../app/admin/personas/page.tsx");
    const error = await Personas().then(() => null, (e) => e);
    expect(esRedireccion(error)).toBe(true);
    expect(destino(error)).toContain("/sin-permiso");
  });
});

describe("I11 · el trigger solo deja borrar la toma si la persona YA no existe (cascada real)", () => {
  it("un DELETE disparado desde OTRO trigger, con la persona viva, se rechaza y la toma 1 sigue ahí", async () => {
    const p = await personaConSesion("ana@academia.test", "participante", { nivelar: false });
    await registrarToma1(p.userId, RESPUESTAS);
    const db = getDb();
    await db.execute(sql`create table if not exists s5_disparador (id int)`);
    await db.execute(sql`
      create or replace function s5_borra_toma() returns trigger language plpgsql as $$
      begin delete from nivelacion_tomas where user_id = (select id from users limit 1); return new; end $$`);
    await db.execute(sql`drop trigger if exists s5_t on s5_disparador`);
    await db.execute(sql`create trigger s5_t after insert on s5_disparador for each row execute function s5_borra_toma()`);
    try {
      await expect(db.execute(sql`insert into s5_disparador values (1)`)).rejects.toThrow();
      expect(await filas()).toHaveLength(1);
      // y por lo tanto NO se puede insertar una «toma 1 nueva» después
      await expect(
        db.insert(nivelacionTomas).values({ userId: p.userId, toma: 1, respuestas: ALTAS, cuestionarioVersion: "3", scoringVersion: "2", nivel: 1, uso: 0, criterio: 0 }),
      ).rejects.toThrow();
      expect((await obtenerToma1(p.userId))!.nivel).toBe(NIVEL_RESPUESTAS);
    } finally {
      await db.execute(sql`drop table if exists s5_disparador`);
      await db.execute(sql`drop function if exists s5_borra_toma()`);
    }
  });

  it("borrar a la persona sí se lleva la toma (cascada real); el DELETE directo y el UPDATE siguen rechazados", async () => {
    const p = await personaConSesion("ana@academia.test", "participante", { nivelar: false });
    await registrarToma1(p.userId, RESPUESTAS);
    await expect(getDb().delete(nivelacionTomas)).rejects.toThrow();
    await expect(getDb().update(nivelacionTomas).set({ uso: 1 })).rejects.toThrow();
    await getDb().delete(users).where(eq(users.id, p.userId));
    expect(await filas()).toHaveLength(0);
  });
});

describe("D8 · el área sale de E1 de la toma más reciente; D12: «Otra» no destaca ninguna ruta", () => {
  it("areaDe lee la toma más reciente; «Otra» → null", async () => {
    const p = await personaConSesion("ana@academia.test", "participante", { nivelar: false });
    await registrarToma1(p.userId, { ...RESPUESTAS, E1: "pm" });
    expect(await areaDe(p.userId)).toBe("pm");
    await getDb().insert(nivelacionTomas).values({
      userId: p.userId, toma: 2, respuestas: {}, cuestionarioVersion: "3", scoringVersion: "2", nivel: 1, uso: 0, criterio: 0, area: "legal",
    });
    expect(await areaDe(p.userId)).toBe("legal");
    const q = await personaConSesion("beto@academia.test", "participante", { nivelar: false });
    await registrarToma1(q.userId, { ...RESPUESTAS, E1: "otra" });
    expect(await areaDe(q.userId)).toBeNull();
    expect((await obtenerToma1(q.userId))!.area).toBeNull();
    expect((await obtenerToma1(p.userId))!.area).toBe("pm");
  });

  it("D12: el área solo DESTACA (rutas y ejemplos); «Otra» no destaca nada y nadie pierde retos", () => {
    const ruta = { areas: ["legal", "pm"] as ("legal" | "pm")[] };
    expect(esRecomendada(ruta, "legal")).toBe(true);
    expect(esRecomendada(ruta, "marketing")).toBe(false);
    expect(esRecomendada(ruta, null)).toBe(false);
    const ejemplos = [
      { area: "marketing" as const, ejemplo: "m" },
      { area: "legal" as const, ejemplo: "l" },
    ];
    // Los del área primero; nada se quita.
    expect(ordenarAplicaciones(ejemplos, "legal").map((a) => a.ejemplo)).toEqual(["l", "m"]);
    expect(ordenarAplicaciones(ejemplos, null).map((a) => a.ejemplo)).toEqual(["m", "l"]);
  });
});

describe("«Otra» con texto, empresa y resultado por la API", () => {
  it("guarda E1_otra y EMPRESA en las respuestas crudas; el puntaje y el área siguen como «Otra»", async () => {
    const p = await personaConSesion("otra@academia.test", "participante", { nivelar: false });
    const r = await enviar(p.cookie, { respuestas: { ...RESPUESTAS, E1: "otra", E1_otra: "  Finanzas ", EMPRESA: "otra", EMPRESA_otra: "Estudio Sur" } });
    expect(r.status).toBe(201);
    const cuerpo = await r.json();
    expect(cuerpo.resultado.rutas).toEqual([]); // D12: «Otra» no destaca ninguna ruta
    expect(cuerpo.resultado.nivel).toBe(NIVEL_RESPUESTAS);
    const [t] = await filas();
    expect(t.respuestas).toMatchObject({ E1: "otra", E1_otra: "Finanzas", EMPRESA: "otra", EMPRESA_otra: "Estudio Sur" });
    expect(t.area).toBeNull();
    expect(t.cuestionarioVersion).toBe("3");
    expect(t.scoringVersion).toBe("2");
    expect(t.nivel).toBe(NIVEL_RESPUESTAS);
  });

  it("«Otra» sin texto, o texto de 1 o 81 caracteres: 400 y no se guarda nada", async () => {
    const p = await personaConSesion("otra2@academia.test", "participante", { nivelar: false });
    for (const E1_otra of [undefined, "", "F", "a".repeat(81)]) {
      const r = await enviar(p.cookie, { respuestas: { ...RESPUESTAS, E1: "otra", E1_otra } });
      expect(r.status).toBe(400);
    }
    expect(await filas()).toHaveLength(0);
  });

  it("devuelve el resultado con titular, fortalezas y mejoras, sin puntaje ni perfil", async () => {
    const p = await personaConSesion("res@academia.test", "participante", { nivelar: false });
    const r = await enviar(p.cookie, { respuestas: { ...RESPUESTAS, E1: "legal" } });
    const { resultado } = await r.json();
    expect(resultado.titular).toMatch(/^Lo bueno de /);
    expect(resultado.fortalezas.length).toBeGreaterThanOrEqual(2);
    expect(resultado.mejoras.length).toBeGreaterThanOrEqual(2);
    expect(resultado.rutas).toEqual(["Ruta de prueba"]); // la ruta de prueba recomienda legal
    expect(JSON.stringify(resultado)).not.toMatch(/perfil|puntaje|"uso"|"criterio"/i);
  });
});
