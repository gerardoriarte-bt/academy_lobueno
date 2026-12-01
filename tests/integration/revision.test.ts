import { and, asc, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db/index.ts";
import { entregas, events } from "../../db/schema.ts";
import { entregaVigente, enviarEntrega } from "../../lib/entregas/index.ts";
import { listarColaRevision, revisarEntrega } from "../../lib/entregas/revision.ts";
import { urlFirmada } from "../../lib/storage/index.ts";
import { puedeAbrir, retosDelCatalogo } from "../../lib/unlock/index.ts";
import { cerrarDb, limpiarBase, personaConSesion, retoDePrueba, uuid } from "../helpers/db.ts";
import { aBlob, pngConMetadatos } from "../helpers/imagenes.ts";
import { claves, objetoExiste, vaciarBucket } from "../helpers/storage.ts";

// Cookie "de la request actual" para dal.ts (next/headers) en las server actions.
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

const R1 = "prompts-que-sirven";
const R2 = "tu-primer-bot";
const RETOS = retosDelCatalogo();
const reto = (slug: string) => RETOS.find((r) => r.slug === slug)!;

beforeEach(async () => {
  await limpiarBase();
  await vaciarBucket();
  estado.token = null;
});
afterAll(cerrarDb);

type Persona = Awaited<ReturnType<typeof personaConSesion>>;

const entregarR1 = (p: Persona, contenido = "versión 1", intento = uuid()) =>
  enviarEntrega({ userId: p.userId, reto: reto(R1), contenido, intento });
const filasDe = (p: Persona) =>
  getDb().select().from(entregas).where(and(eq(entregas.userId, p.userId), eq(entregas.retoSlug, R1))).orderBy(asc(entregas.creadaEn), asc(entregas.id));
const eventosDe = (tipo: string) => getDb().select().from(events).where(eq(events.tipo, tipo as never));

async function escenario() {
  const ana = await personaConSesion("ana@academia.test");
  const ger = await personaConSesion("ger@academia.test", "superadmin");
  expect(await entregarR1(ana)).toEqual({ ok: true, creada: true });
  const [e] = await filasDe(ana);
  return { ana, ger, e };
}

describe("I20 · revisión de Ger: enviada → aprobada | ajuste_pedido", () => {
  it("aprobar: pasa a `aprobada`, queda quién y cuándo, y emite UN evento `entrega_revisada`", async () => {
    const { ana, ger, e } = await escenario();
    expect(await revisarEntrega({ adminId: ger.userId, entregaId: e.id, resultado: "aprobada" })).toEqual({ ok: true });
    const [f] = await filasDe(ana);
    expect(f).toMatchObject({ estado: "aprobada", comentario: null, revisadaPor: ger.userId });
    expect(f.revisadaEn).toBeInstanceOf(Date);
    const evs = await eventosDe("entrega_revisada");
    expect(evs).toHaveLength(1);
    expect(evs[0]).toMatchObject({ userId: ana.userId, retoId: R1, props: { resultado: "aprobada", admin_id: ger.userId, entrega_id: e.id } });
  });

  it("aprobar CON comentario lo guarda (y el participante lo ve)", async () => {
    const { ana, ger, e } = await escenario();
    expect(await revisarEntrega({ adminId: ger.userId, entregaId: e.id, resultado: "aprobada", comentario: "  Muy buen prompt  " })).toEqual({ ok: true });
    expect((await filasDe(ana))[0]).toMatchObject({ estado: "aprobada", comentario: "Muy buen prompt" });
    expect(await entregaVigente(ana.userId, R1)).toMatchObject({ estado: "aprobada", comentario: "Muy buen prompt" });
  });

  it("la base rechaza una fila que viola `entregas_revision_coherente` (revisada sin fecha, o enviada con fecha)", async () => {
    const { ger, e } = await escenario();
    await expect(getDb().update(entregas).set({ estado: "aprobada" }).where(eq(entregas.id, e.id))).rejects.toThrow();
    await expect(getDb().update(entregas).set({ revisadaEn: new Date(), revisadaPor: ger.userId }).where(eq(entregas.id, e.id))).rejects.toThrow();
    expect((await getDb().select().from(entregas).where(eq(entregas.id, e.id)))[0].estado).toBe("enviada");
  });

  it("pedir ajuste: guarda el comentario de Ger, la persona lo ve en su reto y el evento dice `ajuste_pedido`", async () => {
    const { ana, ger, e } = await escenario();
    expect(await revisarEntrega({ adminId: ger.userId, entregaId: e.id, resultado: "ajuste_pedido", comentario: "  Pídele un formato de salida  " })).toEqual({ ok: true });
    const vista = await entregaVigente(ana.userId, R1);
    expect(vista).toMatchObject({ id: e.id, estado: "ajuste_pedido", comentario: "Pídele un formato de salida" });
    const [ev] = await eventosDe("entrega_revisada");
    expect(ev.props).toMatchObject({ resultado: "ajuste_pedido" });
  });

  it("pedir ajuste SIN comentario se rechaza, y la base también lo rechaza si alguien se salta la regla", async () => {
    const { ana, ger, e } = await escenario();
    for (const comentario of [undefined, "", "   \n "]) {
      expect(await revisarEntrega({ adminId: ger.userId, entregaId: e.id, resultado: "ajuste_pedido", comentario })).toEqual({ ok: false, motivo: "comentario_requerido" });
    }
    const [f] = await filasDe(ana);
    expect(f.estado).toBe("enviada");
    await expect(
      getDb().update(entregas).set({ estado: "ajuste_pedido", comentario: "  ", revisadaEn: new Date() }).where(eq(entregas.id, e.id)),
    ).rejects.toThrow();
    expect(await eventosDe("entrega_revisada")).toHaveLength(0);
  });

  it("una entrega ya revisada NO se vuelve a revisar: ni su estado ni su comentario se pisan (pestaña vieja, doble clic)", async () => {
    const { ana, ger, e } = await escenario();
    await revisarEntrega({ adminId: ger.userId, entregaId: e.id, resultado: "ajuste_pedido", comentario: "El comentario original" });
    expect(await revisarEntrega({ adminId: ger.userId, entregaId: e.id, resultado: "aprobada" })).toEqual({ ok: false, motivo: "ya_revisada" });
    expect(await revisarEntrega({ adminId: ger.userId, entregaId: e.id, resultado: "ajuste_pedido", comentario: "Otro comentario" })).toEqual({ ok: false, motivo: "ya_revisada" });
    const [f] = await filasDe(ana);
    expect(f).toMatchObject({ estado: "ajuste_pedido", comentario: "El comentario original" });
    expect(await eventosDe("entrega_revisada")).toHaveLength(1);
  });

  it("dos decisiones a la vez sobre la misma entrega: gana UNA y deja UN evento", async () => {
    const { ana, ger, e } = await escenario();
    const r = await Promise.all([
      revisarEntrega({ adminId: ger.userId, entregaId: e.id, resultado: "aprobada" }),
      revisarEntrega({ adminId: ger.userId, entregaId: e.id, resultado: "ajuste_pedido", comentario: "x" }),
      revisarEntrega({ adminId: ger.userId, entregaId: e.id, resultado: "aprobada" }),
    ]);
    expect(r.filter((x) => x.ok)).toHaveLength(1);
    expect(r.filter((x) => !x.ok).every((x) => !x.ok && x.motivo === "ya_revisada")).toBe(true);
    expect(await eventosDe("entrega_revisada")).toHaveLength(1);
    const [f] = await filasDe(ana);
    expect(["aprobada", "ajuste_pedido"]).toContain(f.estado);
  });

  it("entrega inexistente, id mal formado y resultado inventado", async () => {
    const { ger } = await escenario();
    expect(await revisarEntrega({ adminId: ger.userId, entregaId: uuid(), resultado: "aprobada" })).toEqual({ ok: false, motivo: "entrega_no_existe" });
    expect(await revisarEntrega({ adminId: ger.userId, entregaId: "no-es-uuid", resultado: "aprobada" })).toEqual({ ok: false, motivo: "entrega_no_existe" });
    expect(await revisarEntrega({ adminId: ger.userId, entregaId: uuid(), resultado: "rechazada" as never })).toEqual({ ok: false, motivo: "resultado_invalido" });
    expect(await revisarEntrega({ adminId: ger.userId, entregaId: uuid(), resultado: "aprobada", comentario: "x".repeat(2001) })).toEqual({ ok: false, motivo: "comentario_muy_largo" });
  });
});

describe("I20 · el reenvío crea una entrega NUEVA vinculada a la anterior, sin alterar la original", () => {
  it("tras un ajuste: 2 filas, la nueva apunta a la original y la original conserva estado, comentario y revisión", async () => {
    const { ana, ger, e } = await escenario();
    await revisarEntrega({ adminId: ger.userId, entregaId: e.id, resultado: "ajuste_pedido", comentario: "Falta el formato" });
    const [original] = await filasDe(ana);

    expect(await entregarR1(ana, "versión 2")).toEqual({ ok: true, creada: true });
    const filas = await filasDe(ana);
    expect(filas).toHaveLength(2);
    const nueva = filas.find((f) => f.contenido === "versión 2")!;
    expect(nueva).toMatchObject({ estado: "enviada", entregaAnteriorId: e.id, comentario: null, revisadaEn: null });
    // La original, intacta:
    const despues = filas.find((f) => f.id === e.id)!;
    expect(despues).toEqual(original);
    expect(despues).toMatchObject({ estado: "ajuste_pedido", comentario: "Falta el formato", contenido: "versión 1" });
    // Dos eventos de envío (uno por entrega) y uno de revisión:
    expect(await eventosDe("entrega_enviada")).toHaveLength(2);
    expect(await eventosDe("entrega_revisada")).toHaveLength(1);
  });

  it("la persona ve la entrega nueva (enviada, sin comentario) y Ger puede aprobarla sin tocar la primera", async () => {
    const { ana, ger, e } = await escenario();
    await revisarEntrega({ adminId: ger.userId, entregaId: e.id, resultado: "ajuste_pedido", comentario: "Falta el formato" });
    await entregarR1(ana, "versión 2");
    const vista = await entregaVigente(ana.userId, R1);
    expect(vista).toMatchObject({ estado: "enviada", comentario: null, contenido: "versión 2" });
    expect(await revisarEntrega({ adminId: ger.userId, entregaId: vista!.id, resultado: "aprobada" })).toEqual({ ok: true });
    const filas = await filasDe(ana);
    expect(filas.map((f) => f.estado)).toEqual(["ajuste_pedido", "aprobada"]);
    expect(filas[0].comentario).toBe("Falta el formato");
  });

  it("varios ciclos: ajuste → reenvío → ajuste → reenvío deja una cadena de 3 entregas enlazadas", async () => {
    const { ana, ger, e } = await escenario();
    await revisarEntrega({ adminId: ger.userId, entregaId: e.id, resultado: "ajuste_pedido", comentario: "uno" });
    await entregarR1(ana, "versión 2");
    const [, segunda] = await filasDe(ana);
    await revisarEntrega({ adminId: ger.userId, entregaId: segunda.id, resultado: "ajuste_pedido", comentario: "dos" });
    await entregarR1(ana, "versión 3");
    const filas = await filasDe(ana);
    expect(filas).toHaveLength(3);
    expect(filas.map((f) => f.entregaAnteriorId)).toEqual([null, filas[0].id, filas[1].id]);
    expect(filas.map((f) => f.comentario)).toEqual(["uno", "dos", null]);
  });

  it("pedir ajuste NO vuelve a bloquear lo ya abierto (I7): el reto 2 sigue abierto antes y después del ajuste", async () => {
    const { ana, ger, e } = await escenario();
    expect((await puedeAbrir(ana.userId, R2, RETOS)).ok).toBe(true);
    await revisarEntrega({ adminId: ger.userId, entregaId: e.id, resultado: "ajuste_pedido", comentario: "Falta el formato" });
    expect((await puedeAbrir(ana.userId, R2, RETOS)).ok).toBe(true);
    await entregarR1(ana, "versión 2");
    expect((await puedeAbrir(ana.userId, R2, RETOS)).ok).toBe(true);
  });
});

describe("I5 · enviar es idempotente también con la entrega ya revisada", () => {
  it("entrega APROBADA + envío desde otra pestaña (otro intento): 0 filas nuevas, 0 eventos nuevos", async () => {
    const { ana, ger, e } = await escenario();
    await revisarEntrega({ adminId: ger.userId, entregaId: e.id, resultado: "aprobada" });
    const eventosAntes = (await eventosDe("entrega_enviada")).length;

    expect(await entregarR1(ana, "desde la pestaña vieja", uuid())).toEqual({ ok: true, creada: false });
    const filas = await filasDe(ana);
    expect(filas).toHaveLength(1);
    expect(filas[0]).toMatchObject({ id: e.id, estado: "aprobada", contenido: "versión 1" });
    expect(await eventosDe("entrega_enviada")).toHaveLength(eventosAntes);
  });

  it("entrega APROBADA + 3 envíos paralelos con intentos distintos: 0 filas nuevas", async () => {
    const { ana, ger, e } = await escenario();
    await revisarEntrega({ adminId: ger.userId, entregaId: e.id, resultado: "aprobada" });
    const r = await Promise.all([1, 2, 3].map((n) => entregarR1(ana, `pestaña ${n}`)));
    expect(r.every((x) => x.ok && !x.creada)).toBe(true);
    expect(await filasDe(ana)).toHaveLength(1);
    expect(await eventosDe("entrega_enviada")).toHaveLength(1);
  });

  it("un reintento TARDÍO del mismo intento tras un ajuste no crea otra entrega", async () => {
    const ana = await personaConSesion("ana@academia.test");
    const ger = await personaConSesion("ger@academia.test", "superadmin");
    const intento = uuid();
    expect(await entregarR1(ana, "versión 1", intento)).toEqual({ ok: true, creada: true });
    const [e] = await filasDe(ana);
    await revisarEntrega({ adminId: ger.userId, entregaId: e.id, resultado: "ajuste_pedido", comentario: "Falta el formato" });
    expect(await entregarR1(ana, "versión 1", intento)).toEqual({ ok: true, creada: false });
    expect(await filasDe(ana)).toHaveLength(1);
    expect(await eventosDe("entrega_enviada")).toHaveLength(1);
  });

  it("entrega ENVIADA (sin revisar) + envío de otra pestaña: 0 filas nuevas", async () => {
    const { ana } = await escenario();
    expect(await entregarR1(ana, "otra pestaña")).toEqual({ ok: true, creada: false });
    expect(await filasDe(ana)).toHaveLength(1);
  });

  it("tras un ajuste, 3 reenvíos paralelos con intentos distintos dejan UNA entrega nueva y UN evento", async () => {
    const { ana, ger, e } = await escenario();
    await revisarEntrega({ adminId: ger.userId, entregaId: e.id, resultado: "ajuste_pedido", comentario: "Falta el formato" });
    const r = await Promise.all([1, 2, 3].map((n) => entregarR1(ana, `reenvío ${n}`)));
    expect(r.filter((x) => x.ok && x.creada)).toHaveLength(1);
    expect(await filasDe(ana)).toHaveLength(2);
    expect(await eventosDe("entrega_enviada")).toHaveLength(2);
  });

  it("captura sobre una entrega APROBADA desde otra pestaña: 0 filas nuevas y NO queda ningún objeto huérfano en el bucket", async () => {
    const ana = await personaConSesion("ana@academia.test");
    const ger = await personaConSesion("ger@academia.test", "superadmin");
    await entregarR1(ana);
    const m = await import("../../app/api/retos/[slug]/entrega/route.ts");
    const enviarCaptura = async (intento: string) => {
      const datos = new FormData();
      datos.set("archivo", aBlob(pngConMetadatos(), "image/png"), "captura.png");
      datos.set("intento", intento);
      return m.POST(new Request(`http://localhost/api/retos/${R2}/entrega`, { method: "POST", headers: { cookie: ana.cookie }, body: datos }), {
        params: Promise.resolve({ slug: R2 }),
      } as never);
    };
    const primera = uuid();
    expect((await enviarCaptura(primera)).status).toBe(201);
    const [captura] = await getDb().select().from(entregas).where(eq(entregas.retoSlug, R2));
    await revisarEntrega({ adminId: ger.userId, entregaId: captura.id, resultado: "aprobada" });

    const otraPestana = uuid();
    expect((await enviarCaptura(otraPestana)).status).toBe(200);
    expect(await getDb().select().from(entregas).where(eq(entregas.retoSlug, R2))).toHaveLength(1);
    expect(await claves()).toEqual([captura.contenido]);
    // Y reintentar el MISMO intento de la captura original no borra su objeto.
    expect((await enviarCaptura(primera)).status).toBe(200);
    expect(await objetoExiste(captura.contenido)).toBe(true);
  });
});

describe("I20 · el objeto de una entrega existente NUNCA se sobrescribe", () => {
  it("aprobada + MISMO intento con OTRA imagen: el objeto servido es idéntico byte a byte", async () => {
    const ana = await personaConSesion("ana@academia.test");
    const ger = await personaConSesion("ger@academia.test", "superadmin");
    await entregarR1(ana);
    const intento = uuid();
    const original = pngConMetadatos();
    expect(await enviarEntrega({ userId: ana.userId, reto: reto(R2), archivo: original, intento })).toEqual({ ok: true, creada: true });
    const [f] = await getDb().select().from(entregas).where(eq(entregas.retoSlug, R2));
    const leer = async () => new Uint8Array(await (await fetch(await urlFirmada(f.contenido))).arrayBuffer());
    const antes = await leer();
    await revisarEntrega({ adminId: ger.userId, entregaId: f.id, resultado: "aprobada" });

    const otra = pngConMetadatos({ relleno: 4096 }); // otra imagen distinta
    expect(await enviarEntrega({ userId: ana.userId, reto: reto(R2), archivo: otra, intento })).toEqual({ ok: true, creada: false });
    expect(Buffer.from(await leer()).equals(Buffer.from(antes))).toBe(true);
    expect(await claves()).toEqual([f.contenido]);
    expect(await getDb().select().from(entregas).where(eq(entregas.retoSlug, R2))).toHaveLength(1);
  });
});

describe("Cola de revisión: lo que ve Ger", () => {
  it("lista los pendientes (el más antiguo primero), sin las entregas del superadmin, y las revisadas aparte", async () => {
    const ana = await personaConSesion("ana@academia.test");
    const bea = await personaConSesion("bea@academia.test");
    const ger = await personaConSesion("ger@academia.test", "superadmin");
    await entregarR1(ana, "de Ana");
    await new Promise((r) => setTimeout(r, 15));
    await entregarR1(bea, "de Bea");
    await entregarR1(ger, "del propio Ger (D7: no entra en la cola)");

    const { pendientes, revisadas } = await listarColaRevision();
    expect(pendientes.map((f) => f.contenido)).toEqual(["de Ana", "de Bea"]);
    expect(pendientes[0]).toMatchObject({ persona: "ana", retoTitulo: expect.stringContaining("Prompts que sirven"), estado: "enviada", reenvio: null });
    expect(revisadas).toEqual([]);

    await revisarEntrega({ adminId: ger.userId, entregaId: pendientes[0].id, resultado: "aprobada" });
    const despues = await listarColaRevision();
    expect(despues.pendientes.map((f) => f.contenido)).toEqual(["de Bea"]);
    expect(despues.revisadas.map((f) => [f.contenido, f.estado])).toEqual([["de Ana", "aprobada"]]);
  });

  it("un reenvío trae lo que Ger había pedido, para revisarlo con contexto", async () => {
    const { ana, ger, e } = await escenario();
    await revisarEntrega({ adminId: ger.userId, entregaId: e.id, resultado: "ajuste_pedido", comentario: "Falta el formato" });
    await entregarR1(ana, "versión 2");
    const { pendientes, revisadas } = await listarColaRevision();
    expect(pendientes).toHaveLength(1);
    expect(pendientes[0]).toMatchObject({ contenido: "versión 2", reenvio: { comentarioAnterior: "Falta el formato" } });
    expect(revisadas.map((f) => f.comentario)).toEqual(["Falta el formato"]);
  });

  it("la entrega de captura aparece sin clave ni URL: solo el tipo", async () => {
    const ana = await personaConSesion("ana@academia.test");
    await entregarR1(ana);
    const r = await enviarEntrega({ userId: ana.userId, reto: reto(R2), archivo: pngConMetadatos(), intento: uuid() });
    expect(r).toEqual({ ok: true, creada: true });
    const { pendientes } = await listarColaRevision();
    const captura = pendientes.find((f) => f.tipo === "imagen")!;
    expect(captura.contenido).toBe("");
    expect((await entregaVigente(ana.userId, R2))!.contenido).toBe("");
  });
});

describe("I2 · la server action de revisión exige superadmin ANTES de tocar nada", () => {
  it("un participante no revisa (redirige), sin sesión tampoco; el superadmin sí", async () => {
    const { ana, ger, e } = await escenario();
    const bea = await personaConSesion("bea@academia.test");
    const acciones = await import("../../app/admin/entregas/actions.ts");
    const form = (resultado: string, comentario = "") => {
      const f = new FormData();
      f.set("entregaId", e.id);
      f.set("resultado", resultado);
      f.set("comentario", comentario);
      return f;
    };
    const esRedireccion = (x: unknown) => String((x as { digest?: string }).digest ?? "").startsWith("NEXT_REDIRECT");

    for (const token of [ana.token, bea.token, null]) {
      estado.token = token;
      const error = await acciones.revisarEntregaAccion(null, form("aprobada")).then(() => null, (x: unknown) => x);
      expect(esRedireccion(error)).toBe(true);
    }
    expect((await filasDe(ana))[0].estado).toBe("enviada");
    expect(await eventosDe("entrega_revisada")).toHaveLength(0);

    estado.token = ger.token;
    expect(await acciones.revisarEntregaAccion(null, form("ajuste_pedido"))).toMatchObject({ ok: false, mensaje: "Escribe qué debe ajustar la persona." });
    expect(await acciones.revisarEntregaAccion(null, form("ajuste_pedido", "Falta el formato"))).toMatchObject({ ok: true, entregaId: e.id });
    expect((await filasDe(ana))[0]).toMatchObject({ estado: "ajuste_pedido", comentario: "Falta el formato", revisadaPor: ger.userId });
    // Segunda vez (pestaña vieja): mensaje claro, nada cambia.
    expect(await acciones.revisarEntregaAccion(null, form("aprobada"))).toMatchObject({ ok: false });
    expect((await filasDe(ana))[0].estado).toBe("ajuste_pedido");
  });
});

describe("I3 · las lecturas de la propia vista están acotadas a la persona", () => {
  it("`entregaVigente` de Bea nunca devuelve la entrega de Ana, aunque sea el mismo reto", async () => {
    const { ana } = await escenario();
    const bea = await personaConSesion("bea@academia.test");
    expect(await entregaVigente(ana.userId, R1)).not.toBeNull();
    expect(await entregaVigente(bea.userId, R1)).toBeNull();
  });
});

describe("tipos de entrega del reto", () => {
  it("el tipo lo manda el RETO: texto y link reciben `contenido`, imagen exige archivo", async () => {
    const p = await personaConSesion("ana@academia.test");
    const img = retoDePrueba("ri", 1, ["a"], { entrega: { tipo: "imagen" } });
    expect(await enviarEntrega({ userId: p.userId, reto: img, contenido: "https://x.test/a.png", intento: uuid() })).toMatchObject({ ok: false, motivo: "archivo_requerido" });
    expect(await getDb().select().from(entregas)).toHaveLength(0);
  });
});
