import { z } from "zod";
import {
  AREAS,
  CAMINOS,
  CAMINOS_OBLIGATORIOS,
  CATEGORIAS,
  EQUIPOS,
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

const fechaReal = (v: string) => {
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v);
};

/** `pendiente` = «Próximamente»: no se abre. Una fecha = se probó en la cuenta real ese día (I8). */
export const verificadoSchema = z.union([
  z.literal("pendiente"),
  z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "usa AAAA-MM-DD o `pendiente`").refine(fechaReal, "la fecha no existe"),
]);

const urlSchema = z
  .string()
  .refine(esUrlOrutaValida, "debe ser una URL https válida o una ruta que empiece con /");

/** Material: lo imprescindible para HACER el reto. Siempre dice para qué se usa. */
export const materialSchema = z
  .object({
    titulo: textoNoVacio,
    tipo: z.enum(TIPOS_RECURSO),
    url: urlSchema,
    para_que: textoNoVacio,
    idioma: z.enum(IDIOMAS).optional(),
    duracion_min: z.number().int().positive().optional(),
    requiere_codigo: z.boolean().optional(),
  })
  .strict();

/** Lectura opcional (`para_aprender_mas`). */
export const lecturaSchema = z
  .object({
    titulo: textoNoVacio,
    tipo: z.enum(TIPOS_RECURSO),
    url: urlSchema,
    idioma: z.enum(IDIOMAS).optional(),
    duracion_min: z.number().int().positive().optional(),
    requiere_codigo: z.boolean().optional(),
  })
  .strict();

export const aplicacionSchema = z.object({ area: z.enum(AREAS), ejemplo: textoNoVacio }).strict();

export const caminoSchema = z
  .object({
    id: z.enum(CAMINOS),
    titulo: textoNoVacio,
    requisitos: z.array(textoNoVacio).default([]),
  })
  .strict();

const areasSchema = z
  .array(z.enum(["todas", ...AREAS]))
  .min(1, "indica `todas` o al menos un área")
  .refine((a) => !a.includes("todas") || a.length === 1, "`todas` no se mezcla con otras áreas");

const categoriasSchema = z
  .array(z.enum(CATEGORIAS))
  .min(1, "indica de 1 a 3 categorías")
  .max(3, "máximo 3 categorías")
  .refine((c) => new Set(c).size === c.length, "no repitas categorías");

/** Tope técnico de duración; sobre 60 min `content:check` solo avisa (guía §3). */
export const DURACION_MAX_RETO = 90;
export const DURACION_RECOMENDADA_MAX = 60;

const comunes = {
  id: idKebab,
  titulo: textoNoVacio,
  resumen: textoNoVacio,
  para_que_sirve: textoNoVacio,
  /** La teoría del reto: el concepto detrás y por qué funciona (entrega 2026-12-08e). */
  idea_clave: z
    .string()
    .trim()
    .min(150, "la idea clave tiene al menos 150 caracteres")
    .max(700, "la idea clave tiene como máximo 700 caracteres")
    .optional(),
  categorias: categoriasSchema,
  areas: areasSchema,
  herramientas: z.array(textoNoVacio).min(1),
  version: z.number().int().positive(),
  verificado: verificadoSchema,
  aplicaciones: z.array(aplicacionSchema).default([]),
  materiales: z.array(materialSchema).default([]),
  para_aprender_mas: z.array(lecturaSchema).default([]),
};

const itemsConCodigo = (m: { materiales: { requiere_codigo?: boolean }[]; para_aprender_mas: { requiere_codigo?: boolean }[] }) =>
  [...m.materiales, ...m.para_aprender_mas].some((x) => x.requiere_codigo === true);

export const retoSchema = z
  .object({
    ...comunes,
    tipo: z.literal("reto"),
    nivel: z.literal([...NIVELES]),
    recorrido: z.enum(RECORRIDOS),
    ruta: idKebab.optional(),
    orden: z.number().int().positive(),
    bloquea: z.boolean().optional(),
    requiere_equipo: z.enum(EQUIPOS).optional(),
    duracion_min: z
      .number()
      .int()
      .min(30, "mínimo 30 min")
      .max(DURACION_MAX_RETO, `máximo ${DURACION_MAX_RETO} min`),
    caminos: z.array(caminoSchema).optional(),
    antes_de_empezar: z
      .array(textoNoVacio)
      .min(1, "debe tener al menos 1 ítem")
      .max(4, "debe tener como máximo 4 ítems"),
    entrega: z
      .object({
        instruccion: textoNoVacio,
        tipo: z.enum(["imagen", "link", "texto"]),
        pregunta: z.object({ texto: textoNoVacio, tipo: z.enum(["numero", "texto"]) }).strict().optional(),
      })
      .strict(),
  })
  .strict()
  .superRefine((r, ctx) => {
    const fallo = (path: (string | number)[], message: string) => ctx.addIssue({ code: "custom", path, message });

    if (r.recorrido === "ruta" && !r.ruta) fallo(["ruta"], "un reto de una ruta necesita `ruta: <id de content/rutas.yml>`");
    if (r.recorrido === "tronco-comun" && r.ruta) fallo(["ruta"], "el tronco común no lleva `ruta`");

    // D13: nivel 2 y 3 con al menos google y claude. Nivel 1: caminos opcionales (dueño, 2026-12-16),
    // pero si los tiene, también google y claude («Configura tu asistente»).
    const ids = (r.caminos ?? []).map((c) => c.id);
    if (new Set(ids).size !== ids.length) fallo(["caminos"], "un camino está repetido");
    if (r.nivel >= 2 || ids.length > 0) {
      for (const obligatorio of CAMINOS_OBLIGATORIOS) {
        if (!ids.includes(obligatorio)) fallo(["caminos"], `el nivel ${r.nivel} necesita el camino «${obligatorio}» (D13)`);
      }
    }

    // El área solo se pide cuando el reto es para todas: ahí hay que mostrar ejemplos de cada una.
    const porArea = new Map<string, number>();
    for (const a of r.aplicaciones) porArea.set(a.area, (porArea.get(a.area) ?? 0) + 1);
    for (const [area, n] of porArea) {
      if (n > 3) fallo(["aplicaciones"], `máximo 3 ejemplos por área («${area}» tiene ${n})`);
    }
    if (r.areas.includes("todas")) {
      for (const area of AREAS) {
        if (!porArea.has(area)) fallo(["aplicaciones"], `con areas: [todas] falta al menos un ejemplo para «${area}»`);
      }
    }

    // Nivel 1 y 2: nada de código ni API keys.
    if (r.nivel <= 2 && itemsConCodigo(r)) {
      fallo(["materiales"], "un reto de nivel 1 o 2 no puede tener materiales ni lecturas con `requiere_codigo: true`");
    }
  });

export type FrontmatterReto = z.infer<typeof retoSchema>;

/** Atajo (`content/atajos/`): siempre abierto, 5 a 15 min, 2 a 4 pasos. Sin UI todavía (TODO S2b). */
export const atajoSchema = z
  .object({
    ...comunes,
    tipo: z.literal("atajo"),
    duracion_min: z.number().int().min(5, "mínimo 5 min").max(15, "máximo 15 min"),
  })
  .strict()
  .superRefine((a, ctx) => {
    if (itemsConCodigo(a)) {
      ctx.addIssue({ code: "custom", path: ["materiales"], message: "un atajo no puede requerir código" });
    }
  });

export type FrontmatterAtajo = z.infer<typeof atajoSchema>;

/** `content/rutas.yml` (D12): cada ruta se define una vez. */
export const rutasSchema = z.record(
  idKebab,
  z
    .object({
      titulo: textoNoVacio,
      descripcion: textoNoVacio,
      para_quien: textoNoVacio,
      areas: z.array(z.enum(AREAS)).default([]),
    })
    .strict(),
);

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

/**
 * `content/plan.yml`: lo que falta desarrollar (docs/mapa-de-retos.md §6). Ideas y rutas planeadas;
 * nada de esto se publica en el catálogo ni en `/mapa`. `ruta: atajos` es el tipo «atajo»: no tiene nivel.
 */
export const RUTA_ATAJOS = "atajos";
export const ESTADOS_IDEA = ["idea", "en-escritura"] as const;
export type EstadoIdea = (typeof ESTADOS_IDEA)[number];

export const planSchema = z
  .object({
    rutas_planeadas: z
      .record(
        idKebab,
        z
          .object({
            titulo: textoNoVacio,
            para_quien: textoNoVacio,
            areas: z.array(z.enum(AREAS)).default([]),
          })
          .strict(),
      )
      .default({}),
    ideas: z
      .array(
        z
          .object({
            id: idKebab,
            titulo: textoNoVacio,
            ruta: z.union([z.literal(RUTA_ATAJOS), idKebab]),
            nivel: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
            areas: z.array(z.enum([...AREAS, "todas"])).min(1, "al menos un área (o `todas`)"),
            estado: z.enum(ESTADOS_IDEA),
            prioridad: z.number().int().min(1).max(5),
            nota: textoNoVacio.optional(),
          })
          .strict()
          .superRefine((i, ctx) => {
            if (i.ruta === RUTA_ATAJOS && i.nivel !== undefined) {
              ctx.addIssue({ code: "custom", path: ["nivel"], message: "un atajo no tiene nivel" });
            }
            if (i.ruta !== RUTA_ATAJOS && i.nivel === undefined) {
              ctx.addIssue({ code: "custom", path: ["nivel"], message: "falta el nivel (1, 2 o 3)" });
            }
          }),
      )
      .default([]),
  })
  .strict();
