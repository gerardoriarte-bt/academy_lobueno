import { cp, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { count, inArray } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db/index.ts";
import { events, revisionItemsReto, verificacionesRetos } from "../../db/schema.ts";
import { listarRetosAdmin } from "../../lib/admin/retos.ts";
import { getRetos } from "../../lib/content/retos.ts";
import { retosDelCatalogo, puedeAbrir } from "../../lib/unlock/index.ts";
import { claveDeItem, guardarRevisionItem, quitarVerificacion, retosVigentes, verificarReto } from "../../lib/verificacion/index.ts";
import { aplicarVerificaciones } from "../../lib/verificacion/aplicar.ts";
import { textoParaClaude } from "../../lib/verificacion/copiar.ts";
import { cookiesActuales } from "../helpers/next-headers.ts";
import { cerrarDb, limpiarBase, personaConSesion, uuid } from "../helpers/db.ts";

const estado = vi.hoisted(() => ({ token: null as string | null, fallarEvento: false }));
vi.mock("next/headers", () => {
  const lista = () => (estado.token ? [{ name: "next-auth.session-token", value: estado.token }] : []);
  return {
    cookies: async () => ({ get: (n: string) => lista().find((c) => c.name === n), getAll: () => lista() }),
    headers: async () => new Headers({ host: "localhost:3100" }),
  };
});
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ refresh() {}, push() {}, replace() {} }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/server", async (original) => ({ ...(await original<typeof import("next/server")>()), connection: async () => {} }));
// Deja pasar `registrarEvento`, salvo cuando un test pide que falle (prueba de la transacción, I29).
vi.mock("../../lib/events/index.ts", async (original) => {
  const m = await original<typeof import("../../lib/events/index.ts")>();
  return {
    ...m,
    registrarEvento: (...args: Parameters<typeof m.registrarEvento>) => {
      if (estado.fallarEvento) throw new Error("fallo simulado del evento");
      return m.registrarEvento(...args);
    },
  };
});

// Contenido de prueba: `verifica-en-plataforma` está `pendiente`, no bloquea y tiene 2 VERIFICAR;
// `prompts-que-sirven` ya tiene fecha en el MDX.
const PENDIENTE = "verifica-en-plataforma";
const CON_FECHA = "prompts-que-sirven";
const PASO = "duplicar-plantilla-verif";

beforeEach(async () => {
  await limpiarBase();
  estado.token = null;
  estado.fallarEvento = false;
  cookiesActuales.cookies = {};
});
afterAll(cerrarDb);

type Persona = Awaited<ReturnType<typeof personaConSesion>>;
const como = (p: Persona | null) => {
  estado.token = p?.token ?? null;
  cookiesActuales.cookies = p ? { "next-auth.session-token": p.token } : {};
};
const esRedireccion = (e: unknown) => String((e as { digest?: string }).digest ?? "").startsWith("NEXT_REDIRECT");

async function escenario() {
  const admin = await personaConSesion("ger@academia.test", "superadmin");
  const ana = await personaConSesion("ana@academia.test");
  return { admin, ana };
}

const contar = async (tabla: typeof verificacionesRetos | typeof revisionItemsReto) => (await getDb().select({ n: count() }).from(tabla))[0].n;
const eventosDeVerificacion = () =>
  getDb().select().from(events).where(inArray(events.tipo, ["reto_verificado", "reto_verificacion_retirada"]));

// ── Los cinco endpoints de /api/retos/[slug]/* ─────────────────────────────────────────────────────
type Ruta = "pasos" | "entrega" | "me-trabe" | "eventos" | "camino";
const RUTAS: Ruta[] = ["pasos", "entrega", "me-trabe", "eventos", "camino"];

async function llamar(ruta: Ruta, slug: string, cookie: string): Promise<Response> {
  const headers = { "content-type": "application/json", cookie };
  const url = `http://localhost/api/retos/${slug}/${ruta}`;
  const ctx = (extra: object = {}) => ({ params: Promise.resolve({ slug, ...extra }) }) as never;
  switch (ruta) {
    case "pasos": {
      const m = await import("../../app/api/retos/[slug]/pasos/[pasoId]/route.ts");
      return m.PUT(new Request(`${url}/${PASO}`, { method: "PUT", headers, body: JSON.stringify({ hecho: true, intento: uuid() }) }), ctx({ pasoId: PASO }));
    }
    case "entrega": {
      const m = await import("../../app/api/retos/[slug]/entrega/route.ts");
      return m.POST(new Request(url, { method: "POST", headers, body: JSON.stringify({ contenido: "Una entrega de prueba", intento: uuid() }) }), ctx());
    }
    case "me-trabe": {
      const m = await import("../../app/api/retos/[slug]/me-trabe/route.ts");
      return m.POST(new Request(url, { method: "POST", headers, body: JSON.stringify({ pasoId: PASO, motivo: "otro", intento: uuid() }) }), ctx());
    }
    case "eventos": {
      const m = await import("../../app/api/retos/[slug]/eventos/route.ts");
      return m.POST(new Request(url, { method: "POST", headers, body: JSON.stringify({ tipo: "reto_abierto", intento: uuid() }) }), ctx());
    }
    case "camino": {
      const m = await import("../../app/api/retos/[slug]/camino/route.ts");
      return m.PUT(new Request(url, { method: "PUT", headers, body: JSON.stringify({ camino: "google", intento: uuid() }) }), ctx());
    }
  }
}

const paginaReto = async (slug: string) => {
  const { default: Pagina } = await import("../../app/(participante)/reto/[slug]/page.tsx");
  const arbol = await Pagina({ params: Promise.resolve({ slug }) } as never);
  // El aviso de «no está listo» se renderiza; el detalle abierto tiene MDX asíncrono y se inspecciona el árbol.
  try {
    return renderToStaticMarkup(arbol);
  } catch {
    return JSON.stringify(arbol);
  }
};

/** Estado del reto en la tarjeta del catálogo (el árbol de la página lleva los `items` del cliente). */
async function estadoEnCatalogo(slug: string): Promise<string | undefined> {
  const { default: Pagina } = await import("../../app/(participante)/catalogo/page.tsx");
  const buscar = (nodo: unknown): { reto: { slug: string }; estado: string }[] | undefined => {
    if (!nodo || typeof nodo !== "object") return undefined;
    const props = (nodo as { props?: Record<string, unknown> }).props;
    if (props && Array.isArray(props.items)) return props.items as { reto: { slug: string }; estado: string }[];
    for (const h of [props?.children].flat()) {
      const r = buscar(h);
      if (r) return r;
    }
    return undefined;
  };
  const items = buscar(await Pagina());
  return items?.find((i) => i.reto.slug === slug)?.estado;
}

describe("I28 · un reto pendiente se abre solo con «verificar» como última acción, en cada pedido", () => {
  it("cerrado → verificar → abierto sin reiniciar nada → quitar → cerrado, en página, catálogo y CADA endpoint", async () => {
    const { admin, ana } = await escenario();
    como(ana);

    const cerrado = async () => {
      expect(await estadoEnCatalogo(PENDIENTE)).toBe("proximamente");
      expect(await paginaReto(PENDIENTE)).toContain("Este reto todavía no está listo");
      for (const ruta of RUTAS) {
        const r = await llamar(ruta, PENDIENTE, ana.cookie);
        expect(r.status, `endpoint ${ruta} con el reto cerrado`).toBe(403);
        expect(await r.json()).toMatchObject({ motivo: "proximamente" });
      }
    };
    await cerrado();

    expect(await verificarReto({ adminId: admin.userId, slug: PENDIENTE })).toEqual({ ok: true });

    // Abierto YA, sin reiniciar nada ni invalidar caché.
    expect(await estadoEnCatalogo(PENDIENTE)).toBe("disponible");
    const abierta = await paginaReto(PENDIENTE);
    expect(abierta).not.toContain("Este reto todavía no está listo");
    expect(abierta).toContain("Duplica la plantilla del formulario");
    for (const ruta of RUTAS) {
      const r = await llamar(ruta, PENDIENTE, ana.cookie);
      expect(r.status, `endpoint ${ruta} con el reto verificado`).not.toBe(403);
      expect(r.status).toBeLessThan(500);
    }

    expect(await quitarVerificacion({ adminId: admin.userId, slug: PENDIENTE })).toEqual({ ok: true });
    await cerrado();
  });

  it("los endpoints de /api/retos/* que existen son exactamente los que este test recorre", async () => {
    const base = path.join(process.cwd(), "app/api/retos/[slug]");
    const rutas = (await readdir(base, { withFileTypes: true })).filter((d) => d.isDirectory()).map((d) => d.name);
    expect(rutas.sort()).toEqual([...RUTAS].sort());
  });

  it("sin registro, o con «quitar» como última acción, el reto sigue cerrado (el gate lee la base, no el MDX)", async () => {
    const { admin, ana } = await escenario();
    expect((await puedeAbrir(ana.userId, PENDIENTE)).ok).toBe(false);
    await verificarReto({ adminId: admin.userId, slug: PENDIENTE });
    expect((await puedeAbrir(ana.userId, PENDIENTE)).ok).toBe(true);
    await quitarVerificacion({ adminId: admin.userId, slug: PENDIENTE });
    expect((await puedeAbrir(ana.userId, PENDIENTE)).ok).toBe(false);
    // La lista del MDX solo, sin la base, deja el reto cerrado: falla «cerrado», nunca abre.
    expect(retosDelCatalogo().find((r) => r.slug === PENDIENTE)?.estado).toBe("borrador");
  });

  it("aplicarVerificaciones (pura): abre solo al `pendiente` con verificación vigente y no toca a los que tienen fecha", () => {
    const retos = getRetos();
    const vigentes = new Map([
      [PENDIENTE, { version: 1, fecha: new Date("2026-12-14T10:00:00Z"), adminId: null, nota: null }],
      [CON_FECHA, { version: 1, fecha: new Date("2026-12-14T10:00:00Z"), adminId: null, nota: null }],
    ]);
    const r = aplicarVerificaciones(retos, vigentes);
    const por = (s: string) => r.find((x) => x.slug === s)!;
    expect(por(PENDIENTE).estado).toBe("publicado");
    expect(por(PENDIENTE).verificacionPlataforma).toEqual({ fecha: "2026-12-14T10:00:00.000Z", version: 1 });
    expect(por("automatiza-un-mail").estado).toBe("borrador");
    expect(por(CON_FECHA).verificacionPlataforma).toBeUndefined();
    expect(por(CON_FECHA).estado).toBe("publicado");
  });
});

describe("I29 · solo el superadmin; una fila NUEVA por acción y su evento en la misma transacción", () => {
  it("un participante que llama cada server action es rechazado y no se escribe nada", async () => {
    const { ana } = await escenario();
    como(ana);
    const acciones = await import("../../app/admin/retos/actions.ts");
    const fila = (await listarRetosAdmin()).find((f) => f.slug === PENDIENTE)!;
    const form = (campos: Record<string, string>) => {
      const f = new FormData();
      for (const [k, v] of Object.entries(campos)) f.set(k, v);
      return f;
    };
    const intentos = [
      () => acciones.guardarRevision(null, form({ slug: PENDIENTE, clave: fila.itemsVerificar[0].clave, estado: "funciona" })),
      () => acciones.marcarVerificado(null, form({ slug: PENDIENTE })),
      () => acciones.quitarVerificado(null, form({ slug: PENDIENTE })),
    ];
    for (const intento of intentos) {
      const error = await intento().then(() => null, (e: unknown) => e);
      expect(esRedireccion(error)).toBe(true);
    }
    expect(await contar(verificacionesRetos)).toBe(0);
    expect(await contar(revisionItemsReto)).toBe(0);
    expect(await eventosDeVerificacion()).toHaveLength(0);
    como(null);
    for (const intento of intentos) {
      expect(esRedireccion(await intento().then(() => null, (e: unknown) => e))).toBe(true);
    }
    expect(await contar(verificacionesRetos)).toBe(0);
  });

  it("el superadmin: verificar → quitar → verificar deja TRES filas distintas (nunca update) y 3 eventos con su reto, versión y admin", async () => {
    const { admin } = await escenario();
    como(admin);
    const acciones = await import("../../app/admin/retos/actions.ts");
    const form = (campos: Record<string, string>) => {
      const f = new FormData();
      for (const [k, v] of Object.entries(campos)) f.set(k, v);
      return f;
    };
    expect(await acciones.marcarVerificado(null, form({ slug: PENDIENTE, nota: "  Todo bien  " }))).toMatchObject({ ok: true });
    const primera = await getDb().select().from(verificacionesRetos);
    expect(primera).toHaveLength(1);
    expect(primera[0]).toMatchObject({ retoSlug: PENDIENTE, retoVersion: 1, accion: "verificar", adminId: admin.userId, nota: "Todo bien" });

    expect(await acciones.quitarVerificado(null, form({ slug: PENDIENTE }))).toMatchObject({ ok: true });
    expect(await acciones.marcarVerificado(null, form({ slug: PENDIENTE }))).toMatchObject({ ok: true });

    const filas = await getDb().select().from(verificacionesRetos).orderBy(verificacionesRetos.creadoEn);
    expect(filas.map((f) => f.accion)).toEqual(["verificar", "retirar", "verificar"]);
    expect(new Set(filas.map((f) => f.id)).size).toBe(3);
    expect(filas[0]).toEqual(primera[0]); // la primera no se tocó

    const evs = await eventosDeVerificacion();
    expect(evs.map((e) => e.tipo).sort()).toEqual(["reto_verificacion_retirada", "reto_verificado", "reto_verificado"]);
    for (const e of evs) expect(e).toMatchObject({ userId: admin.userId, retoId: PENDIENTE, retoVersion: 1 });
    expect(new Set(evs.map((e) => e.idempotencyKey)).size).toBe(3);
  });

  it("verificar dos veces seguidas NO suma una segunda fila, tampoco con pedidos paralelos", async () => {
    const { admin } = await escenario();
    expect(await verificarReto({ adminId: admin.userId, slug: PENDIENTE })).toEqual({ ok: true });
    expect(await verificarReto({ adminId: admin.userId, slug: PENDIENTE })).toEqual({ ok: false, motivo: "ya_verificado" });
    expect(await contar(verificacionesRetos)).toBe(1);

    await getDb().delete(verificacionesRetos);
    await getDb().delete(events);
    const resultados = await Promise.all(Array.from({ length: 6 }, () => verificarReto({ adminId: admin.userId, slug: PENDIENTE })));
    expect(resultados.filter((r) => r.ok)).toHaveLength(1);
    expect(await contar(verificacionesRetos)).toBe(1);
    expect(await eventosDeVerificacion()).toHaveLength(1);
  });

  it("si el evento falla, la fila tampoco queda (misma transacción), al verificar y al quitar", async () => {
    const { admin } = await escenario();
    estado.fallarEvento = true;
    await expect(verificarReto({ adminId: admin.userId, slug: PENDIENTE })).rejects.toThrow(/simulado/);
    expect(await contar(verificacionesRetos)).toBe(0);

    estado.fallarEvento = false;
    await verificarReto({ adminId: admin.userId, slug: PENDIENTE });
    estado.fallarEvento = true;
    await expect(quitarVerificacion({ adminId: admin.userId, slug: PENDIENTE })).rejects.toThrow(/simulado/);
    expect((await getDb().select().from(verificacionesRetos)).map((f) => f.accion)).toEqual(["verificar"]);
    expect(await eventosDeVerificacion()).toHaveLength(1);
  });

  it("guardar la revisión de un punto es un upsert por (reto, punto) y solo lo hace el superadmin", async () => {
    const { admin, ana } = await escenario();
    const item = (await listarRetosAdmin()).find((f) => f.slug === PENDIENTE)!.itemsVerificar[0];
    como(ana);
    const acciones = await import("../../app/admin/retos/actions.ts");
    const f = new FormData();
    f.set("slug", PENDIENTE);
    f.set("clave", item.clave);
    f.set("estado", "problema");
    expect(esRedireccion(await acciones.guardarRevision(null, f).then(() => null, (e: unknown) => e))).toBe(true);
    expect(await contar(revisionItemsReto)).toBe(0);

    como(admin);
    expect(await acciones.guardarRevision(null, f)).toMatchObject({ ok: true });
    f.set("estado", "funciona");
    f.set("nota", "Ya quedó");
    expect(await acciones.guardarRevision(null, f)).toMatchObject({ ok: true });
    const filas = await getDb().select().from(revisionItemsReto);
    expect(filas).toHaveLength(1);
    expect(filas[0]).toMatchObject({ estado: "funciona", nota: "Ya quedó", adminId: admin.userId });
    // Un punto que no existe en el reto no se guarda.
    f.set("clave", "inventada");
    expect(await acciones.guardarRevision(null, f)).toMatchObject({ ok: false });
    expect(await contar(revisionItemsReto)).toBe(1);
  });
});

describe("I30 · «Quitar verificación» no despublica lo del repo ni suma filas sin verificación previa", () => {
  it("un reto con fecha en el MDX: quitar no hace nada, ni siquiera con una fila «verificar» suelta", async () => {
    const { admin, ana } = await escenario();
    await getDb().insert(verificacionesRetos).values({ retoSlug: CON_FECHA, retoVersion: 1, accion: "verificar", adminId: admin.userId });
    const antes = await contar(verificacionesRetos);
    expect(await quitarVerificacion({ adminId: admin.userId, slug: CON_FECHA })).toEqual({ ok: false, motivo: "ya_publicado_en_repo" });
    expect(await verificarReto({ adminId: admin.userId, slug: CON_FECHA })).toEqual({ ok: false, motivo: "ya_publicado_en_repo" });
    expect(await contar(verificacionesRetos)).toBe(antes);
    expect(await eventosDeVerificacion()).toHaveLength(0);
    expect((await retosVigentes()).find((r) => r.slug === CON_FECHA)?.estado).toBe("publicado");
    expect((await puedeAbrir(ana.userId, CON_FECHA)).ok).toBe(true);
    // Aunque la última acción fuera «retirar», un reto con fecha del repo sigue publicado.
    await getDb().insert(verificacionesRetos).values({ retoSlug: CON_FECHA, retoVersion: 1, accion: "retirar", adminId: admin.userId });
    expect((await retosVigentes()).find((r) => r.slug === CON_FECHA)?.estado).toBe("publicado");
  });

  it("un reto pendiente sin verificación previa: quitar no suma filas ni eventos (tampoco repetido)", async () => {
    const { admin } = await escenario();
    expect(await quitarVerificacion({ adminId: admin.userId, slug: PENDIENTE })).toEqual({ ok: false, motivo: "no_verificado_en_plataforma" });
    await verificarReto({ adminId: admin.userId, slug: PENDIENTE });
    expect(await quitarVerificacion({ adminId: admin.userId, slug: PENDIENTE })).toEqual({ ok: true });
    expect(await quitarVerificacion({ adminId: admin.userId, slug: PENDIENTE })).toEqual({ ok: false, motivo: "no_verificado_en_plataforma" });
    expect((await getDb().select().from(verificacionesRetos).orderBy(verificacionesRetos.creadoEn)).map((f) => f.accion)).toEqual(["verificar", "retirar"]);
    expect(await eventosDeVerificacion()).toHaveLength(2);
  });

  it("la server action responde con un mensaje claro y no escribe", async () => {
    const { admin } = await escenario();
    como(admin);
    const acciones = await import("../../app/admin/retos/actions.ts");
    const f = new FormData();
    f.set("slug", CON_FECHA);
    expect(await acciones.quitarVerificado(null, f)).toMatchObject({ ok: false, mensaje: expect.stringContaining("repo") });
    f.set("slug", PENDIENTE);
    expect(await acciones.quitarVerificado(null, f)).toMatchObject({ ok: false, mensaje: expect.stringContaining("nada que quitar") });
    expect(await contar(verificacionesRetos)).toBe(0);
  });
});

describe("I31 · cambio de versión y de texto", () => {
  it("verificado con la versión anterior: el reto SIGUE publicado y Admin · Retos avisa «Cambió desde tu verificación»", async () => {
    const { admin, ana } = await escenario();
    // La verificación se hizo cuando el reto estaba en la versión 0; el MDX hoy dice 1.
    await getDb().insert(verificacionesRetos).values({ retoSlug: PENDIENTE, retoVersion: 0, accion: "verificar", adminId: admin.userId });
    expect((await puedeAbrir(ana.userId, PENDIENTE)).ok).toBe(true);
    const fila = (await listarRetosAdmin()).find((f) => f.slug === PENDIENTE)!;
    expect(fila).toMatchObject({ cambioDesdeVerificacion: true, verificacionPlataforma: { version: 0 } });

    como(admin);
    const { default: Pagina } = await import("../../app/admin/retos/page.tsx");
    const html = renderToStaticMarkup(await Pagina());
    expect(html).toContain("Cambió desde tu verificación: revísalo de nuevo");
    expect(html).toContain("Verificado en la plataforma el");

    // Al volver a verificar (versión 1) el aviso desaparece.
    await quitarVerificacion({ adminId: admin.userId, slug: PENDIENTE });
    await verificarReto({ adminId: admin.userId, slug: PENDIENTE });
    expect((await listarRetosAdmin()).find((f) => f.slug === PENDIENTE)!.cambioDesdeVerificacion).toBe(false);
    expect(renderToStaticMarkup(await Pagina())).not.toContain("Cambió desde tu verificación");
  });

  it("si cambia el texto de un VERIFICAR, ese punto vuelve a «sin revisar»; los demás conservan su revisión", async () => {
    const { admin } = await escenario();
    const items = (await listarRetosAdmin()).find((f) => f.slug === PENDIENTE)!.itemsVerificar;
    expect(items).toHaveLength(2);
    for (const it of items) await guardarRevisionItem({ adminId: admin.userId, slug: PENDIENTE, clave: it.clave, estado: "problema", nota: "nota vieja" });
    expect((await listarRetosAdmin()).find((f) => f.slug === PENDIENTE)!.itemsVerificar.map((i) => i.revision?.estado)).toEqual(["problema", "problema"]);

    // Copia del contenido con el texto del primer VERIFICAR cambiado.
    const raiz = await mkdtemp(path.join(tmpdir(), "contenido-s8-"));
    const anterior = process.env.CONTENT_DIR;
    try {
      await cp(process.env.CONTENT_DIR!, raiz, { recursive: true });
      const archivo = path.join(raiz, "retos", "tronco-comun-05-verifica-en-plataforma.mdx");
      const texto = await readFile(archivo, "utf8");
      await writeFile(archivo, texto.replace("que el workflow «R3 · Plantilla mail» exista en la cuenta real", "que el workflow tenga otro nombre"));
      process.env.CONTENT_DIR = raiz;
      const despues = (await listarRetosAdmin()).find((f) => f.slug === PENDIENTE)!.itemsVerificar;
      expect(despues).toHaveLength(2);
      expect(despues[0].revision).toBeNull();
      expect(despues[1].revision).toMatchObject({ estado: "problema", nota: "nota vieja" });
      expect(despues[0].clave).not.toBe(items[0].clave);
    } finally {
      process.env.CONTENT_DIR = anterior;
      await rm(raiz, { recursive: true, force: true });
    }
  });

  it("la clave de un punto depende del texto", () => {
    expect(claveDeItem({ donde: "A", texto: "uno" })).not.toBe(claveDeItem({ donde: "A", texto: "dos" }));
    expect(claveDeItem({ donde: "A", texto: "uno" })).toBe(claveDeItem({ donde: "A", texto: "uno" }));
  });
});

describe("«Copiar para Claude»", () => {
  it("junta archivo, versión, cada punto con su estado y nota, la nota general y la fecha si se verificó aquí", () => {
    const t = textoParaClaude({
      archivo: "tronco-comun-05-x.mdx",
      version: 2,
      items: [
        { donde: "Paso 1", texto: "que abra", revision: { estado: "funciona", nota: null } },
        { donde: "Paso 2", texto: "que llegue", revision: { estado: "problema", nota: "tarda 3 minutos" } },
        { donde: "General", texto: "otra cosa", revision: null },
      ],
      notaGeneral: "Ajustar el tiempo",
      verificadoEnPlataforma: "2026-12-14",
    });
    expect(t).toContain("tronco-comun-05-x.mdx (versión 2)");
    expect(t).toContain("[Funciona] Paso 1: que abra");
    expect(t).toContain("[HAY UN PROBLEMA] Paso 2: que llegue");
    expect(t).toContain("Nota: tarda 3 minutos");
    expect(t).toContain("[Sin revisar] General: otra cosa");
    expect(t).toContain("Nota general: Ajustar el tiempo");
    expect(t).toContain("verificado: 2026-12-14");
  });
});
