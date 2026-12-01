/** Nombre de la persona a quien escribir cuando algo falla (se puede usar en el cliente). */
export const NOMBRE_CONTACTO = "Ger";

/**
 * Correo de contacto, SOLO en el servidor: sale de `CONTACTO_ACCESO_EMAIL` (como `/pide-acceso`).
 * Los componentes de cliente lo reciben por props. Sin la variable devuelve null y la interfaz
 * dice «avísale a Ger» sin correo. Nunca se escribe un correo real en el código.
 */
export function correoContacto(): string | null {
  return process.env.CONTACTO_ACCESO_EMAIL?.trim() || null;
}
