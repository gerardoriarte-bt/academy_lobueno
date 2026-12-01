/** Solo `https://` (I19). Devuelve el link normalizado o null. Sin dependencias: lo usa también la interfaz. */
export function linkHttpsValido(valor: string): string | null {
  try {
    const url = new URL(valor.trim());
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}
