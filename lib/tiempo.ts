/** Zona horaria de toda la plataforma (D6). */
export const ZONA = "America/Bogota";

function diaBogota(fecha: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: ZONA, year: "numeric", month: "2-digit", day: "2-digit" }).format(fecha);
}

/** «Hoy», «Ayer» o «Hace N días», contando días calendario en Bogotá (D6). */
export function haceTexto(fecha: Date, ahora: Date = new Date()): string {
  const dias = Math.round((Date.parse(diaBogota(ahora)) - Date.parse(diaBogota(fecha))) / 86_400_000);
  if (dias <= 0) return "Hoy";
  if (dias === 1) return "Ayer";
  return `Hace ${dias} días`;
}

/** «30 nov, 3:45 p. m.» en hora de Bogotá. */
export function fechaHoraTexto(fecha: Date): string {
  return new Intl.DateTimeFormat("es-CO", {
    timeZone: ZONA,
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(fecha);
}
