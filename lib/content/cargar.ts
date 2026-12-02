import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { parse as parseYaml } from "yaml";
import { modoDemoActivo } from "../auth/entorno.ts";
import { RUTA_ATAJOS, glosarioSchema, planSchema, rutasSchema } from "./esquema.ts";
import { RECORRIDOS } from "./taxonomia.ts";
import type { Atajo, AvisoContenido, ErrorContenido, Glosario, Plan, Reto, Ruta } from "./tipos.ts";
import { validarAtajo, validarReto } from "./validar.ts";

/**
 * Carga y valida todo el contenido desde disco (solo servidor / build / CLI).
 * `CONTENT_DIR` y `CONTENT_PUBLIC_DIR` permiten apuntar a otro árbol (los tests lo usan).
 */

export type ResultadoCarga = {
  retos: Reto[];
  atajos: Atajo[];
  rutas: Ruta[];
  /** Ideas y rutas planeadas (`content/plan.yml`). Vacío si el archivo no existe. */
  plan: Plan;
  glosario: Glosario;
  errores: ErrorContenido[];
  /** No frenan el build: `content:check` los muestra (media que falta, `verificado` viejo…). */
  avisos: AvisoContenido[];
  enlacesExternos: { url: string; archivo: string }[];
};

export function dirContenido(): string {
  return process.env.CONTENT_DIR ?? path.join(process.cwd(), "content");
}

export function dirPublic(): string {
  return process.env.CONTENT_PUBLIC_DIR ?? path.join(process.cwd(), "public");
}

/**
 * Solo para pruebas y demo (`CONTENIDO_PENDIENTE_ABIERTO=1`): un reto `verificado: pendiente` se abre
 * como si estuviera publicado. En producción (`NODE_ENV=production`) se ignora siempre: contenido
 * sin probar en la cuenta real nunca se publica.
 */
export function pendientesAbiertos(): boolean {
  // Excepción: la imagen de demo (MODO_DEMO=1, leído en runtime) muestra los retos pendientes.
  return (
    process.env.CONTENIDO_PENDIENTE_ABIERTO === "1" && (process.env.NODE_ENV !== "production" || modoDemoActivo())
  );
}

function leerYaml<T>(
  archivo: string,
  nombre: string,
  validar: (crudo: unknown) => { ok: true; datos: T } | { ok: false; errores: string[] },
  vacio: T,
): { datos: T; errores: ErrorContenido[] } {
  if (!existsSync(archivo)) return { datos: vacio, errores: [] };
  try {
    const r = validar(parseYaml(readFileSync(archivo, "utf8")) ?? {});
    if (!r.ok) {
      return { datos: vacio, errores: r.errores.map((mensaje) => ({ archivo: nombre, tipo: "schema" as const, mensaje })) };
    }
    return { datos: r.datos, errores: [] };
  } catch (e) {
    return { datos: vacio, errores: [{ archivo: nombre, tipo: "schema", mensaje: `YAML inválido: ${(e as Error).message}` }] };
  }
}

export function cargarGlosario(dir = dirContenido()): { glosario: Glosario; errores: ErrorContenido[] } {
  const r = leerYaml<Glosario>(
    path.join(dir, "glosario.yml"),
    "glosario.yml",
    (crudo) => {
      const p = glosarioSchema.safeParse(crudo);
      return p.success
        ? { ok: true, datos: p.data }
        : { ok: false, errores: p.error.issues.map((i) => `${i.path.join(".") || "(raíz)"}: ${i.message}`) };
    },
    {},
  );
  return { glosario: r.datos, errores: r.errores };
}

/** `content/rutas.yml` (D12), en el orden en que están escritas. */
export function cargarRutas(dir = dirContenido()): { rutas: Ruta[]; errores: ErrorContenido[] } {
  const r = leerYaml<Ruta[]>(
    path.join(dir, "rutas.yml"),
    "rutas.yml",
    (crudo) => {
      const p = rutasSchema.safeParse(crudo);
      return p.success
        ? {
            ok: true,
            datos: Object.entries(p.data).map(([id, v]) => ({
              id,
              titulo: v.titulo,
              descripcion: v.descripcion,
              paraQuien: v.para_quien,
              areas: v.areas,
            })),
          }
        : { ok: false, errores: p.error.issues.map((i) => `${i.path.join(".") || "(raíz)"}: ${i.message}`) };
    },
    [],
  );
  return { rutas: r.datos, errores: r.errores };
}

/** `content/plan.yml`: ideas y rutas por desarrollar. Las reglas entre archivos van en `cargarContenido`. */
export function cargarPlan(dir = dirContenido()): { plan: Plan; errores: ErrorContenido[] } {
  const vacio: Plan = { rutasPlaneadas: [], ideas: [] };
  const r = leerYaml<Plan>(
    path.join(dir, "plan.yml"),
    "plan.yml",
    (crudo) => {
      const p = planSchema.safeParse(crudo);
      return p.success
        ? {
            ok: true,
            datos: {
              rutasPlaneadas: Object.entries(p.data.rutas_planeadas).map(([id, v]) => ({
                id,
                titulo: v.titulo,
                paraQuien: v.para_quien,
                areas: v.areas,
              })),
              ideas: p.data.ideas,
            },
          }
        : { ok: false, errores: p.error.issues.map((i) => `${i.path.join(".") || "(raíz)"}: ${i.message}`) };
    },
    vacio,
  );
  return { plan: r.datos, errores: r.errores };
}

export function cargarContenido(dir = dirContenido(), publico = dirPublic()): ResultadoCarga {
  const { glosario, errores } = cargarGlosario(dir);
  const { rutas, errores: erroresRutas } = cargarRutas(dir);
  errores.push(...erroresRutas);
  const { plan, errores: erroresPlan } = cargarPlan(dir);
  errores.push(...erroresPlan);
  const avisos: AvisoContenido[] = [];
  const dirRetos = path.join(dir, "retos");
  const archivos = existsSync(dirRetos)
    ? readdirSync(dirRetos).filter((f) => f.endsWith(".mdx")).sort()
    : [];
  const dirAtajos = path.join(dir, "atajos");
  const archivosAtajos = existsSync(dirAtajos)
    ? readdirSync(dirAtajos).filter((f) => f.endsWith(".mdx")).sort()
    : [];

  const slugsRetos = new Set(
    archivos
      .map((f) => /^(?:tronco-comun|ruta-.+?)-\d{2,}-(.+)\.mdx$/.exec(f)?.[1])
      .filter((s): s is string => !!s),
  );
  const existeEnPublic = (ruta: string) => {
    const abs = path.join(/*turbopackIgnore: true*/ publico, ruta);
    // No salir de public/ con rutas raras.
    if (!abs.startsWith(publico + path.sep)) return false;
    return existsSync(/*turbopackIgnore: true*/ abs) && statSync(/*turbopackIgnore: true*/ abs).isFile();
  };
  const ctx = {
    existeEnPublic,
    slugsRetos,
    glosario,
    rutas: new Set(rutas.map((r) => r.id)),
    pendientesAbiertos: pendientesAbiertos(),
  };

  const retos: Reto[] = [];
  const enlacesExternos: ResultadoCarga["enlacesExternos"] = [];
  for (const archivo of archivos) {
    const r = validarReto(archivo, readFileSync(path.join(dirRetos, archivo), "utf8"), ctx);
    errores.push(...r.errores);
    avisos.push(...r.avisos);
    for (const url of r.enlacesExternos) enlacesExternos.push({ url, archivo });
    if (r.reto) retos.push(r.reto);
  }
  const atajos: Atajo[] = [];
  for (const archivo of archivosAtajos) {
    const r = validarAtajo(archivo, readFileSync(path.join(dirAtajos, archivo), "utf8"), ctx);
    errores.push(...r.errores);
    avisos.push(...r.avisos);
    for (const url of r.enlacesExternos) enlacesExternos.push({ url, archivo: `atajos/${archivo}` });
    if (r.atajo) atajos.push(r.atajo);
  }

  // Reglas entre retos: ids únicos (retos y atajos) y un solo reto por (recorrido o ruta, orden).
  const porId = new Map<string, string>();
  const porPosicion = new Map<string, string>();
  const archivoDe = (slug: string) => archivos.find((a) => a.endsWith(`-${slug}.mdx`)) ?? slug;
  for (const reto of retos) {
    const archivo = archivoDe(reto.slug);
    const previoId = porId.get(reto.id);
    if (previoId) errores.push({ archivo, tipo: "schema", mensaje: `El id «${reto.id}» ya lo usa ${previoId}.` });
    porId.set(reto.id, archivo);
    const grupo = reto.ruta ? `ruta «${reto.ruta}»` : `recorrido «${reto.recorrido}»`;
    const pos = `${reto.recorrido}:${reto.ruta ?? ""}:${reto.orden}`;
    const previoPos = porPosicion.get(pos);
    if (previoPos) {
      errores.push({ archivo, tipo: "schema", mensaje: `El orden ${reto.orden} de la ${grupo} ya lo usa ${previoPos}.` });
    }
    porPosicion.set(pos, archivo);
  }
  for (const atajo of atajos) {
    const previo = porId.get(atajo.id);
    if (previo) errores.push({ archivo: `atajos/${atajo.slug}.mdx`, tipo: "schema", mensaje: `El id «${atajo.id}» ya lo usa ${previo}.` });
    porId.set(atajo.id, `atajos/${atajo.slug}.mdx`);
  }

  // plan.yml contra el resto: rutas que existen o están planeadas, ids sin repetir y una idea que ya es reto.
  const rutasReales = new Set(rutas.map((r) => r.id));
  const rutasPlaneadas = new Set(plan.rutasPlaneadas.map((r) => r.id));
  for (const id of rutasPlaneadas) {
    if (rutasReales.has(id)) {
      errores.push({ archivo: "plan.yml", tipo: "schema", mensaje: `La ruta planeada «${id}» ya existe en rutas.yml: quítala de rutas_planeadas.` });
    }
  }
  const idsIdeas = new Set<string>();
  for (const idea of plan.ideas) {
    if (idsIdeas.has(idea.id)) {
      errores.push({ archivo: "plan.yml", tipo: "schema", mensaje: `El id de idea «${idea.id}» está repetido.` });
    }
    idsIdeas.add(idea.id);
    if (idea.ruta !== RUTA_ATAJOS && !rutasReales.has(idea.ruta) && !rutasPlaneadas.has(idea.ruta)) {
      errores.push({
        archivo: "plan.yml",
        tipo: "schema",
        mensaje: `La idea «${idea.id}» usa la ruta «${idea.ruta}», que no está en rutas.yml ni en rutas_planeadas (ni es «atajos»).`,
      });
    }
    if (porId.has(idea.id)) {
      avisos.push({
        archivo: "plan.yml",
        mensaje: `la idea «${idea.id}» ya existe como reto (${porId.get(idea.id)}): cuando esté verificado puedes quitarla de plan.yml.`,
      });
    }
  }

  const ordenRuta = (id?: string) => (id ? rutas.findIndex((r) => r.id === id) : -1);
  retos.sort(
    (a, b) =>
      RECORRIDOS.indexOf(a.recorrido) - RECORRIDOS.indexOf(b.recorrido) ||
      ordenRuta(a.ruta) - ordenRuta(b.ruta) ||
      a.orden - b.orden,
  );
  return { retos, atajos, rutas, plan, glosario, errores, avisos, enlacesExternos };
}

export function formatearErrores(errores: ErrorContenido[]): string {
  return errores.map((e) => `  - ${e.archivo} [${e.tipo === "link" ? "I9" : "I8"}] ${e.mensaje}`).join("\n");
}

export function formatearAvisos(avisos: AvisoContenido[]): string {
  return avisos.map((a) => `  - ${a.archivo} ${a.mensaje}`).join("\n");
}
