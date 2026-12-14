import { z } from "zod";
import { AREAS, type Area } from "../content/taxonomia.ts";

/** Lo que escribe el superadmin en Admin · Avisos (I33). El destino es «todos» o un área de la nivelación (D8). */
export const esquemaAviso = z.object({
  titulo: z.string().trim().min(1, "Escribe un título.").max(120, "El título puede tener hasta 120 caracteres."),
  texto: z.string().trim().min(1, "Escribe el texto del aviso.").max(1000, "El texto puede tener hasta 1000 caracteres."),
  retoSlug: z
    .string()
    .trim()
    .max(200)
    .optional()
    .transform((v) => (v ? v : null)),
  destino: z.union([z.literal("todos"), z.enum(AREAS)]),
});

export type DatosAviso = z.infer<typeof esquemaAviso>;
export const areaDeDestino = (destino: "todos" | Area): Area | null => (destino === "todos" ? null : destino);
