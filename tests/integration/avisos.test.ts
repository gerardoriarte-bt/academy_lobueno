import { count, eq } from "drizzle-orm";
import { isValidElement, type ReactElement } from "react";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db/index.ts";
import { avisos, avisosLecturas, events, nivelacionTomas } from "../../db/schema.ts";
import { archivarAviso, avisosDe, crearAviso, listarAvisosAdmin, marcarAvisosLeidos, sincronizarAvisosAutomaticos } from "../../lib/avisos/index.ts";
import { avisosFaltantes } from "../../lib/avisos/automaticos.ts";
import { requireNivelado } from "../../lib/auth/dal.ts";
import { retosVigentesMeta, quitarVerificacion, verificarReto } from "../../lib/verificacion/index.ts";
import { cookiesActuales } from "../helpers/next-headers.ts";
import { cerrarDb, limpiarBase, personaConSesion, RESPUESTAS_BASE } from "../helpers/db.ts";

const estado = vi.hoisted(() => ({ token: null as string | null, fallarEvento: false }));
vi.mock("next/headers", () => {
  const lista = () => (estado.token ? [{ name: "next-auth.session-token", value: estado.token }] : []);
  return {
    cookies: async () => ({ get: (n: string) => lista().find((c) => c.name === n), getAll: () => lista() }),
    headers: async () => new Headers({ host: "localhost:3100" }),
  };
});
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/server", async (original) => ({ ...(await original<typeof import("next/server")>()), connection: async () => {} }));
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

// Contenido de prueba: `verifica-en-plataforma` es `pendiente`; `prompts-que-sirven` ya tiene fecha en el MDX.
const PENDIENTE = "verifica-en-plataforma";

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
const form = (campos: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos)) f.set(k, v);
  return f;
};
const del = (p: Persona, rol: "participante" | "superadmin" = "participante") => ({ id: p.userId, rol });
const contar = async (tabla: typeof avisos | typeof avisosLecturas) => (await getDb().select({ n: count() }).from(tabla))[0].n;
const titulos = async (p: Persona, rol: "participante" | "superadmin" = "participante") => (await avisosDe(del(p, rol))).lista.map((a) => a.titulo).sort();

async function admin() {
  return personaConSesion("ger@academia.test", "superadmin", { nivelar: false });
}
const conArea = (area: string) => ({ respuestas: { ...RESPUESTAS_BASE, E1: area } });
async function crear(adm: Persona, titulo: string, destino: string, reto?: string) {
  const r = await crearAviso({ adminId: adm.userId, titulo, texto: `Texto de ${titulo}`, retoSlug: reto, destino });
  expect(r.ok).toBe(true);
}

describe("I32 · quién ve qué aviso y cuánto cuenta la campana", () => {
  it("un aviso de legal le llega a legal y NO a marketing; el contador cuenta exactamente lo visible", async () => {
    const adm = await admin();
    const lucia = await personaConSesion("lucia@academia.test", "participante", conArea("legal"));
    const marta = await personaConSesion("marta@academia.test", "participante", conArea("marketing"));
    await crear(adm, "Para todos", "todos");
    await crear(adm, "Solo legal", "legal");
    await crear(adm, "Solo marketing", "marketing");

    expect(await titulos(lucia)).toEqual(["Para todos", "Solo legal"]);
    expect(await titulos(marta)).toEqual(["Para todos", "Solo marketing"]);
    expect((await avisosDe(del(lucia))).sinLeer).toBe(2);
    expect((await avisosDe(del(marta))).sinLeer).toBe(2);
  });

  it("quien eligió «Otra» (sin área) solo ve los avisos para todos", async () => {
    const adm = await admin();
    const otra = await personaConSesion("otra@academia.test", "participante", conArea("otra"));
    await crear(adm, "Para todos", "todos");
    await crear(adm, "Solo legal", "legal");
    expect(await titulos(otra)).toEqual(["Para todos"]);
    expect((await avisosDe(del(otra))).sinLeer).toBe(1);
  });

  it("el área es la de la nivelación MÁS reciente, no la de la toma 1", async () => {
    const adm = await admin();
    const p = await personaConSesion("cambio@academia.test", "participante", conArea("marketing"));
    await getDb()
      .insert(nivelacionTomas)
      .values({ userId: p.userId, toma: 2, respuestas: { ...RESPUESTAS_BASE, E1: "legal" }, cuestionarioVersion: "3", scoringVersion: "2", nivel: 1, uso: 0, criterio: 0, area: "legal" });
    await crear(adm, "Solo legal", "legal");
    await crear(adm, "Solo marketing", "marketing");
    expect(await titulos(p)).toEqual(["Solo legal"]);
  });

  it("leer un aviso lo marca solo para quien lo leyó (una fila por persona) y baja SU contador, no el de otra persona", async () => {
    const adm = await admin();
    const ana = await personaConSesion("ana@academia.test");
    const beto = await personaConSesion("beto@academia.test");
    await crear(adm, "Uno", "todos");
    await crear(adm, "Dos", "todos");

    expect(await marcarAvisosLeidos(del(ana))).toBe(2);
    expect((await avisosDe(del(ana))).sinLeer).toBe(0);
    expect((await avisosDe(del(ana))).lista.every((a) => a.leido)).toBe(true);
    expect((await avisosDe(del(beto))).sinLeer).toBe(2);
    expect(await contar(avisosLecturas)).toBe(2);
    // Releer no duplica ni vuelve a medir.
    expect(await marcarAvisosLeidos(del(ana))).toBe(0);
    expect(await contar(avisosLecturas)).toBe(2);
    expect(await getDb().select().from(events).where(eq(events.tipo, "aviso_leido"))).toHaveLength(2);
  });

  it("el evento aviso_leido no lleva datos personales ni el texto del aviso", async () => {
    const adm = await admin();
    const ana = await personaConSesion("ana@academia.test");
    await crear(adm, "Secreto de prueba", "todos");
    await marcarAvisosLeidos(del(ana));
    const [e] = await getDb().select().from(events).where(eq(events.tipo, "aviso_leido"));
    expect(Object.keys(e.props as object).sort()).toEqual(["aviso_id", "tipo"]);
    expect(JSON.stringify(e.props)).not.toMatch(/ana@|Secreto/);
  });

  it("un aviso AUTOMÁTICO creado antes de la toma 1 no aparece; uno manual anterior sí; uno automático posterior sí", async () => {
    const adm = await admin();
    const hace = new Date(Date.now() - 3_600_000);
    await getDb().insert(avisos).values([
      { tipo: "reto_nuevo", titulo: "Reto nuevo viejo", texto: "x", retoSlug: "prompts-que-sirven", claveAuto: "reto_nuevo:viejo", creadoEn: hace },
      { tipo: "manual", titulo: "Manual viejo", texto: "x", creadoPor: adm.userId, creadoEn: hace },
    ]);
    const tarde = await personaConSesion("tarde@academia.test");
    expect(await titulos(tarde)).toEqual(["Manual viejo"]);
    await getDb().insert(avisos).values({ tipo: "reto_nuevo", titulo: "Reto nuevo reciente", texto: "x", claveAuto: "reto_nuevo:reciente" });
    expect(await titulos(tarde)).toEqual(["Manual viejo", "Reto nuevo reciente"]);
    expect((await avisosDe(del(tarde))).sinLeer).toBe(2);
  });

  it("un aviso archivado deja de verse y de contarse para todos", async () => {
    const adm = await admin();
    const ana = await personaConSesion("ana@academia.test");
    await crear(adm, "Se va", "todos");
    await crear(adm, "Se queda", "todos");
    const [va] = await getDb().select().from(avisos).where(eq(avisos.titulo, "Se va"));
    expect(await archivarAviso({ adminId: adm.userId, avisoId: va.id })).toBe(true);
    expect(await titulos(ana)).toEqual(["Se queda"]);
    expect((await avisosDe(del(ana))).sinLeer).toBe(1);
    expect(await archivarAviso({ adminId: adm.userId, avisoId: va.id })).toBe(false);
    expect(await getDb().select().from(events).where(eq(events.tipo, "aviso_archivado"))).toHaveLength(1);
  });

  it("el superadmin (sin toma, D7) ve todos los avisos no archivados, de cualquier área", async () => {
    const adm = await admin();
    await crear(adm, "Para todos", "todos");
    await crear(adm, "Solo legal", "legal");
    expect(await titulos(adm, "superadmin")).toEqual(["Para todos", "Solo legal"]);
    expect((await avisosDe(del(adm, "superadmin"))).sinLeer).toBe(2);
    expect(await marcarAvisosLeidos(del(adm, "superadmin"))).toBe(2);
    expect((await avisosDe(del(adm, "superadmin"))).sinLeer).toBe(0);
  });
});

describe("I35 · sin la toma 1 no hay avisos ni menú de nivelación", () => {
  it("quien no tiene la toma 1 no ve avisos y leer no marca nada", async () => {
    const adm = await admin();
    const nuevo = await personaConSesion("nuevo@academia.test", "participante", { nivelar: false });
    await crear(adm, "Para todos", "todos");
    expect(await avisosDe(del(nuevo))).toEqual({ lista: [], sinLeer: 0 });
    expect(await marcarAvisosLeidos(del(nuevo))).toBe(0);
    expect(await contar(avisosLecturas)).toBe(0);
  });

  it("el menú del participante no trae «Nivelación» ni /nivelacion", async () => {
    const { default: Layout } = await import("../../app/(participante)/layout.tsx");
    const arbol = Layout({ children: null }) as ReactElement<{ items: { href: string; etiqueta: string }[] }>;
    expect(isValidElement(arbol)).toBe(true);
    expect(arbol.props.items.map((i) => i.etiqueta)).toEqual(["Inicio", "Catálogo"]);
    expect(arbol.props.items.some((i) => i.href === "/nivelacion" || /nivelaci/i.test(i.etiqueta))).toBe(false);
  });

  it("el gate sigue: sin la toma 1 requireNivelado redirige a /nivelacion; con ella (o siendo superadmin) pasa", async () => {
    const nuevo = await personaConSesion("nuevo@academia.test", "participante", { nivelar: false });
    como(nuevo);
    const e = await requireNivelado().then(() => null, (x: unknown) => x);
    expect(esRedireccion(e)).toBe(true);
    expect(String((e as { digest: string }).digest)).toContain("/nivelacion");

    como(await personaConSesion("ana@academia.test"));
    await expect(requireNivelado()).resolves.toMatchObject({ rol: "participante" });
    como(await admin());
    await expect(requireNivelado()).resolves.toMatchObject({ rol: "superadmin" });
  });
});

describe("I33 · solo el superadmin crea o archiva avisos, y crear pasa por lib/events", () => {
  it("un participante, o nadie, que llama cada server action es rechazado y no se escribe nada", async () => {
    const adm = await admin();
    const ana = await personaConSesion("ana@academia.test");
    await crear(adm, "Existente", "todos");
    const [existente] = await getDb().select().from(avisos);
    const acciones = await import("../../app/admin/avisos/actions.ts");
    const antes = await contar(avisos);
    const eventosAntes = (await getDb().select().from(events)).length;

    for (const quien of [ana, null]) {
      como(quien);
      for (const intento of [
        () => acciones.crearAvisoAccion(null, form({ titulo: "Intruso", texto: "x", destino: "todos" })),
        () => acciones.archivarAvisoAccion(form({ avisoId: existente.id })),
      ]) {
        expect(esRedireccion(await intento().then(() => null, (e: unknown) => e))).toBe(true);
      }
    }
    expect(await contar(avisos)).toBe(antes);
    expect((await getDb().select().from(avisos).where(eq(avisos.id, existente.id)))[0].archivadoEn).toBeNull();
    expect((await getDb().select().from(events)).length).toBe(eventosAntes);
  });

  it("el superadmin crea por la acción: una fila y UN evento aviso_creado; archivar suma aviso_archivado", async () => {
    const adm = await admin();
    como(adm);
    const acciones = await import("../../app/admin/avisos/actions.ts");
    expect(await acciones.crearAvisoAccion(null, form({ titulo: " Hola ", texto: "Texto", destino: "legal", reto: "prompts-que-sirven" }))).toMatchObject({ ok: true });
    const [a] = await getDb().select().from(avisos);
    expect(a).toMatchObject({ tipo: "manual", titulo: "Hola", area: "legal", retoSlug: "prompts-que-sirven", creadoPor: adm.userId, claveAuto: null });
    const creados = await getDb().select().from(events).where(eq(events.tipo, "aviso_creado"));
    expect(creados).toHaveLength(1);
    expect(creados[0].props).toMatchObject({ aviso_id: a.id, destino: "legal", con_reto: true });

    await acciones.archivarAvisoAccion(form({ avisoId: a.id }));
    expect((await listarAvisosAdmin())[0].archivado).toBe(true);
    expect(await getDb().select().from(events).where(eq(events.tipo, "aviso_archivado"))).toHaveLength(1);
  });

  it("lo inválido se rechaza con un mensaje y no escribe nada (título vacío, destino raro, reto que no existe, texto enorme)", async () => {
    const adm = await admin();
    como(adm);
    const acciones = await import("../../app/admin/avisos/actions.ts");
    const casos: Record<string, string>[] = [
      { titulo: "  ", texto: "x", destino: "todos" },
      { titulo: "T", texto: "", destino: "todos" },
      { titulo: "T", texto: "x", destino: "ventas" },
      { titulo: "T", texto: "x", destino: "todos", reto: "no-existe" },
      { titulo: "T", texto: "x".repeat(1001), destino: "todos" },
      { titulo: "T".repeat(121), texto: "x", destino: "todos" },
    ];
    for (const c of casos) expect(await acciones.crearAvisoAccion(null, form(c))).toMatchObject({ ok: false });
    expect(await contar(avisos)).toBe(0);
    expect((await getDb().select().from(events)).filter((e) => e.tipo === "aviso_creado")).toHaveLength(0);
  });

  it("si el evento falla, el aviso tampoco queda (misma transacción)", async () => {
    const adm = await admin();
    estado.fallarEvento = true;
    await expect(crearAviso({ adminId: adm.userId, titulo: "T", texto: "x", destino: "todos" })).rejects.toThrow(/simulado/);
    expect(await contar(avisos)).toBe(0);
  });
});

describe("I34 · un solo aviso automático por reto publicado y por versión, también en paralelo", () => {
  const nuevos = async () => (await getDb().select().from(avisos)).filter((a) => a.tipo === "reto_nuevo");

  it("la primera vez registra la línea base ya archivada: los retos publicados de hoy no avisan a nadie", async () => {
    const ana = await personaConSesion("ana@academia.test");
    const publicados = (await retosVigentesMeta()).filter((r) => r.estado === "publicado");
    expect(publicados.length).toBeGreaterThan(0);
    expect(await sincronizarAvisosAutomaticos()).toBe(0);
    const filas = await getDb().select().from(avisos);
    expect(filas).toHaveLength(publicados.length);
    expect(filas.every((f) => f.tipo === "reto_nuevo" && f.archivadoEn !== null)).toBe(true);
    expect(await avisosDe(del(ana))).toEqual({ lista: [], sinLeer: 0 });
  });

  it("la línea base en paralelo (primera carga de muchas personas a la vez) tampoco duplica ni avisa", async () => {
    const publicados = (await retosVigentesMeta()).filter((r) => r.estado === "publicado").length;
    await Promise.all(Array.from({ length: 12 }, () => sincronizarAvisosAutomaticos()));
    const filas = await getDb().select().from(avisos);
    expect(filas).toHaveLength(publicados);
    expect(filas.every((f) => f.archivadoEn !== null)).toBe(true);
  });

  it("verificar un reto pendiente crea UN «Reto nuevo» visible, aunque la detección corra muchas veces y en paralelo", async () => {
    const adm = await admin();
    const ana = await personaConSesion("ana@academia.test");
    await sincronizarAvisosAutomaticos();
    expect((await verificarReto({ adminId: adm.userId, slug: PENDIENTE })).ok).toBe(true);
    await Promise.all(Array.from({ length: 12 }, () => sincronizarAvisosAutomaticos()));
    for (let i = 0; i < 3; i++) await sincronizarAvisosAutomaticos();
    const filas = (await nuevos()).filter((f) => f.retoSlug === PENDIENTE);
    expect(filas).toHaveLength(1);
    expect(filas[0]).toMatchObject({ titulo: "Reto nuevo: Verifica en plataforma", archivadoEn: null, area: null });
    expect(await titulos(ana)).toEqual(["Reto nuevo: Verifica en plataforma"]);
    expect((await avisosDe(del(ana))).lista[0].enlace).toBe(`/reto/${PENDIENTE}`);
  });

  it("quitar la verificación no genera aviso, y volver a verificar en la misma versión no duplica", async () => {
    const adm = await admin();
    await sincronizarAvisosAutomaticos();
    await verificarReto({ adminId: adm.userId, slug: PENDIENTE });
    await sincronizarAvisosAutomaticos();
    const antes = await contar(avisos);
    await quitarVerificacion({ adminId: adm.userId, slug: PENDIENTE });
    await sincronizarAvisosAutomaticos();
    expect(await contar(avisos)).toBe(antes);
    await verificarReto({ adminId: adm.userId, slug: PENDIENTE });
    await Promise.all(Array.from({ length: 6 }, () => sincronizarAvisosAutomaticos()));
    expect(await contar(avisos)).toBe(antes);
  });

  it("marcar como verificado desde la acción del admin deja el aviso aunque sea la primera sincronización del entorno", async () => {
    const adm = await admin();
    const ana = await personaConSesion("ana@academia.test");
    como(adm);
    const acciones = await import("../../app/admin/retos/actions.ts");
    expect(await acciones.marcarVerificado(null, form({ slug: PENDIENTE }))).toMatchObject({ ok: true });
    expect(await titulos(ana)).toEqual(["Reto nuevo: Verifica en plataforma"]);
  });

  it("una publicación por fecha en el MDX (pendiente → fecha) también crea UN «Reto nuevo»", async () => {
    await sincronizarAvisosAutomaticos();
    const retos = await retosVigentesMeta();
    const conFecha = retos.map((r) => (r.slug === "automatiza-un-mail" ? { ...r, verificado: "2026-12-14", estado: "publicado" as const } : r));
    await Promise.all(Array.from({ length: 8 }, () => sincronizarAvisosAutomaticos(getDb(), conFecha)));
    expect((await nuevos()).filter((f) => f.retoSlug === "automatiza-un-mail")).toHaveLength(1);
  });

  it("cada subida de versión de un reto publicado crea UN «Reto actualizado» por versión; sin subir, ninguno", async () => {
    const ana = await personaConSesion("ana@academia.test");
    await sincronizarAvisosAutomaticos();
    const base = await retosVigentesMeta();
    const enVersion = (v: number) => base.map((r) => (r.slug === "prompts-que-sirven" ? { ...r, version: v } : r));
    const actualizados = async () => (await getDb().select().from(avisos)).filter((a) => a.tipo === "reto_actualizado");

    await sincronizarAvisosAutomaticos(getDb(), base);
    expect(await actualizados()).toHaveLength(0);

    await Promise.all(Array.from({ length: 10 }, () => sincronizarAvisosAutomaticos(getDb(), enVersion(2))));
    expect(await actualizados()).toHaveLength(1);
    expect(await titulos(ana)).toEqual([`Reto actualizado: ${base.find((r) => r.slug === "prompts-que-sirven")!.titulo}`]);

    await Promise.all(Array.from({ length: 10 }, () => sincronizarAvisosAutomaticos(getDb(), enVersion(2))));
    expect(await actualizados()).toHaveLength(1);
    await sincronizarAvisosAutomaticos(getDb(), enVersion(3));
    expect(await actualizados()).toHaveLength(2);
  });

  it("un reto que no está publicado nunca genera aviso (función pura)", () => {
    const meta = (extra: object) => ({ slug: "a", titulo: "A", resumen: "r", version: 3, estado: "borrador", ...extra }) as never;
    expect(avisosFaltantes([meta({})], new Set())).toEqual([]);
    expect(avisosFaltantes([meta({ estado: "publicado", version: 1 })], new Set())).toHaveLength(1);
    expect(avisosFaltantes([meta({ estado: "publicado", version: 1 })], new Set(["reto_nuevo:a"]))).toHaveLength(0);
  });
});
