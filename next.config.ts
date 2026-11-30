import type { NextConfig } from "next";

/**
 * Barrera (a) del login de pruebas: `app/api/test-login/route.prueba.ts` solo es una ruta si el
 * BUILD corre con AUTH_TEST_PROVIDER=1. En el build de producción la extensión `prueba.ts` no
 * existe y el archivo se ignora: la ruta devuelve 404 aunque alguien borre el chequeo en runtime.
 */
const conProveedorDePrueba = process.env.AUTH_TEST_PROVIDER === "1";

const nextConfig: NextConfig = {
  pageExtensions: ["tsx", "ts", "jsx", "js", ...(conProveedorDePrueba ? ["prueba.ts"] : [])],
  cacheComponents: true,
  partialPrefetching: true,
  reactCompiler: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
