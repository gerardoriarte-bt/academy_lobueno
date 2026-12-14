import { getAtajos, getPlan, getRutas } from "../content/retos.ts";
import { retosVigentes } from "../verificacion/index.ts";
import {
  armarChecklist,
  construirMatriz,
  coberturaPorArea,
  resumirPlan,
  type CoberturaArea,
  type FilaPlan,
  type ItemChecklist,
  type ResumenPlan,
  type RetoPlan,
} from "./plan-calculo.ts";
import { listarRetosAdmin } from "./retos.ts";

export type VistaPlan = {
  resumen: ResumenPlan;
  matriz: FilaPlan[];
  cobertura: CoberturaArea[];
  checklist: ItemChecklist[];
};

/** Junta el contenido real (`content/`) con `content/plan.yml` y calcula las cuatro vistas de `/admin/plan`. */
export async function vistaPlan(): Promise<VistaPlan> {
  const plan = getPlan();
  const rutas = getRutas();
  const porVerificar = new Map((await listarRetosAdmin()).map((f) => [f.slug, f.porVerificar]));
  const retosReales = await retosVigentes(); // I28: el estado vigente, con lo verificado en la plataforma
  const retos: RetoPlan[] = retosReales.map((r) => ({
    id: r.id,
    slug: r.slug,
    titulo: r.titulo,
    nivel: r.nivel,
    areas: r.areas,
    recorrido: r.recorrido,
    ...(r.ruta ? { ruta: r.ruta } : {}),
    orden: r.orden,
    verificado: r.verificado,
    porVerificar: porVerificar.get(r.slug) ?? 0,
  }));
  const atajos = getAtajos().map((a) => ({ id: a.id, titulo: a.titulo, verificado: a.verificado }));
  const rutasPlan = rutas.map((r) => ({ id: r.id, titulo: r.titulo, areas: r.areas }));

  const matriz = construirMatriz({ retos, rutas: rutasPlan, planeadas: plan.rutasPlaneadas, atajos, ideas: plan.ideas });
  return {
    resumen: resumirPlan({
      retos: retosReales.map((r) => ({ id: r.id, verificado: r.verificado, estado: r.estado })),
      atajos,
      ideas: plan.ideas,
    }),
    matriz,
    cobertura: coberturaPorArea({ retos, rutas: rutasPlan, planeadas: plan.rutasPlaneadas }),
    checklist: armarChecklist({ ideas: plan.ideas, retos, atajos, filas: matriz }),
  };
}
