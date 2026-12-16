import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db/index.ts";
import { events } from "../../db/schema.ts";
import { cargarTablero } from "../../lib/admin/tablero.ts";
import { aMeta } from "../../lib/content/tipos.ts";
import { getRetos } from "../../lib/content/retos.ts";
import { enviarEntrega } from "../../lib/entregas/index.ts";
import { revisarEntrega } from "../../lib/entregas/revision.ts";
import { calcularNivel } from "../../lib/nivelacion/score.ts";
import { marcarPaso } from "../../lib/progress/index.ts";
import { baseDeNivelacion, PUNTOS_POR_NIVEL } from "../../lib/puntaje/index.ts";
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
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ refresh() {}, push() {}, replace() {} }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/server", async (original) => ({ ...(await original<typeof import("next/server")>()), connection: async () => {} }));

const RETOS = getRetos().map(aMeta);
const R1 = RETOS.find((r) => r.slug === "prompts-que-sirven")!;

/** Respuestas con uso y criterio altos: la base NO puede salir de lo guardado en la fila (uso 0, criterio 0). */
const RESPUESTAS_ALTAS = { ...RESPUESTAS_BASE, E3: "dias-5", E6: ["redactar", "resumir", "ideas", "datos", "asistentes"], E7: "automatizaciones", E8: "justifica-y-verifico", E9: "cita-y-verifico" };

beforeEach(async () => {
  await limpiarBase();
  estado.token = null;
  cookiesActuales.cookies = {};
});
afterAll(cerrarDb);

const esRedireccion = (e: unknown) => String((e as { digest?: string }).digest ?? "").startsWith("NEXT_REDIRECT");

describe("S10 · Tablero: Nivel IA y Compromiso desde eventos + tablas (I12, I36, I37, I38)", () => {
  it("la base se recalcula desde las respuestas crudas (I18), no desde uso/criterio guardados", async () => {
    await personaConSesion("ana@academia.test", "participante", { respuestas: RESPUESTAS_ALTAS });
    const t = await cargarTablero(RETOS);
    const esperada = baseDeNivelacion(calcularNivel(RESPUESTAS_ALTAS));
    expect(esperada).toBeGreaterThan(0);
    expect(t.personas[0].nivelIA).toMatchObject({ base: esperada, total: esperada });
  });

  it("entregar suma 0,75 del reto; al aprobar sube a 1,0; el superadmin y los inactivos quedan fuera (D7)", async () => {
    const admin = await personaConSesion("ger@academia.test", "superadmin");
    const ana = await personaConSesion("ana@academia.test");
    await crearEntrada("invitada@academia.test");
    await crearEntrada("inactiva@academia.test", "participante", false);
    await marcarPaso({ userId: ana.userId, reto: R1, pasoId: R1.pasos[0].id, hecho: true, intento: uuid() });
    await enviarEntrega({ userId: ana.userId, reto: R1, contenido: "mi prompt", intento: uuid() });
    // El superadmin también hace el reto: no debe contar en nada.
    await enviarEntrega({ userId: admin.userId, reto: R1, contenido: "x", intento: uuid() });

    const t1 = await cargarTablero(RETOS);
    expect(t1.personas.map((p) => p.email)).toEqual(["ana@academia.test", "invitada@academia.test"]);
    const puntos = PUNTOS_POR_NIVEL[R1.nivel];
    expect(t1.personas[0].nivelIA).toMatchObject({ ganado: Math.round(puntos * 0.75), retosCompletados: 1 });
    expect(t1.personas[0].tronco.hechos).toBe(1);
    expect(t1.personas[1].situacion).toBe("sin_ingreso");
    expect(t1.total).toMatchObject({ personas: 2, activas: 1, retosUltimos7: 1 });

    const [entrega] = await getDb().query.entregas.findMany({ where: (e, { eq }) => eq(e.userId, ana.userId) });
    await revisarEntrega({ adminId: admin.userId, entregaId: entrega.id, resultado: "aprobada" }, RETOS);
    const t2 = await cargarTablero(RETOS);
    expect(t2.personas[0].nivelIA!.ganado).toBe(puntos);
  });

  it("I12: un evento duplicado a mano cambia el compromiso recalculado (no hay contadores guardados)", async () => {
    const ana = await personaConSesion("ana@academia.test");
    await marcarPaso({ userId: ana.userId, reto: R1, pasoId: R1.pasos[0].id, hecho: true, intento: uuid() });
    const antes = (await cargarTablero(RETOS)).personas[0].compromiso!;
    // Otro día, fuera de la sesión anterior: suma un día activo y una sesión.
    await getDb().insert(events).values({ tipo: "paso_abierto", userId: ana.userId, retoId: R1.id, idempotencyKey: uuid(), createdAt: new Date(Date.now() - 3 * 86_400_000) });
    const despues = (await cargarTablero(RETOS)).personas[0].compromiso!;
    expect(despues.diasActivos).toBe(antes.diasActivos + 1);
    expect(despues.sesiones).toBe(antes.sesiones + 1);
    expect(despues.total).toBeGreaterThan(antes.total);
  });

  it("I38: el `login` no cuenta como actividad ni como sesión", async () => {
    const ana = await personaConSesion("ana@academia.test");
    await getDb().insert(events).values({ tipo: "login", userId: ana.userId, idempotencyKey: uuid() });
    const p = (await cargarTablero(RETOS)).personas[0];
    expect(p.compromiso).toMatchObject({ diasActivos: 0, sesiones: 0, total: 0 });
    expect(p.ultimaActividad).toBeNull();
  });

  it("agrupa por empresa y área, y la página la ve solo el superadmin (I2)", async () => {
    const admin = await personaConSesion("ger@academia.test", "superadmin");
    await personaConSesion("ana@academia.test");
    await personaConSesion("bea@academia.test", "participante", { respuestas: { ...RESPUESTAS_BASE, E1: "legal", EMPRESA: "otra", EMPRESA_otra: "Pércival " } });
    await personaConSesion("caro@academia.test", "participante", { respuestas: { ...RESPUESTAS_BASE, E1: "legal", EMPRESA: "otra", EMPRESA_otra: "percival" } });
    const t = await cargarTablero(RETOS);
    // «Otra: Pércival » y «Otra: percival» son la misma empresa.
    expect(t.empresas).toHaveLength(2);
    const percival = t.empresas.find((e) => e.personas === 2)!;
    expect(percival.areas).toHaveLength(1);
    expect(percival.areas[0].miembros.map((p) => p.email)).toEqual(["bea@academia.test", "caro@academia.test"]);

    const { default: Pagina } = await import("../../app/admin/tablero/page.tsx");
    estado.token = (await personaConSesion("zoe@academia.test")).token;
    expect(esRedireccion(await Pagina().then(() => null, (e: unknown) => e))).toBe(true);
    estado.token = admin.token;
    const html = renderToStaticMarkup(await Pagina());
    expect(html).toContain("Todo el grupo");
    expect(html).toContain("ana@academia.test");
    expect(html).not.toContain("ger@academia.test");
  });
});
