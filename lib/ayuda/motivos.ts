/** Motivos de «Me trabé» (docs/admin-metricas.md §5). Módulo puro: lo usan el cliente, el servidor y la base. */
export const MOTIVOS_ME_TRABE = ["no-encuentro-boton", "aparece-error", "no-entiendo", "otro"] as const;
export type MotivoMeTrabe = (typeof MOTIVOS_ME_TRABE)[number];

export const MOTIVO_LABEL: Record<MotivoMeTrabe, string> = {
  "no-encuentro-boton": "No encuentro el botón",
  "aparece-error": "Me aparece un error",
  "no-entiendo": "No entiendo qué hacer",
  otro: "Otro",
};

export const MAX_TEXTO_ME_TRABE = 500;
