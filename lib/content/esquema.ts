import { z } from "zod";
import {
  AREAS,
  CATEGORIAS,
  IDIOMAS,
  NIVELES,
  RECORRIDOS,
  TIPOS_RECURSO,
} from "./taxonomia.ts";

/**
 * Schema Zod del frontmatter (docs/retos-contenido.md §3). Los valores válidos salen de
 * `taxonomia.ts`, que es la única fuente. `.strict()`: un campo mal escrito falla.
 */

const KEBAB = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const idKebab = z.string().regex(KEBAB, "debe estar en minúsculas, con guiones (kebab-case)");

/** URL https/http válida o ruta interna que empieza con `/`. La existencia se valida aparte. */
export function esUrlOrutaValida(valor: string): boolean {
  if (valor.startsWith("/")) return !valor.startsWith("//") && !valor.includes("..");
  try {
    const u = new URL(valor);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

const textoNoVacio = z.string().trim().min(1, "no puede estar vacío");

export const recursoSchema = z
  .object({
    titulo: textoNoVacio,
    tipo: z.enum(TIPOS_RECURSO),
    url: z.string().refine(esUrlOrutaValida, "debe ser una URL https válida o una ruta que empiece con /"),
    idioma: z.enum(IDIOMAS).optional(),
    duracion_min: z.number().int().positive().optional(),
  })
  .strict();

export const frontmatterSchema = z
  .object({
    id: idKebab,
    titulo: textoNoVacio,
    resumen: textoNoVacio,
    para_que_sirve: textoNoVacio,
    categoria: z.enum(CATEGORIAS),
    nivel: z.literal([...NIVELES]),
    areas: z
      .array(z.enum(["todas", ...AREAS]))
      .min(1, "indica `todas` o al menos un área")
      .refine((a) => !a.includes("todas") || a.length === 1, "`todas` no se mezcla con otras áreas"),
    recorrido: z.enum(RECORRIDOS),
    orden: z.number().int().positive(),
    duracion_min: z.number().int().min(30, "mínimo 30 min").max(60, "máximo 60 min"),
    herramientas: z.array(textoNoVacio).min(1),
    version: z.number().int().positive(),
    estado: z.enum(["publicado", "borrador"]).default("publicado"),
    antes_de_empezar: z
      .array(textoNoVacio)
      .min(1, "debe tener al menos 1 ítem")
      .max(4, "debe tener como máximo 4 ítems"),
    entrega: z
      .object({
        instruccion: textoNoVacio,
        tipo: z.enum(["imagen", "link", "texto"]),
      })
      .strict(),
    recursos: z.array(recursoSchema).default([]),
  })
  .strict();

export type Frontmatter = z.infer<typeof frontmatterSchema>;

/** Glosario (`content/glosario.yml`): clave kebab → término con explicación corta y larga. */
export const glosarioSchema = z.record(
  idKebab,
  z
    .object({
      termino: textoNoVacio,
      corta: textoNoVacio,
      larga: textoNoVacio,
    })
    .strict(),
);
