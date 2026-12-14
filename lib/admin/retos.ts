import { readFileSync, readdirSync, existsSync } from "node:fs";
import path from "node:path";
import { dirContenido } from "../content/cargar.ts";
import { getDb, type Db } from "../../db/index.ts";
import { revisionItemsReto } from "../../db/schema.ts";
import { getRutas } from "../content/retos.ts";
import { claveDeItem, esEstadoRevision, retosVigentes, verificacionesVigentes, type EstadoRevision } from "../verificacion/index.ts";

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
  /** El detalle de cada `VERIFICAR`: dónde está (paso o «General») y qué hay que confirmar. */
  itemsVerificar: ItemRevisable[];
  archivo: string;
  /** Versión del reto en el MDX ahora. */
  version: number;
  /**
   * D18: verificado en la plataforma (su última acción es «verificar»): fecha ISO y versión que se verificó.
   * Solo aplica a un reto con `verificado: pendiente` en el MDX.
   */
  verificacionPlataforma: { fecha: string; version: number } | null;
  /** I31: la versión del MDX es mayor que la verificada en la plataforma (el reto sigue publicado). */
  cambioDesdeVerificacion: boolean;
  /** La nota general que dejó quien verificó en la plataforma (solo la ve el superadmin). */
  notaGeneral: string | null;
};

export type ItemVerificar = { donde: string; texto: string };
/** Un punto de «Qué verificar» con su clave (sale del texto, I31) y su revisión, si la hay. */
export type ItemRevisable = ItemVerificar & { clave: string; revision: { estado: EstadoRevision; nota: string | null } | null };

/**
 * Lista de lo que falta confirmar en un reto, leída del MDX: comentarios `{/* VERIFICAR … *\/}` del cuerpo
 * y `# VERIFICAR …` del frontmatter. `donde` es el título del paso que lo contiene, o «General».
 */
export function extraerVerificar(texto: string): ItemVerificar[] {
  const items: ItemVerificar[] = [];
  const fin = texto.indexOf("\n---", 4);
  const frontmatter = fin > 0 ? texto.slice(0, fin) : "";
  for (const m of frontmatter.matchAll(/#\s*VERIFICAR[:\s]*([^\n]*)/g)) {
    items.push({ donde: "Datos del reto", texto: limpiar(m[1]) });
  }
  const cuerpo = fin > 0 ? texto.slice(fin) : texto;
  for (const m of cuerpo.matchAll(/\{\/\*\s*VERIFICAR[:\s]*([\s\S]*?)\*\/\}/g)) {
    const antes = cuerpo.slice(0, m.index);
    const abierto = antes.lastIndexOf("<Paso ") > antes.lastIndexOf("</Paso>");
    const titulo = abierto ? /<Paso [^>]*titulo="([^"]*)"/.exec(antes.slice(antes.lastIndexOf("<Paso ")))?.[1] : undefined;
    items.push({ donde: titulo ?? "General", texto: limpiar(m[1]) });
  }
  return items;
}

const limpiar = (t: string) => t.replace(/\s+/g, " ").trim().replace(/^al grabar( los videos)?:\s*/i, "");

/** Cuenta los `VERIFICAR` de cada archivo de reto (la verdad vive en el MDX, no en la base). */
function contarVerificar(): Map<string, { archivo: string; items: ItemVerificar[] }> {
  const dir = path.join(dirContenido(), "retos");
  const res = new Map<string, { archivo: string; items: ItemVerificar[] }>();
  if (!existsSync(dir)) return res;
  for (const archivo of readdirSync(dir).filter((a) => a.endsWith(".mdx"))) {
    const texto = readFileSync(path.join(dir, archivo), "utf8");
    const slug = archivo.replace(/\.mdx$/, "").replace(/^(tronco-comun|ruta-[a-z0-9-]+?)-\d+-/, "");
    res.set(slug, { archivo, items: extraerVerificar(texto) });
  }
  return res;
}

/** Todos los retos para la revisión interna del superadmin, en el orden del catálogo. */
export async function listarRetosAdmin(db: Db = getDb()): Promise<FilaRetoAdmin[]> {
  const rutas = getRutas();
  const titulos = new Map(rutas.map((r) => [r.id, r.titulo]));
  const orden = new Map(rutas.map((r, i) => [r.id, i + 1]));
  const verificar = contarVerificar();
  const revisiones = new Map<string, { estado: EstadoRevision; nota: string | null }>();
  for (const f of await db.select().from(revisionItemsReto)) {
    if (esEstadoRevision(f.estado)) revisiones.set(`${f.retoSlug}:${f.clave}`, { estado: f.estado, nota: f.nota });
  }
  const vigentes = await verificacionesVigentes(db);
  return (await retosVigentes(db))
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
        porVerificar: v?.items.length ?? 0,
        itemsVerificar: (v?.items ?? []).map((it) => {
          const clave = claveDeItem(it);
          return { ...it, clave, revision: revisiones.get(`${r.slug}:${clave}`) ?? null };
        }),
        version: r.version,
        verificacionPlataforma: r.verificacionPlataforma ?? null,
        notaGeneral: vigentes.get(r.slug)?.nota ?? null,
        cambioDesdeVerificacion: !!r.verificacionPlataforma && r.version > r.verificacionPlataforma.version,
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
