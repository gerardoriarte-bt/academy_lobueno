import type { NextConfig } from "next";

/**
 * Barrera (a) del login de pruebas: `app/api/test-login/route.prueba.ts` solo es una ruta si el
 * BUILD corre con AUTH_TEST_PROVIDER=1. En el build de producción la extensión `prueba.ts` no
 * existe y el archivo se ignora: la ruta devuelve 404 aunque alguien borre el chequeo en runtime.
 */
const conProveedorDePrueba = process.env.AUTH_TEST_PROVIDER === "1";

const nextConfig: NextConfig = {
  // Imagen Docker mínima (Dockerfile): .next/standalone trae solo lo que la app usa en runtime.
  output: "standalone",
  // `scripts/migrar.ts` (migración sin drizzle-kit) corre con node dentro de la imagen y necesita estos
  // dos paquetes en node_modules: externos, el trazado los copia al standalone en vez de empaquetarlos.
  serverExternalPackages: ["postgres", "drizzle-orm"],
  // El contenido se lee con fs en runtime y el trazado se lleva medio repo: se descarta lo que no hace falta.
  outputFileTracingExcludes: { "*": ["./docs/**", "./tests/**", "./_specs/**", "./infra/**", "./.claude/**"] },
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
