export async function register() {
  const { validarEntorno } = await import("./lib/auth/entorno");
  try {
    validarEntorno();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    // Sin esto Next queda vivo respondiendo 500: la app tiene que MORIR (solo en el runtime de Node).
    if (process.env.NEXT_RUNTIME === "nodejs") process.exit(1);
    throw error;
  }
}
