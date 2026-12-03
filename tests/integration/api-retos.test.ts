import { and, count, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { getDb } from "../../db/index.ts";
import { entregas, events, meTrabe, progresoPasos } from "../../db/schema.ts";
import { getRetos } from "../../lib/content/retos.ts";
import { cerrarDb, limpiarBase, personaConSesion, uuid } from "../helpers/db.ts";

// Contenido REAL: reto 1 (texto, abierto), reto 2 (imagen, se abre al entregar el 1), reto 3 (borrador).
const R1 = "prompts-que-sirven";
const R2 = "tu-primer-bot";
const R3 = "automatiza-un-mail";
const PASO_R1 = "abrir-gemini";
const PASO_R2 = "duplicar-plantilla";

beforeEach(limpiarBase);
afterAll(cerrarDb);

type Persona = Awaited<ReturnType<typeof personaConSesion>>;

async function llamar(
  ruta: "pasos" | "entrega" | "me-trabe" | "eventos",
  slug: string,
  opciones: { cookie?: string; cuerpo?: unknown; pasoId?: string; contentType?: string; raw?: string },
): Promise<Response> {
  const headers: Record<string, string> = { "content-type": opciones.contentType ?? "application/json" };
  if (opciones.cookie) headers.cookie = opciones.cookie;
  const body = opciones.raw ?? JSON.stringify(opciones.cuerpo ?? {});
  const url = `http://localhost/api/retos/${slug}/${ruta}`;
  if (ruta === "pasos") {
    const m = await import("../../app/api/retos/[slug]/pasos/[pasoId]/route.ts");
    return m.PUT(new Request(`${url}/${opciones.pasoId}`, { method: "PUT", headers, body }), {
      params: Promise.resolve({ slug, pasoId: opciones.pasoId ?? "" }),
    } as never);
  }
  const modulo = {
    entrega: () => import("../../app/api/retos/[slug]/entrega/route.ts"),
    "me-trabe": () => import("../../app/api/retos/[slug]/me-trabe/route.ts"),
    eventos: () => import("../../app/api/retos/[slug]/eventos/route.ts"),
  }[ruta];
  const m = await modulo();
  return m.POST(new Request(url, { method: "POST", headers, body }), { params: Promise.resolve({ slug }) } as never);
}

const marcar = (p: Persona, slug: string, pasoId: string, hecho = true, intento = uuid()) =>
  llamar("pasos", slug, { cookie: p.cookie, pasoId, cuerpo: { hecho, intento } });
const entregar = (p: Persona, slug: string, contenido = "Mi mejor prompt, porque pide un formato", intento = uuid()) =>
  llamar("entrega", slug, { cookie: p.cookie, cuerpo: { contenido, intento } });

describe("I4 · un reto bloqueado no se puede usar por API (403 real, desde el servidor)", () => {
  const casos: [string, (p: Persona | null) => Promise<Response>][] = [
    ["PUT paso", (p) => llamar("pasos", R2, { cookie: p?.cookie, pasoId: PASO_R2, cuerpo: { hecho: true, intento: uuid() } })],
    ["POST entrega", (p) => llamar("entrega", R2, { cookie: p?.cookie, cuerpo: { contenido: "x", intento: uuid() } })],
    ["POST me-trabe", (p) => llamar("me-trabe", R2, { cookie: p?.cookie, cuerpo: { pasoId: PASO_R2, motivo: "otro", intento: uuid() } })],
    ["POST eventos", (p) => llamar("eventos", R2, { cookie: p?.cookie, cuerpo: { tipo: "reto_abierto", intento: uuid() } })],
  ];

  for (const [nombre, pedir] of casos) {
    it(`${nombre} a un reto bloqueado: 403 y no guarda nada; sin sesión: 401`, async () => {
      const p = await personaConSesion("ana@academia.test");
      const r = await pedir(p);
      expect(r.status).toBe(403);
      expect(await r.json()).toMatchObject({ motivo: "bloqueado" });
      expect((await pedir(null)).status).toBe(401);
      expect(await getDb().select().from(progresoPasos)).toHaveLength(0);
      expect(await getDb().select().from(entregas)).toHaveLength(0);
      expect(await getDb().select().from(meTrabe)).toHaveLength(0);
      const [{ n }] = await getDb().select({ n: count() }).from(events).where(eq(events.retoId, R2));
      expect(n).toBe(0);
    });
  }

  for (const [nombre, pedir] of casos) {
    it(`${nombre}: el superadmin SIN desbloqueo manual NO recibe 403 (D7: ve y gestiona todo)`, async () => {
      // Sin toma 1 y sin desbloqueo: el superadmin pasa igual.
      const admin = await personaConSesion("ger@academia.test", "superadmin", { nivelar: false });
      const r = await pedir(admin);
      expect([401, 403, 404]).not.toContain(r.status);
      // Un participante en las mismas condiciones SIGUE bloqueado (mata «bypass para todos los roles»).
      const ana = await personaConSesion("ana@academia.test");
      const rp = await pedir(ana);
      expect(rp.status).toBe(403);
      expect(await rp.json()).toMatchObject({ motivo: "bloqueado" });
    });
  }

  it("D7: el superadmin marca un paso de un reto bloqueado y de uno en borrador; un participante no", async () => {
    const admin = await personaConSesion("ger@academia.test", "superadmin", { nivelar: false });
    const ana = await personaConSesion("ana@academia.test");
    const paso3 = getRetos().find((r) => r.slug === R3)!.pasos[0].id;
    expect((await marcar(admin, R2, PASO_R2)).status).toBe(200);
    expect((await marcar(admin, R3, paso3)).status).toBe(200);
    expect((await marcar(admin, "no-existe", "x")).status).toBe(404);
    expect(await getDb().select().from(progresoPasos)).toHaveLength(2);
    expect((await marcar(ana, R2, PASO_R2)).status).toBe(403);
    expect((await marcar(ana, R3, paso3)).status).toBe(403);
    expect(await getDb().select().from(progresoPasos)).toHaveLength(2);
  });

  it("un reto en borrador (Próximamente) también da 403; uno inexistente, 404", async () => {
    const p = await personaConSesion("ana@academia.test");
    const r = await marcar(p, R3, "cualquiera");
    expect(r.status).toBe(403);
    expect(await r.json()).toMatchObject({ motivo: "proximamente" });
    expect((await marcar(p, "no-existe", "x")).status).toBe(404);
  });

  it("el mensaje del 403 dice qué hacer, no un código", async () => {
    const p = await personaConSesion("ana@academia.test");
    const { error } = (await (await marcar(p, R2, PASO_R2)).json()) as { error: string };
    expect(error).toBe("Este reto todavía está bloqueado. Termina el reto 1 para abrirlo.");
  });

  it("al entregar el reto 1 el reto 2 se abre por API (I7, sin esperar a Ger)", async () => {
    const p = await personaConSesion("ana@academia.test");
    expect((await marcar(p, R2, PASO_R2)).status).toBe(403);
    expect((await entregar(p, R1)).status).toBe(201);
    expect((await marcar(p, R2, PASO_R2)).status).toBe(200);
  });

  it("el desbloqueo de una persona no abre el reto para otra", async () => {
    const a = await personaConSesion("ana@academia.test");
    const b = await personaConSesion("beto@academia.test");
    await entregar(a, R1);
    expect((await marcar(a, R2, PASO_R2)).status).toBe(200);
    expect((await marcar(b, R2, PASO_R2)).status).toBe(403);
  });
});

describe("I5 / I6 / I17 · marcar pasos por API", () => {
  it("marca por ID de paso, devuelve lo hecho en el orden del reto y emite el evento", async () => {
    const p = await personaConSesion("ana@academia.test");
    const r = await marcar(p, R1, PASO_R1);
    expect(r.status).toBe(200);
    const cuerpo = (await r.json()) as { cambio: boolean; hechos: string[] };
    expect(cuerpo).toMatchObject({ cambio: true, hechos: [PASO_R1] });
    const [e] = await getDb().select().from(events).where(eq(events.tipo, "paso_completado"));
    expect(e).toMatchObject({ userId: p.userId, retoId: R1, pasoId: PASO_R1, retoVersion: 1 });
  });

  it("3 requests PARALELOS al mismo paso: 1 fila y 1 evento", async () => {
    const p = await personaConSesion("ana@academia.test");
    const r = await Promise.all([1, 2, 3].map(() => marcar(p, R1, PASO_R1)));
    expect(r.map((x) => x.status)).toEqual([200, 200, 200]);
    expect(await getDb().select().from(progresoPasos)).toHaveLength(1);
    expect(await getDb().select().from(events).where(eq(events.tipo, "paso_completado"))).toHaveLength(1);
  });

  it("marcar → desmarcar → marcar son 3 eventos; el reintento del primero no suma", async () => {
    const p = await personaConSesion("ana@academia.test");
    const primero = uuid();
    await marcar(p, R1, PASO_R1, true, primero);
    await marcar(p, R1, PASO_R1, false);
    await marcar(p, R1, PASO_R1, true);
    await marcar(p, R1, PASO_R1, true, primero);
    const tipos = await getDb().select({ t: events.tipo }).from(events).where(eq(events.pasoId, PASO_R1));
    expect(tipos.map((x) => x.t).sort()).toEqual(["paso_completado", "paso_completado", "paso_desmarcado"]);
  });

  it("un paso que el reto no tiene es 404 (el progreso no se guarda por posición)", async () => {
    const p = await personaConSesion("ana@academia.test");
    expect((await marcar(p, R1, "1")).status).toBe(404);
    expect((await marcar(p, R1, PASO_R2)).status).toBe(404);
    expect(await getDb().select().from(progresoPasos)).toHaveLength(0);
  });

  it("cuerpo inválido, intento que no es UUID o content-type de formulario: 400 sin tocar nada", async () => {
    const p = await personaConSesion("ana@academia.test");
    const pedir = (o: Parameters<typeof llamar>[2]) => llamar("pasos", R1, { cookie: p.cookie, pasoId: PASO_R1, ...o });
    expect((await pedir({ cuerpo: { hecho: "sí", intento: uuid() } })).status).toBe(400);
    expect((await pedir({ cuerpo: { hecho: true, intento: "no-uuid" } })).status).toBe(400);
    expect((await pedir({ raw: "{no es json", })).status).toBe(400);
    expect((await pedir({ contentType: "application/x-www-form-urlencoded", raw: "hecho=true" })).status).toBe(400);
    expect(await getDb().select().from(progresoPasos)).toHaveLength(0);
  });
});

describe("I5 · entrega por API", () => {
  it("3 envíos paralelos: 1 entrega y 1 evento; el primero 201, los otros 200", async () => {
    const p = await personaConSesion("ana@academia.test");
    const r = await Promise.all([1, 2, 3].map(() => entregar(p, R1)));
    expect(r.map((x) => x.status).sort()).toEqual([200, 200, 201]);
    expect(await getDb().select().from(entregas)).toHaveLength(1);
    const evs = await getDb().select().from(events).where(eq(events.tipo, "entrega_enviada"));
    expect(evs).toHaveLength(1);
    expect(evs[0]).toMatchObject({ userId: p.userId, retoId: R1, props: { tipo: "texto" } });
  });

  it("entrega vacía: 422 con mensaje; reto de imagen sin archivo (JSON): 400 y no guarda nada", async () => {
    const p = await personaConSesion("ana@academia.test");
    const vacia = await entregar(p, R1, "   ");
    expect(vacia.status).toBe(422);
    expect(await vacia.json()).toMatchObject({ error: "Escribe tu entrega antes de enviarla." });
    await entregar(p, R1);
    const img = await entregar(p, R2, "x");
    expect(img.status).toBe(400);
    expect(await getDb().select().from(entregas)).toHaveLength(1);
  });
});

describe("I21 · «Me trabé» por API: persona, reto, paso, motivo y hora; nunca anónimo", () => {
  it("guarda la fila con todo y emite el evento `me_trabe`", async () => {
    const p = await personaConSesion("ana@academia.test");
    const r = await llamar("me-trabe", R1, {
      cookie: p.cookie,
      cuerpo: { pasoId: PASO_R1, motivo: "aparece-error", texto: "  Me sale un cartel rojo  ", intento: uuid() },
    });
    expect(r.status).toBe(201);
    const [f] = await getDb().select().from(meTrabe);
    expect(f).toMatchObject({
      userId: p.userId,
      retoSlug: R1,
      pasoId: PASO_R1,
      motivo: "aparece-error",
      texto: "Me sale un cartel rojo",
    });
    expect(f.creadoEn).toBeInstanceOf(Date);
    const [e] = await getDb().select().from(events).where(eq(events.tipo, "me_trabe"));
    expect(e).toMatchObject({
      userId: p.userId,
      retoId: R1,
      pasoId: PASO_R1,
      props: { motivo: "aparece-error", texto: "Me sale un cartel rojo" },
    });
  });

  it("sin paso, con un paso inexistente o con un motivo inventado no se guarda", async () => {
    const p = await personaConSesion("ana@academia.test");
    const pedir = (cuerpo: Record<string, unknown>) => llamar("me-trabe", R1, { cookie: p.cookie, cuerpo: { intento: uuid(), ...cuerpo } });
    expect((await pedir({ motivo: "otro" })).status).toBe(400); // sin pasoId
    expect((await pedir({ motivo: "otro", pasoId: "7" })).status).toBe(404);
    expect((await pedir({ motivo: "inventado", pasoId: PASO_R1 })).status).toBe(422);
    expect((await pedir({ motivo: "otro", pasoId: PASO_R1, texto: "x".repeat(501) })).status).toBe(422);
    expect(await getDb().select().from(meTrabe)).toHaveLength(0);
    expect(await getDb().select().from(events).where(eq(events.tipo, "me_trabe"))).toHaveLength(0);
  });

  it("el doble clic (mismo intento) deja 1 fila y 1 evento; dos avisos distintos son 2", async () => {
    const p = await personaConSesion("ana@academia.test");
    const intento = uuid();
    const pedir = (i: string) =>
      llamar("me-trabe", R1, { cookie: p.cookie, cuerpo: { pasoId: PASO_R1, motivo: "no-entiendo", intento: i } });
    await Promise.all([pedir(intento), pedir(intento), pedir(intento)]);
    expect(await getDb().select().from(meTrabe)).toHaveLength(1);
    expect(await getDb().select().from(events).where(eq(events.tipo, "me_trabe"))).toHaveLength(1);
    await pedir(uuid());
    expect(await getDb().select().from(meTrabe)).toHaveLength(2);
  });

  it("la persona sale de la sesión: no se puede avisar «en nombre de» otra", async () => {
    const a = await personaConSesion("ana@academia.test");
    const b = await personaConSesion("beto@academia.test");
    await llamar("me-trabe", R1, {
      cookie: a.cookie,
      cuerpo: { pasoId: PASO_R1, motivo: "otro", intento: uuid(), userId: b.userId },
    });
    const [f] = await getDb().select().from(meTrabe);
    expect(f.userId).toBe(a.userId);
  });
});

describe("I17 · eventos de uso que avisa el cliente", () => {
  it("reto_abierto, paso_abierto, ayuda_abierta y recurso_abierto emiten su evento, una vez por intento", async () => {
    const p = await personaConSesion("ana@academia.test");
    const intento = uuid();
    const enviar = (cuerpo: Record<string, unknown>) => llamar("eventos", R1, { cookie: p.cookie, cuerpo });
    expect((await enviar({ tipo: "reto_abierto", intento })).status).toBe(201);
    expect((await enviar({ tipo: "reto_abierto", intento })).status).toBe(200);
    expect((await enviar({ tipo: "paso_abierto", pasoId: PASO_R1, intento: uuid() })).status).toBe(201);
    expect((await enviar({ tipo: "ayuda_abierta", intento: uuid() })).status).toBe(201);
    expect(
      (await enviar({ tipo: "recurso_abierto", recursoUrl: "https://gemini.google.com", recursoTipo: "herramienta", intento: uuid() })).status,
    ).toBe(201);
    for (const tipo of ["reto_abierto", "paso_abierto", "ayuda_abierta", "recurso_abierto"]) {
      const evs = await getDb()
        .select()
        .from(events)
        .where(and(eq(events.userId, p.userId), eq(events.tipo, tipo)));
      expect(evs, tipo).toHaveLength(1);
      expect(evs[0].retoId).toBe(R1);
    }
  });

  it("no acepta tipos que no son de uso (el cliente no puede fabricar `entrega_enviada` ni `desbloqueo_manual`)", async () => {
    const p = await personaConSesion("ana@academia.test");
    for (const tipo of ["entrega_enviada", "desbloqueo_manual", "me_trabe", "login"]) {
      const r = await llamar("eventos", R1, { cookie: p.cookie, cuerpo: { tipo, intento: uuid() } });
      expect(r.status, tipo).toBe(400);
    }
    expect(await getDb().select().from(events).where(eq(events.tipo, "desbloqueo_manual"))).toHaveLength(0);
  });
});

describe("I22 / I24 · la API de reto lee la sesión con la misma regla que el resto (token troceado en `.N` desordenados)", () => {
  it("cookie de sesión partida en .2, .0, .1 (en ese orden) y con una cookie basura antepuesta: la sesión vale", async () => {
    const p = await personaConSesion("ana@academia.test");
    const t = p.token;
    const a = Math.floor(t.length / 3);
    const partes = [t.slice(0, a), t.slice(a, 2 * a), t.slice(2 * a)];
    const cookie = [
      "__Secure-next-auth.session-token=basura-que-no-es-una-sesion",
      `next-auth.session-token.2=${partes[2]}`,
      `next-auth.session-token.0=${partes[0]}`,
      `next-auth.session-token.1=${partes[1]}`,
    ].join("; ");
    const r = await llamar("pasos", R1, { cookie, pasoId: PASO_R1, cuerpo: { hecho: true, intento: uuid() } });
    expect(r.status).toBe(200);
    expect(await getDb().select().from(progresoPasos)).toHaveLength(1);
    // Y el mismo trozo sin las demás partes no es una sesión.
    const sola = await llamar("pasos", R1, { cookie: `next-auth.session-token.0=${partes[0]}`, pasoId: PASO_R1, cuerpo: { hecho: true, intento: uuid() } });
    expect(sola.status).toBe(401);
  });
});

describe("contacto · los correos de soporte del 403 salen de CONTACTOS_SOPORTE", () => {
  it("lo incluye cuando la variable existe y lo omite cuando falta", async () => {
    type Cuerpo = { contactos: { nombre: string; correo: string | null }[] };
    const antes = process.env.CONTACTOS_SOPORTE;
    try {
      const p = await personaConSesion("ana@academia.test");
      process.env.CONTACTOS_SOPORTE = "  Soporte Uno <Uno@academia.test> ; Soporte Dos <dos@academia.test>  ";
      const con = (await (await marcar(p, R2, PASO_R2)).json()) as Cuerpo;
      expect(con.contactos).toEqual([
        { nombre: "Soporte Uno", correo: "uno@academia.test" },
        { nombre: "Soporte Dos", correo: "dos@academia.test" },
      ]);
      delete process.env.CONTACTOS_SOPORTE;
      const sin = (await (await marcar(p, R2, PASO_R2)).json()) as Cuerpo;
      expect(sin.contactos).toEqual([
        { nombre: "Gerardo Riarte", correo: null },
        { nombre: "Mauricio Pardo", correo: null },
      ]);
    } finally {
      if (antes === undefined) delete process.env.CONTACTOS_SOPORTE;
      else process.env.CONTACTOS_SOPORTE = antes;
    }
  });
});
