import { renderToStaticMarkup } from "react-dom/server";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db/index.ts";
import { desbloqueosManuales, events, users } from "../../db/schema.ts";
import { listarMeTrabe, listarPersonas } from "../../lib/admin/personas.ts";
import { registrarMeTrabe } from "../../lib/ayuda/index.ts";
import { enviarEntrega } from "../../lib/entregas/index.ts";
import { marcarPaso } from "../../lib/progress/index.ts";
import { aMeta } from "../../lib/content/tipos.ts";
import { getRetos } from "../../lib/content/retos.ts";
import { cookiesActuales } from "../helpers/next-headers.ts";
import { cerrarDb, crearEntrada, limpiarBase, personaConSesion, RESPUESTAS_BASE, uuid } from "../helpers/db.ts";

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
// El detalle del reto usa el router de Next: fuera de la app se sirve uno de mentira (solo para renderizar).
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ refresh() {}, push() {}, replace() {} }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
// `connection()` solo existe dentro de una request de Next: aquí no hay ninguna.
vi.mock("next/server", async (original) => ({ ...(await original<typeof import("next/server")>()), connection: async () => {} }));

const RETOS = getRetos().map(aMeta);
const R1 = RETOS.find((r) => r.slug === "prompts-que-sirven")!;
const R2 = RETOS.find((r) => r.slug === "tu-primer-bot")!;

beforeEach(async () => {
  await limpiarBase();
  estado.token = null;
  cookiesActuales.cookies = {};
});
afterAll(cerrarDb);

const esRedireccion = (e: unknown) => String((e as { digest?: string }).digest ?? "").startsWith("NEXT_REDIRECT");

describe("I21 · «Me trabé» aparece en Personas con persona, reto, paso, motivo y hora", () => {
  it("listarMeTrabe devuelve todos los campos, sin anónimos y el más reciente primero", async () => {
    const ana = await personaConSesion("ana@academia.test");
    const beto = await personaConSesion("beto@academia.test");
    await registrarMeTrabe({ userId: ana.userId, reto: R1, pasoId: R1.pasos[1].id, motivo: "no-entiendo", intento: uuid() });
    await registrarMeTrabe({ userId: beto.userId, reto: R1, pasoId: R1.pasos[2].id, motivo: "aparece-error", texto: "cartel rojo", intento: uuid() });

    const filas = await listarMeTrabe();
    expect(filas).toHaveLength(2);
    expect(filas[0]).toMatchObject({
      persona: "beto@academia.test".split("@")[0],
      retoTitulo: `${R1.orden} · ${R1.titulo}`,
      pasoId: R1.pasos[2].id,
      pasoTitulo: R1.pasos[2].titulo,
      motivo: "Me aparece un error",
      texto: "cartel rojo",
    });
    expect(filas[0].creadoEn).toBeInstanceOf(Date);
    expect(Math.abs(Date.now() - filas[0].creadoEn.getTime())).toBeLessThan(60_000);
    expect(filas[1].persona).toBe("ana");
    for (const f of filas) expect(f.userId).toBeTruthy();
  });

  it("una persona sin nombre guardado también aparece (con su email): ningún «Me trabé» se filtra", async () => {
    const ana = await personaConSesion("ana@academia.test");
    await getDb().update(users).set({ name: null }).where(eq(users.id, ana.userId));
    await registrarMeTrabe({ userId: ana.userId, reto: R1, pasoId: R1.pasos[0].id, motivo: "otro", intento: uuid() });
    const filas = await listarMeTrabe();
    expect(filas).toHaveLength(1);
    expect(filas[0].persona).toBe("ana@academia.test");
    expect((await listarPersonas())[0].ultimoMeTrabe).not.toBeNull();
  });

  it("la página de Personas lo muestra en el HTML (persona, reto, paso, motivo) y en la fila de la persona", async () => {
    const admin = await personaConSesion("ger@academia.test", "superadmin");
    const ana = await personaConSesion("ana@academia.test");
    await marcarPaso({ userId: ana.userId, reto: R1, pasoId: R1.pasos[0].id, hecho: true, intento: uuid() });
    await registrarMeTrabe({ userId: ana.userId, reto: R1, pasoId: R1.pasos[1].id, motivo: "no-encuentro-boton", intento: uuid() });

    estado.token = admin.token;
    const { default: Pagina } = await import("../../app/admin/personas/page.tsx");
    const html = renderToStaticMarkup(await Pagina());
    expect(html).toContain("ana@academia.test");
    expect(html).toContain(`${R1.orden} · ${R1.titulo}`);
    expect(html).toContain(R1.pasos[1].titulo);
    expect(html).toContain("No encuentro el botón");
    // En la fila de la persona (columna «Último «Me trabé»») ...
    expect(html).toContain(`Hoy · ${R1.pasos[1].titulo} · «No encuentro el botón»`);
    // ... y en la lista de «Me trabé» recientes, con la hora.
    expect(html).toContain(`Paso: ${R1.pasos[1].titulo} · «No encuentro el botón»`);
    expect(html).toContain("(hora de Bogotá)");
    // Paso actual: el primero sin hacer (el 2.º).
    expect(html).toContain(`Paso 2 de ${R1.pasos.length}`);
    // El superadmin no aparece como persona (D7).
    expect(html).not.toContain("ger@academia.test");
  });

  it("Personas lista a quien aún no ingresó, sin rankings: orden alfabético", async () => {
    await personaConSesion("zoe@academia.test");
    await personaConSesion("ana@academia.test");
    await crearEntrada("invitada@academia.test");
    await crearEntrada("inactiva@academia.test", "participante", false);
    const filas = await listarPersonas();
    expect(filas.map((f) => f.email)).toEqual(["ana@academia.test", "invitada@academia.test", "zoe@academia.test"]);
    expect(filas.find((f) => f.email === "invitada@academia.test")).toMatchObject({ situacion: "sin_ingreso", userId: null });
  });

  it("reto y paso actual cambian con el progreso real; al entregar, el actual pasa al reto 2", async () => {
    const ana = await personaConSesion("ana@academia.test");
    const inicio = (await listarPersonas())[0];
    expect(inicio.retoActual).toMatchObject({ orden: 1 });
    expect(inicio.pasoActual).toMatchObject({ numero: 1 });
    expect(inicio.ultimaActividad).toBeNull(); // el login no cuenta como actividad

    await marcarPaso({ userId: ana.userId, reto: R1, pasoId: R1.pasos[0].id, hecho: true, intento: uuid() });
    const medio = (await listarPersonas())[0];
    expect(medio.pasoActual).toMatchObject({ numero: 2 });
    expect(medio.ultimaActividad).toBeInstanceOf(Date);

    await enviarEntrega({ userId: ana.userId, reto: R1, contenido: "mi prompt", intento: uuid() });
    const despues = (await listarPersonas())[0];
    expect(despues.retoActual).toMatchObject({ orden: 2, titulo: R2.titulo });
    expect(despues.pasoActual).toMatchObject({ numero: 1 });
  });

  it("un participante NO puede abrir Personas (I2 sigue valiendo)", async () => {
    const ana = await personaConSesion("ana@academia.test");
    estado.token = ana.token;
    const { default: Pagina } = await import("../../app/admin/personas/page.tsx");
    const error = await Pagina().then(() => null, (e: unknown) => e);
    expect(esRedireccion(error)).toBe(true);
  });
});

describe("I7 · desbloqueo manual desde Personas (server action)", () => {
  const form = (userId: string, retoSlug: string) => {
    const f = new FormData();
    f.set("userId", userId);
    f.set("retoSlug", retoSlug);
    return f;
  };

  it("un participante que llama a la acción es rechazado y no se desbloquea nada", async () => {
    const ana = await personaConSesion("ana@academia.test");
    const { desbloquearReto } = await import("../../app/admin/personas/actions.ts");
    estado.token = ana.token;
    const error = await desbloquearReto(null, form(ana.userId, R2.slug)).then(() => null, (e: unknown) => e);
    expect(esRedireccion(error)).toBe(true);
    expect(await getDb().select().from(desbloqueosManuales)).toHaveLength(0);
    expect(await getDb().select().from(events).where(eq(events.tipo, "desbloqueo_manual"))).toHaveLength(0);
  });

  it("el superadmin desbloquea el reto 2: queda el evento con admin_id y la persona lo puede abrir", async () => {
    const admin = await personaConSesion("ger@academia.test", "superadmin");
    const ana = await personaConSesion("ana@academia.test");
    const { desbloquearReto } = await import("../../app/admin/personas/actions.ts");
    estado.token = admin.token;
    const r = await desbloquearReto(null, form(ana.userId, R2.slug));
    expect(r).toMatchObject({ ok: true });
    const [e] = await getDb().select().from(events).where(eq(events.tipo, "desbloqueo_manual"));
    expect(e).toMatchObject({ userId: ana.userId, retoId: R2.id, props: { admin_id: admin.userId } });
    const fila = (await listarPersonas())[0];
    expect(fila.desbloqueables.map((d) => d.slug)).not.toContain(R2.slug);
    expect(fila.retoActual).toMatchObject({ orden: 1 });
  });

  it("sin reto elegido o con un reto de mentira no hace nada", async () => {
    const admin = await personaConSesion("ger@academia.test", "superadmin");
    const ana = await personaConSesion("ana@academia.test");
    const { desbloquearReto } = await import("../../app/admin/personas/actions.ts");
    estado.token = admin.token;
    expect(await desbloquearReto(null, form(ana.userId, ""))).toMatchObject({ ok: false });
    expect(await desbloquearReto(null, form(ana.userId, "fantasma"))).toMatchObject({ ok: false });
    expect(await getDb().select().from(desbloqueosManuales)).toHaveLength(0);
  });
});

describe("I4 · la PÁGINA del reto niega el contenido a quien no lo tiene desbloqueado", () => {
  const html = async (slug: string) => {
    const { default: Pagina } = await import("../../app/(participante)/reto/[slug]/page.tsx");
    return renderToStaticMarkup(await Pagina({ params: Promise.resolve({ slug }) } as never));
  };

  it("reto 2 bloqueado: muestra el aviso, sin pasos ni botones; reto 3 (borrador): «todavía no está listo»", async () => {
    const ana = await personaConSesion("ana@academia.test");
    estado.token = ana.token;
    // next-auth (CJS) lee las cookies por otro camino: el parche de next-headers.ts.
    cookiesActuales.cookies = { "next-auth.session-token": ana.token };
    const bloqueado = await html(R2.slug);
    expect(bloqueado).toContain("Este reto todavía está bloqueado");
    expect(bloqueado).toContain("Termina el reto 1 para abrirlo.");
    expect(bloqueado).not.toContain("Marcar como hecho");
    expect(bloqueado).not.toContain(R2.pasos[0].titulo);
    expect(await html("automatiza-un-mail")).toContain("Este reto todavía no está listo");
  });

  it("un SUPERADMIN sin desbloqueo manual ni nivelación abre el reto 2 y el borrador (D7); un participante no", async () => {
    const admin = await personaConSesion("ger@academia.test", "superadmin", { nivelar: false });
    estado.token = admin.token;
    cookiesActuales.cookies = { "next-auth.session-token": admin.token };
    // Abierto = la página devuelve el detalle del reto (con sus pasos), no el aviso de bloqueo.
    // El MDX es asíncrono y no se puede renderizar fuera de Next: se inspecciona el árbol de elementos.
    const arbol = async (slug: string) => {
      const { default: Pagina } = await import("../../app/(participante)/reto/[slug]/page.tsx");
      return JSON.stringify(await Pagina({ params: Promise.resolve({ slug }) } as never));
    };
    const abierto = await arbol(R2.slug);
    expect(abierto).not.toContain("Este reto todavía está bloqueado");
    expect(abierto).toContain(R2.pasos[0].titulo);
    const borrador = await arbol("automatiza-un-mail");
    expect(borrador).not.toContain("Este reto todavía no está listo");
    expect(borrador).toContain("automatiza-un-mail");

    const ana = await personaConSesion("ana@academia.test");
    estado.token = ana.token;
    cookiesActuales.cookies = { "next-auth.session-token": ana.token };
    const negado = await html(R2.slug);
    expect(negado).toContain("Este reto todavía está bloqueado");
    expect(negado).not.toContain(R2.pasos[0].titulo);
  });

  it("los correos de soporte de la página salen de CONTACTOS_SOPORTE; sin la variable solo van los nombres", async () => {
    const antes = process.env.CONTACTOS_SOPORTE;
    try {
      const ana = await personaConSesion("ana@academia.test");
      estado.token = ana.token;
      cookiesActuales.cookies = { "next-auth.session-token": ana.token };
      process.env.CONTACTOS_SOPORTE = "Soporte Uno <uno@academia.test>; Soporte Dos <dos@academia.test>";
      const con = await html(R2.slug);
      expect(con).toContain("mailto:uno@academia.test");
      expect(con).toContain("mailto:dos@academia.test");
      delete process.env.CONTACTOS_SOPORTE;
      const sin = await html(R2.slug);
      expect(sin).not.toContain("mailto:");
      expect(sin).toContain("Gerardo Riarte");
      expect(sin).toContain("Mauricio Pardo");
    } finally {
      if (antes === undefined) delete process.env.CONTACTOS_SOPORTE;
      else process.env.CONTACTOS_SOPORTE = antes;
    }
  });
});

describe("Admin · Personas muestra el área y la empresa, con el texto de «Otra» escapado", () => {
  it("«Otra: Finanzas» y la empresa junto al área", async () => {
    const base = { E1: "otra", E1_otra: "Finanzas", EMPRESA: "antpack" };
    await personaConSesion("fin@academia.test", "participante", { respuestas: { ...RESPUESTAS_BASE, ...base } });
    await personaConSesion("mk@academia.test", "participante", { respuestas: { ...RESPUESTAS_BASE, EMPRESA: "otra", EMPRESA_otra: "Estudio Sur" } });
    const filas = await listarPersonas(getRetos().map(aMeta));
    expect(filas.find((f) => f.email === "fin@academia.test")).toMatchObject({ area: "Otra: Finanzas", empresa: "Antpack" });
    expect(filas.find((f) => f.email === "mk@academia.test")).toMatchObject({ area: "Marketing", empresa: "Otra: Estudio Sur" });
  });

  it("el texto se renderiza escapado (nunca como HTML)", async () => {
    await personaConSesion("xss@academia.test", "participante", {
      respuestas: { ...RESPUESTAS_BASE, E1: "otra", E1_otra: "<img src=x onerror=alert(1)>" },
    });
    const admin = await personaConSesion("ger@academia.test", "superadmin");
    estado.token = admin.token;
    cookiesActuales.cookies = { "next-auth.session-token": admin.token };
    const { default: Pagina } = await import("../../app/admin/personas/page.tsx");
    const html = renderToStaticMarkup(await Pagina());
    expect(html).toContain("Otra: &lt;img src=x onerror=alert(1)&gt;");
    expect(html).not.toContain("<img src=x");
  });
});
