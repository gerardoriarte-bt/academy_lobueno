/**
 * A quién escribir cuando algo falla (soporte). Los NOMBRES viven aquí y se pueden usar en el
 * cliente; los CORREOS salen de `CONTACTOS_SOPORTE`, SOLO en el servidor, porque el repo es
 * público y no se escribe ningún correo real en el código.
 *
 * Formato de la variable: `Nombre Apellido <correo>; Otro Nombre <correo>`.
 * Sin la variable (o mal escrita), la interfaz muestra los nombres sin correo.
 */

export type ContactoSoporte = { nombre: string; correo: string | null };

/** Las personas de soporte, en orden. */
export const NOMBRES_SOPORTE = ["Gerardo Riarte", "Mauricio Pardo"] as const;

/** Para textos que no muestran correo: «avísale a Gerardo Riarte o Mauricio Pardo». */
export const NOMBRE_CONTACTO = NOMBRES_SOPORTE.join(" o ");

const ENTRADA = /^\s*([^<>;\s][^<>;]*?)\s*<\s*([^\s<>@;]+@[^\s<>@;]+\.[^\s<>@;]+)\s*>\s*$/;

/** Contactos con correo desde `CONTACTOS_SOPORTE`; si falta o no se entiende, los nombres sin correo. */
export function contactosSoporte(env: Record<string, string | undefined> = process.env): ContactoSoporte[] {
  const crudo = env.CONTACTOS_SOPORTE?.trim();
  const sinCorreo = NOMBRES_SOPORTE.map((nombre) => ({ nombre, correo: null }));
  if (!crudo) return sinCorreo;
  const contactos: ContactoSoporte[] = [];
  for (const parte of crudo.split(";")) {
    if (!parte.trim()) continue;
    const m = ENTRADA.exec(parte);
    if (!m) return sinCorreo;
    contactos.push({ nombre: m[1], correo: m[2].toLowerCase() });
  }
  return contactos.length > 0 ? contactos : sinCorreo;
}

/** «Gerardo Riarte (correo) o Mauricio Pardo (correo)», en texto plano (API y HTML del 403). */
export function textoContactos(contactos: ContactoSoporte[]): string {
  return contactos.map((c) => (c.correo ? `${c.nombre} (${c.correo})` : c.nombre)).join(" o ");
}
