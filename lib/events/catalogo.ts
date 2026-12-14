/** Catálogo de eventos (docs/admin-metricas.md §4). Un tipo fuera de esta lista no compila. */
export const TIPOS_DE_EVENTO = [
  "login",
  "nivelacion_completada",
  "catalogo_filtrado",
  "reto_abierto",
  "paso_abierto",
  "paso_completado",
  "paso_desmarcado",
  "recurso_abierto",
  "ayuda_abierta",
  "me_trabe",
  "entrega_enviada",
  "entrega_revisada",
  "desbloqueo_manual",
  "reto_desbloqueado",
  "camino_elegido",
  "feedback_enviado",
  "uso_real_respondido",
  "reto_verificado",
  "reto_verificacion_retirada",
  "aviso_creado",
  "aviso_archivado",
  "aviso_leido",
] as const;

export type TipoDeEvento = (typeof TIPOS_DE_EVENTO)[number];

export function esTipoDeEvento(valor: string): valor is TipoDeEvento {
  return (TIPOS_DE_EVENTO as readonly string[]).includes(valor);
}
