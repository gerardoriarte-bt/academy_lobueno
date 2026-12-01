import { renderToStaticMarkup } from "react-dom/server";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db/index.ts";
import { allowlist, nivelacionTomas, users } from "../../db/schema.ts";
import { cargarReporteEvaluacion } from "../../lib/admin/evaluacion.ts";
import type { Respuestas } from "../../lib/nivelacion/cuestionario.ts";
import { cookiesActuales } from "../helpers/next-headers.ts";
import { cerrarDb, limpiarBase, personaConSesion, RESPUESTAS_BASE } from "../helpers/db.ts";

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

beforeEach(async () => {
  await limpiarBase();
  estado.token = null;
  cookiesActuales.cookies = {};
});
afterAll(cerrarDb);

const comoPersona = (p: { token: string }) => {
  estado.token = p.token;
  cookiesActuales.cookies = { "next-auth.session-token": p.token };
};

let contador = 0;
/** Persona con su toma 1 (v2) sembrada directo en la base. */
async function conToma(area: string, extra: Record<string, unknown> = {}, nombre?: string) {
  contador++;
  const p = await personaConSesion(`p${contador}@academia.test`, "participante", {
    respuestas: { ...RESPUESTAS_BASE, E1: area, ...(extra as object) } as never,
  });
  if (nombre) await getDb().update(users).set({ name: nombre }).where(eq(users.id, p.userId));
  return p;
}
const todas = async (area: string, n: number, extra: Record<string, unknown> = {}) => {
  for (let i = 0; i < n; i++) await conToma(area, extra);
};
const renderPagina = async () => {
  const { default: Pagina } = await import("../../app/admin/evaluacion/page.tsx");
  return renderToStaticMarkup(await Pagina());
};

describe("Admin · Evaluación: quién entra al reporte", () => {
  it("el superadmin y la persona desactivada quedan fuera de los agregados (D7)", async () => {
    await todas("marketing", 3);
    await personaConSesion("ger@academia.test", "superadmin", { respuestas: { ...RESPUESTAS_BASE, E3: "dias-5" } as never });
    await conToma("marketing", { E3: "dias-5" });
    await getDb().update(allowlist).set({ activo: false }).where(eq(allowlist.email, `p${contador}@academia.test`));
    const r = await cargarReporteEvaluacion();
    expect(r.personas).toBe(3);
    expect(r.total?.usoSemanalPct).toBe(0); // ni el superadmin ni la baja (los dos usaban 5 días) cuentan
  });

  it("solo cuenta la toma del cuestionario vigente", async () => {
    await todas("marketing", 3);
    const x = await personaConSesion("vieja@academia.test", "participante", { nivelar: false });
    await getDb().insert(nivelacionTomas).values({
      userId: x.userId, toma: 1, respuestas: { P1: "marketing" }, cuestionarioVersion: "1", scoringVersion: "1", nivel: 1, uso: 0, criterio: 0, area: "marketing",
    });
    expect((await cargarReporteEvaluacion()).personas).toBe(3);
  });
});

describe("Admin · Evaluación: privacidad de la página", () => {
  it("un participante NO entra (redirige a /sin-permiso)", async () => {
    const ana = await personaConSesion("ana@academia.test");
    comoPersona(ana);
    const { default: Pagina } = await import("../../app/admin/evaluacion/page.tsx");
    const error = await Pagina().then(() => null, (e) => e);
    expect(String((error as { digest?: string }).digest)).toContain("/sin-permiso");
  });

  it("un área de 2 personas no aparece sola ni con su nombre; entra en «Otras áreas»", async () => {
    await todas("marketing", 3);
    await conToma("legal", { E16: "Revisar contratos" }, "Laura Legal");
    await conToma("legal", { E16: "Redactar cláusulas" }, "Luis Legal");
    await conToma("pm", {}, "Pablo Pm");
    const admin = await personaConSesion("ger@academia.test", "superadmin");
    comoPersona(admin);
    const html = await renderPagina();
    expect(html).toContain('id="area-marketing"');
    expect(html).toContain('id="area-otras"');
    expect(html).not.toContain('id="area-legal"');
    expect(html).not.toContain('id="area-pm"');
    // los textos salen, pero sin nombre ni área
    expect(html).toContain("Revisar contratos");
    for (const nombre of ["Laura Legal", "Luis Legal", "Pablo Pm"]) expect(html).not.toContain(nombre);
    expect(html).not.toContain("legal@");
  });

  it("con menos de 3 personas no se muestra ningún dato desagregado ni los textos", async () => {
    await conToma("marketing", { E16: "Texto secreto de una sola persona" });
    await conToma("marketing");
    const admin = await personaConSesion("ger@academia.test", "superadmin");
    comoPersona(admin);
    const html = await renderPagina();
    expect(html).toContain("Hay 2 personas con evaluación");
    expect(html).not.toContain("Toda la empresa");
    expect(html).not.toContain("Texto secreto");
  });

  it("los candidatos a referente son la única vista con nombres", async () => {
    await todas("marketing", 3);
    await conToma("marketing", { E17: "si" }, "Rita Referente");
    await conToma("marketing", { E17: "tal-vez" }, "Tomás Tal vez");
    const admin = await personaConSesion("ger@academia.test", "superadmin");
    comoPersona(admin);
    const html = await renderPagina();
    const corte = html.indexOf("Candidatos a referente");
    expect(corte).toBeGreaterThan(0);
    const antes = html.slice(0, corte);
    const despues = html.slice(corte);
    expect(despues).toContain("Rita Referente");
    expect(despues).toContain("Tomás Tal vez");
    expect(antes).not.toContain("Rita Referente");
    expect(antes).not.toContain("Tomás Tal vez");
    expect(antes).not.toContain("@academia.test");
  });

  it("el reporte se recalcula desde las respuestas crudas: cambia lo guardado, cambia el reporte (I18)", async () => {
    await todas("marketing", 3, { E3: "dias-5" } as Partial<Respuestas>);
    const r = await cargarReporteEvaluacion();
    expect(r.total?.usoSemanalPct).toBe(100);
    expect(r.total?.niveles[1]).toBe(3); // dias-5 = 4 puntos de uso, el resto 0 → nivel 1
  });
});

describe("Admin · Evaluación por empresa: umbral de 3 personas (mutación obligatoria)", () => {
  const deEmpresa = async (empresa: string, n: number, extra: Record<string, unknown> = {}) => {
    for (let i = 0; i < n; i++) await conToma("marketing", { EMPRESA: empresa, ...extra });
  };

  it("una empresa con 3 se ve sola; una con 2 no aparece con su nombre y entra en «Otras empresas»", async () => {
    await deEmpresa("lo-bueno", 3);
    await deEmpresa("antpack", 2);
    await deEmpresa("hermano", 1);
    const r = await cargarReporteEvaluacion();
    expect(r.empresas.map((g) => g.clave)).toEqual(["lo-bueno"]);
    expect(r.otrasEmpresas?.agregado.personas).toBe(3);
    const admin = await personaConSesion("ger@academia.test", "superadmin");
    comoPersona(admin);
    const html = await renderPagina();
    expect(html).toContain('id="empresa-lo-bueno"');
    expect(html).toContain('id="empresa-otras"');
    expect(html).not.toContain('id="empresa-antpack"');
    expect(html).not.toContain("Empresa: Antpack");
    expect(html).not.toContain("Empresa: Hermano");
  });

  it("el texto escrito en «Otra» no aparece en el reporte agregado", async () => {
    await deEmpresa("otra", 3, { EMPRESA_otra: "Estudio Secreto", E1_otra: "Finanzas" });
    const admin = await personaConSesion("ger@academia.test", "superadmin");
    comoPersona(admin);
    const html = await renderPagina();
    expect(html).not.toContain("Estudio Secreto");
    expect(html).not.toContain("Finanzas");
  });
});
