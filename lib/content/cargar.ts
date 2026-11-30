import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { parse as parseYaml } from "yaml";
import { glosarioSchema } from "./esquema.ts";
import { RECORRIDOS } from "./taxonomia.ts";
import type { ErrorContenido, Glosario, Reto } from "./tipos.ts";
import { validarReto } from "./validar.ts";

/**
 * Carga y valida todo el contenido desde disco (solo servidor / build / CLI).
 * `CONTENT_DIR` y `CONTENT_PUBLIC_DIR` permiten apuntar a otro árbol (los tests lo usan).
 */

export type ResultadoCarga = {
  retos: Reto[];
  glosario: Glosario;
  errores: ErrorContenido[];
  enlacesExternos: { url: string; archivo: string }[];
};

export function dirContenido(): string {
  return process.env.CONTENT_DIR ?? path.join(process.cwd(), "content");
}

export function dirPublic(): string {
  return process.env.CONTENT_PUBLIC_DIR ?? path.join(process.cwd(), "public");
}

export function cargarGlosario(dir = dirContenido()): { glosario: Glosario; errores: ErrorContenido[] } {
  const archivo = path.join(dir, "glosario.yml");
  if (!existsSync(archivo)) return { glosario: {}, errores: [] };
  try {
    const parsed = glosarioSchema.safeParse(parseYaml(readFileSync(archivo, "utf8")) ?? {});
    if (!parsed.success) {
      return {
        glosario: {},
        errores: parsed.error.issues.map((i) => ({
          archivo: "glosario.yml",
          tipo: "schema" as const,
          mensaje: `${i.path.join(".") || "(raíz)"}: ${i.message}`,
        })),
      };
    }
    return { glosario: parsed.data, errores: [] };
  } catch (e) {
    return {
      glosario: {},
      errores: [{ archivo: "glosario.yml", tipo: "schema", mensaje: `YAML inválido: ${(e as Error).message}` }],
    };
  }
}

export function cargarContenido(dir = dirContenido(), publico = dirPublic()): ResultadoCarga {
  const { glosario, errores } = cargarGlosario(dir);
  const dirRetos = path.join(dir, "retos");
  const archivos = existsSync(dirRetos)
    ? readdirSync(dirRetos).filter((f) => f.endsWith(".mdx")).sort()
    : [];

  const slugsRetos = new Set(
    archivos.map((f) => /^(?:[a-z]+(?:-[a-z]+)*)-\d{2,}-(.+)\.mdx$/.exec(f)?.[1]).filter((s): s is string => !!s),
  );
  const existeEnPublic = (ruta: string) => {
    const abs = path.join(/*turbopackIgnore: true*/ publico, ruta);
    // No salir de public/ con rutas raras.
    if (!abs.startsWith(publico + path.sep)) return false;
    return existsSync(/*turbopackIgnore: true*/ abs) && statSync(/*turbopackIgnore: true*/ abs).isFile();
  };

  const retos: Reto[] = [];
  const enlacesExternos: ResultadoCarga["enlacesExternos"] = [];
  for (const archivo of archivos) {
    const r = validarReto(archivo, readFileSync(path.join(dirRetos, archivo), "utf8"), {
      existeEnPublic,
      slugsRetos,
      glosario,
    });
    errores.push(...r.errores);
    for (const url of r.enlacesExternos) enlacesExternos.push({ url, archivo });
    if (r.reto) retos.push(r.reto);
  }

  // Reglas entre retos: ids únicos y un solo reto por (recorrido, orden).
  const porId = new Map<string, string>();
  const porPosicion = new Map<string, string>();
  retos.forEach((reto, i) => {
    const archivo = archivos.find((a) => a.includes(`-${reto.slug}.mdx`)) ?? `reto ${i + 1}`;
    const previoId = porId.get(reto.id);
    if (previoId) errores.push({ archivo, tipo: "schema", mensaje: `El id «${reto.id}» ya lo usa ${previoId}.` });
    porId.set(reto.id, archivo);
    const pos = `${reto.recorrido}:${reto.orden}`;
    const previoPos = porPosicion.get(pos);
    if (previoPos)
      errores.push({
        archivo,
        tipo: "schema",
        mensaje: `El orden ${reto.orden} del recorrido «${reto.recorrido}» ya lo usa ${previoPos}.`,
      });
    porPosicion.set(pos, archivo);
  });

  retos.sort(
    (a, b) =>
      RECORRIDOS.indexOf(a.recorrido) - RECORRIDOS.indexOf(b.recorrido) || a.orden - b.orden,
  );
  return { retos, glosario, errores, enlacesExternos };
}

export function formatearErrores(errores: ErrorContenido[]): string {
  return errores.map((e) => `  - ${e.archivo} [${e.tipo === "link" ? "I9" : "I8"}] ${e.mensaje}`).join("\n");
}
