import { readFileSync, readdirSync, existsSync } from "node:fs";
import path from "node:path";
import { dirContenido } from "../content/cargar.ts";
import { getRetos, getRutas } from "../content/retos.ts";

export type FilaRetoAdmin = {
  slug: string;
  titulo: string;
  grupo: string;
  orden: number;
  nivel: number;
  duracionMin: number;
  verificado: string;
  pasos: number;
  caminos: string[];
  /** Comentarios `VERIFICAR` que quedan en el MDX: lo que falta confirmar en una cuenta real. */
  porVerificar: number;
  archivo: string;
};

/** Cuenta los `VERIFICAR` de cada archivo de reto (la verdad vive en el MDX, no en la base). */
function contarVerificar(): Map<string, { archivo: string; n: number }> {
  const dir = path.join(dirContenido(), "retos");
  const res = new Map<string, { archivo: string; n: number }>();
  if (!existsSync(dir)) return res;
  for (const archivo of readdirSync(dir).filter((a) => a.endsWith(".mdx"))) {
    const texto = readFileSync(path.join(dir, archivo), "utf8");
    const slug = archivo.replace(/\.mdx$/, "").replace(/^(tronco-comun|ruta-[a-z0-9-]+?)-\d+-/, "");
    res.set(slug, { archivo, n: (texto.match(/VERIFICAR/g) ?? []).length });
  }
  return res;
}

/** Todos los retos para la revisión interna del superadmin, en el orden del catálogo. */
export function listarRetosAdmin(): FilaRetoAdmin[] {
  const rutas = getRutas();
  const titulos = new Map(rutas.map((r) => [r.id, r.titulo]));
  const orden = new Map(rutas.map((r, i) => [r.id, i + 1]));
  const verificar = contarVerificar();
  return getRetos()
    .map((r) => {
      const v = verificar.get(r.slug);
      return {
        slug: r.slug,
        titulo: r.titulo,
        grupo: r.recorrido === "ruta" ? (titulos.get(r.ruta ?? "") ?? r.ruta ?? "Ruta") : "Tronco común",
        orden: r.orden,
        nivel: r.nivel,
        duracionMin: r.duracionMin,
        verificado: r.verificado,
        pasos: r.pasos.length,
        caminos: r.caminos.map((c) => c.id),
        porVerificar: v?.n ?? 0,
        archivo: v?.archivo ?? `${r.slug}.mdx`,
        _g: r.recorrido === "ruta" ? (orden.get(r.ruta ?? "") ?? 99) : 0,
      };
    })
    .sort((a, b) => a._g - b._g || a.orden - b.orden)
    .map((fila) => {
      const { _g: ignorado, ...resto } = fila;
      void ignorado;
      return resto;
    });
}
