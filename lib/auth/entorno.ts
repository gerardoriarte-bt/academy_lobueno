/**
 * El proveedor de pruebas deja entrar a cualquiera que esté en la allowlist sin pasar por Google.
 * Jamás puede convivir con producción: la app se niega a arrancar.
 */
export function validarEntorno(env: Record<string, string | undefined> = process.env): void {
  if (env.NODE_ENV === "production" && env.AUTH_TEST_PROVIDER === "1") {
    throw new Error(
      "AUTH_TEST_PROVIDER=1 no se permite con NODE_ENV=production. Quita la variable del entorno de producción.",
    );
  }
}

/**
 * Se lee del objeto `env` en tiempo de ejecución a propósito: `process.env.NODE_ENV` escrito
 * literal lo reemplaza Next por "production" al compilar.
 */
export function proveedorDePruebaActivo(env: Record<string, string | undefined> = process.env): boolean {
  return env.AUTH_TEST_PROVIDER === "1" && env.NODE_ENV !== "production";
}
