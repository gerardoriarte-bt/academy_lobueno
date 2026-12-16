import { describe, expect, it } from "vitest";
import {
  alertaTiempo,
  baseDeNivelacion,
  calcularCompromiso,
  calcularNivelIA,
  contarSesiones,
  cuadrante,
  diaBogota,
  factorCalidad,
  mediana,
  tiempoDelReto,
  type EntregaPuntaje,
} from "@/lib/puntaje";
import type { Nivel } from "@/lib/content/taxonomia";

const t = (iso: string) => new Date(iso);
const min = (base: Date, m: number) => new Date(base.getTime() + m * 60_000);
const NIVELES: Record<string, Nivel> = { r1: 1, r2: 2, r3: 3 };
const nivelDe = (id: string) => NIVELES[id];

describe("I36 · Nivel IA: base de la nivelación + retos × calidad", () => {
  it("la base va de 0 a 300 con uso (60 %) y criterio (40 %)", () => {
    expect(baseDeNivelacion({ uso: 0, criterio: 0 })).toBe(0);
    expect(baseDeNivelacion({ uso: 11, criterio: 6 })).toBe(300);
    expect(baseDeNivelacion({ uso: 11, criterio: 0 })).toBe(180);
    expect(baseDeNivelacion({ uso: 0, criterio: 6 })).toBe(120);
    // Fuera de rango se acota, no explota.
    expect(baseDeNivelacion({ uso: 99, criterio: -3 })).toBe(180);
  });

  it("cada reto suma 20/40/60 según su nivel, por el factor de calidad", () => {
    const e: EntregaPuntaje[] = [
      { retoId: "r1", estado: "aprobada", creadaEn: t("2026-12-01T10:00:00Z") },
      { retoId: "r2", estado: "enviada", creadaEn: t("2026-12-02T10:00:00Z") },
      { retoId: "r3", estado: "ajuste_pedido", creadaEn: t("2026-12-03T10:00:00Z") },
    ];
    const r = calcularNivelIA(100, e, nivelDe);
    expect(r.ganado).toBe(20 * 1 + 40 * 0.75 + 60 * 0.5); // 80
    expect(r.total).toBe(180);
    expect(r.retosCompletados).toBe(3);
    expect(r.calidadPromedio).toBe(0.75);
  });

  it("un reenvío reemplaza la nota del reto: no suma dos veces", () => {
    const e: EntregaPuntaje[] = [
      { retoId: "r2", estado: "ajuste_pedido", creadaEn: t("2026-12-01T10:00:00Z") },
      { retoId: "r2", estado: "aprobada", creadaEn: t("2026-12-02T10:00:00Z") },
    ];
    expect(calcularNivelIA(0, e, nivelDe)).toMatchObject({ ganado: 40, retosCompletados: 1 });
    // El orden en que llegan las filas no cambia el resultado.
    expect(calcularNivelIA(0, [...e].reverse(), nivelDe).ganado).toBe(40);
  });

  it("un reto que ya no está en el catálogo no suma, y el total tiene tope en 1.000", () => {
    expect(calcularNivelIA(0, [{ retoId: "borrado", estado: "aprobada", creadaEn: t("2026-12-01T00:00:00Z") }], nivelDe).ganado).toBe(0);
    const muchos = Array.from({ length: 30 }, (_, i) => ({ retoId: `x${i}`, estado: "aprobada" as const, creadaEn: t("2026-12-01T00:00:00Z") }));
    expect(calcularNivelIA(300, muchos, () => 3).total).toBe(1000);
  });

  it("con quiz, el quiz pesa la mitad del factor de calidad", () => {
    expect(factorCalidad({ estado: "aprobada" })).toBe(1);
    expect(factorCalidad({ estado: "aprobada", quiz: 1 })).toBe(1);
    expect(factorCalidad({ estado: "aprobada", quiz: 0 })).toBe(0.75);
    expect(factorCalidad({ estado: "ajuste_pedido", quiz: 0 })).toBe(0.5);
  });
});

describe("I37 · Compromiso (4 semanas) y tiempo: separados del Nivel IA", () => {
  const ahora = t("2026-12-29T15:00:00Z");

  it("días activos (40) + retos (40) + sesiones (20), con tope en cada meta", () => {
    const eventos: Date[] = [];
    for (let d = 0; d < 20; d++) for (let s = 0; s < 2; s++) eventos.push(new Date(ahora.getTime() - d * 86_400_000 - s * 3 * 3_600_000));
    const entregas = ["a", "b", "c", "d", "e"].map((retoId, i) => ({ retoId, creadaEn: new Date(ahora.getTime() - i * 86_400_000) }));
    expect(calcularCompromiso(eventos, entregas, ahora).total).toBe(100);
    expect(calcularCompromiso([], [], ahora)).toEqual({ total: 0, diasActivos: 0, retosEnVentana: 0, sesiones: 0 });
  });

  it("lo que pasó hace más de 28 días o después de `ahora` no cuenta", () => {
    const viejo = new Date(ahora.getTime() - 29 * 86_400_000);
    const futuro = new Date(ahora.getTime() + 60_000);
    const r = calcularCompromiso([viejo, futuro], [{ retoId: "a", creadaEn: viejo }], ahora);
    expect(r).toEqual({ total: 0, diasActivos: 0, retosEnVentana: 0, sesiones: 0 });
  });

  it("un reto entregado dos veces cuenta una vez en el ritmo", () => {
    const r = calcularCompromiso([], [{ retoId: "a", creadaEn: ahora }, { retoId: "a", creadaEn: min(ahora, -5) }], ahora);
    expect(r.retosEnVentana).toBe(1);
    expect(r.total).toBe(10); // 40 × 1/4
  });

  it("los días se cuentan en hora de Bogotá (D6)", () => {
    // 2:00 UTC del 17 = 21:00 del 16 en Bogotá.
    expect(diaBogota(t("2026-12-17T02:00:00Z"))).toBe("2026-12-16");
    expect(calcularCompromiso([t("2026-12-17T02:00:00Z"), t("2026-12-16T15:00:00Z")], [], t("2026-12-17T03:00:00Z")).diasActivos).toBe(1);
  });

  it("una sesión nueva empieza tras más de 30 minutos sin actividad", () => {
    const a = t("2026-12-16T10:00:00Z");
    expect(contarSesiones([])).toBe(0);
    expect(contarSesiones([a, min(a, 10), min(a, 40)])).toBe(1);
    expect(contarSesiones([a, min(a, 31)])).toBe(2);
    expect(contarSesiones([min(a, 31), a])).toBe(2); // sin depender del orden
  });

  it("el tiempo del reto suma pausas con tope de 30 min y se corta en la entrega", () => {
    const a = t("2026-12-16T10:00:00Z");
    expect(tiempoDelReto([a, min(a, 10), min(a, 100), min(a, 105)])).toBe(10 + 30 + 5);
    expect(tiempoDelReto([a, min(a, 10), min(a, 100)], min(a, 20))).toBe(10);
    expect(tiempoDelReto([a])).toBe(0);
  });

  it("alerta de tiempo: < 30 % muy rápido, > 200 % le costó", () => {
    expect(alertaTiempo(8, 30)).toBe("muy_rapido");
    expect(alertaTiempo(9, 30)).toBe("normal");
    expect(alertaTiempo(60, 30)).toBe("normal");
    expect(alertaTiempo(61, 30)).toBe("le_costo");
    expect(alertaTiempo(5, 0)).toBe("normal");
  });

  it("el tiempo y las sesiones nunca cambian el Nivel IA", () => {
    // calcularNivelIA no recibe eventos: misma entrada de entregas, mismo resultado, haya o no actividad.
    const e: EntregaPuntaje[] = [{ retoId: "r1", estado: "aprobada", creadaEn: t("2026-12-01T00:00:00Z") }];
    expect(calcularNivelIA(50, e, nivelDe).total).toBe(70);
  });
});

describe("Matriz y agregados", () => {
  it("cuadrante según nivel ≥ 300 y compromiso ≥ 50", () => {
    expect(cuadrante(300, 50)).toBe("avanzan");
    expect(cuadrante(300, 49)).toBe("saben_no_participan");
    expect(cuadrante(299, 50)).toBe("se_esfuerzan");
    expect(cuadrante(299, 49)).toBe("en_riesgo");
  });

  it("mediana", () => {
    expect(mediana([])).toBeNull();
    expect(mediana([3, 1, 2])).toBe(2);
    expect(mediana([1, 2, 3, 10])).toBe(3); // (2+3)/2 = 2,5 → 3
  });
});
