import { describe, expect, it } from "vitest";
import type { Respuestas } from "../../lib/nivelacion/cuestionario.ts";
import { construirReporte, MINIMO_PERSONAS, type TomaReporte } from "../../lib/nivelacion/reporte.ts";

const HERR = { gemini: "no", chatgpt: "no", claude: "no", copilot: "no", otra: "no" };
const BASE: Respuestas = {
  E1: "marketing",
  E2: "no",
  E3: "dias-0",
  E4: HERR,
  E6: [],
  E7: "no-uso",
  E8: "tal-cual",
  E9: "envio",
  E10: "pego-empresa",
  E11: "no",
  E12: "nada",
  E13: "no-se-habla",
  E14: "no-se-empezar",
  E15: "30min",
  E17: "no",
};

let n = 0;
const persona = (area: string, extra: Partial<Respuestas> = {}): TomaReporte => {
  n++;
  return { nombre: `Persona ${n}`, email: `persona${n}@academia.test`, respuestas: { ...BASE, E1: area, ...extra } };
};
const varias = (area: string, cuantas: number, extra: Partial<Respuestas> = {}) =>
  Array.from({ length: cuantas }, () => persona(area, extra));

describe("reporte de la empresa: umbral de privacidad de 3 personas", () => {
  it("el umbral es 3", () => expect(MINIMO_PERSONAS).toBe(3));

  it("tres personas en cada área: cada una se muestra sola y no hay «Otras áreas»", () => {
    const r = construirReporte([...varias("marketing", 3), ...varias("legal", 3), ...varias("pm", 3)]);
    expect(r.grupos.map((g) => g.clave)).toEqual(["marketing", "pm", "legal"]);
    expect(r.otras).toBeNull();
    expect(r.total?.personas).toBe(9);
  });

  it("un área con 2 personas NO se muestra sola: se junta con las demás áreas chicas en «Otras áreas»", () => {
    const r = construirReporte([...varias("marketing", 3), ...varias("legal", 2), ...varias("pm", 1)]);
    expect(r.grupos.map((g) => g.clave)).toEqual(["marketing"]);
    expect(r.otras?.etiqueta).toBe("Otras áreas");
    expect(r.otras?.agregado.personas).toBe(3);
    expect(JSON.stringify(r.grupos)).not.toContain("legal");
  });

  it("«Otra» nunca va sola: cuenta dentro de «Otras áreas»", () => {
    const r = construirReporte([...varias("marketing", 3), ...varias("otra", 3)]);
    expect(r.grupos.map((g) => g.clave)).toEqual(["marketing"]);
    expect(r.otras?.agregado.personas).toBe(3);
  });

  it("supresión complementaria: si el resto queda con 1 o 2 personas, no se puede deducir restando (total − áreas)", () => {
    // 3 + 3 + 1: «legal» (1 persona) quedaría deducible como total − marketing − pm. Se junta con el área visible más chica.
    const r = construirReporte([...varias("marketing", 3), ...varias("pm", 3), ...varias("legal", 1)]);
    expect(r.total?.personas).toBe(7);
    expect(r.otras?.agregado.personas).toBe(4);
    expect(r.grupos).toHaveLength(1);
    // nada de lo que se muestra se puede restar para llegar a un grupo de menos de 3
    const tamanos = [...r.grupos.map((g) => g.agregado.personas), r.otras!.agregado.personas];
    expect(tamanos.every((t) => t >= MINIMO_PERSONAS)).toBe(true);
    expect(tamanos.reduce((a, b) => a + b, 0)).toBe(7);
  });

  it("con 3 + 2 el resto (2) absorbe al único área visible: queda solo «Otras áreas»", () => {
    const r = construirReporte([...varias("marketing", 3), ...varias("legal", 2)]);
    expect(r.grupos).toEqual([]);
    expect(r.otras?.agregado.personas).toBe(5);
    expect(r.total?.personas).toBe(5);
  });

  it("con menos de 3 personas en total no hay total, ni grupos, ni textos; solo el número", () => {
    const r = construirReporte([persona("marketing", { E16: "Resumir actas", E5: "Un correo" }), persona("marketing")]);
    expect(r.personas).toBe(2);
    expect(r.total).toBeNull();
    expect(r.grupos).toEqual([]);
    expect(r.otras).toBeNull();
    expect(r.textos).toBeNull();
    expect(JSON.stringify({ ...r, referentes: [] })).not.toContain("Resumir actas");
  });

  it("con exactamente 3 personas se muestra; con 2 no (borde)", () => {
    expect(construirReporte(varias("marketing", 3)).total?.personas).toBe(3);
    expect(construirReporte(varias("marketing", 2)).total).toBeNull();
    expect(construirReporte([]).total).toBeNull();
  });

  it("los agregados no llevan nombres ni correos; solo los referentes (E17)", () => {
    const tomas = [
      persona("marketing", { E17: "si", E16: "Preparar informes" }),
      persona("marketing", { E17: "tal-vez" }),
      persona("marketing"),
    ];
    const r = construirReporte(tomas);
    const { referentes, ...resto } = r;
    for (const t of tomas) {
      expect(JSON.stringify(resto)).not.toContain(t.nombre);
      expect(JSON.stringify(resto)).not.toContain(t.email);
    }
    expect(referentes.map((x) => x.nombre)).toEqual([tomas[0].nombre, tomas[1].nombre]);
    expect(referentes[0]).toMatchObject({ respuesta: "si", area: "Marketing" });
    expect(referentes[1].respuesta).toBe("tal-vez");
  });

  it("E5 y E16 salen sin nombre ni área, ordenados alfabéticamente", () => {
    const r = construirReporte([
      persona("marketing", { E16: "Zeta tarea", E5: "b" }),
      persona("legal", { E16: "Alfa tarea", E5: "a" }),
      persona("pm", { E16: "   " }),
    ]);
    expect(r.textos).toEqual({ E5: ["a", "b"], E16: ["Alfa tarea", "Zeta tarea"] });
  });
});

describe("reporte de la empresa: indicadores del CAMBIOS.md §4, calculados a mano", () => {
  // Ana: usa 5 días, cuenta personal, E10 quito-datos (2), conoce reglas, ahorra 3-5h
  // Beto: usa 3-4 días, cuenta de empresa, E10 pego-empresa (1), no conoce, ahorra 1-3h
  // Caro: usa 1 día, sin cuenta, E10 reviso-reglas (3), «más o menos», ahorra nada
  const ana = persona("marketing", {
    E3: "dias-5", E4: { ...HERR, chatgpt: "personal" }, E10: "quito-datos", E11: "si", E12: "3-5h",
    E7: "automatizaciones", E13: "fomenta", E15: "2h-o-mas", E14: "nada", E6: ["redactar", "resumir", "ideas"], E8: "verifico", E9: "reviso-puntos",
  });
  const beto = persona("marketing", {
    E3: "dias-3-4", E4: { ...HERR, gemini: "empresa" }, E10: "pego-empresa", E11: "no", E12: "1-3h",
    E7: "contexto-ejemplos", E13: "cada-uno", E15: "1h", E14: "sin-tiempo", E6: ["redactar"], E8: "corrijo", E9: "reescribo",
  });
  const caro = persona("marketing", {
    E3: "dias-1", E4: HERR, E10: "reviso-reglas", E11: "mas-o-menos", E12: "nada",
    E7: "preguntas-sueltas", E13: "cada-uno", E15: "1h", E14: "sin-tiempo", E6: [], E8: "tal-cual", E9: "envio",
  });
  const t = construirReporte([ana, beto, caro]).total!;

  it("uso semanal 2/3, cuenta personal 1/3, cuidado de datos 2/3, conoce las reglas 1/3", () => {
    expect(t.usoSemanalPct).toBe(67);
    expect(t.cuentaPersonalPct).toBe(33);
    expect(t.cuidadoDatosPct).toBe(67);
    expect(t.conoceReglasPct).toBe(33);
  });

  it("ahorro: mediana de [3-5h, 1-3h, nada] = 1-3h", () => expect(t.ahorroMediana).toBe("1-3h"));

  it("distribuciones de profundidad, entorno, tiempo para aprender y barreras", () => {
    expect(t.profundidad).toEqual({ automatizaciones: 1, "contexto-ejemplos": 1, "preguntas-sueltas": 1 });
    expect(t.entorno).toEqual({ fomenta: 1, "cada-uno": 2 });
    expect(t.tiempoAprender).toEqual({ "2h-o-mas": 1, "1h": 2 });
    expect(t.barreras).toEqual({ nada: 1, "sin-tiempo": 2 });
  });

  it("niveles y perfiles", () => {
    // Ana: 4+2+4 = 10, criterio 4 → avanzado, pero cuenta personal con E10=2 no activa la regla
    // Beto: 3+1+2 = 6, criterio 1 → nivel 2, inicial · Caro: 1+0+1 = 2 → nivel 1, inicial
    expect(t.niveles).toEqual({ 1: 1, 2: 1, 3: 1 });
    expect(t.perfiles).toEqual({ avanzado: 1, "entusiasta-sin-red": 0, cauteloso: 0, inicial: 2 });
  });

  it("herramientas: por herramienta, cuántas con cuenta de la empresa y cuántas con cuenta personal", () => {
    expect(t.herramientas).toEqual({ chatgpt: { empresa: 0, personal: 1 }, gemini: { empresa: 1, personal: 0 } });
  });
});
