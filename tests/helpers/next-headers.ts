import Module from "node:module";

/**
 * next-auth v4 hace `require("next/headers")` dentro de su código CJS (externalizado), y
 * `vi.mock` no lo intercepta. Se parchea la carga de módulos de Node para ese único nombre.
 * Así `getServerSession(authOptions)` y el route handler corren de verdad en los tests.
 */
const estado = { cookies: {} as Record<string, string> };

type Cargador = (peticion: string, ...resto: unknown[]) => unknown;
const M = Module as unknown as { _load: Cargador; __parcheadoNextHeaders?: boolean };

if (!M.__parcheadoNextHeaders) {
  const original = M._load;
  M._load = function (peticion: string, ...resto: unknown[]) {
    if (peticion === "next/headers") {
      return {
        cookies: async () => ({
          getAll: () => Object.entries(estado.cookies).map(([name, value]) => ({ name, value })),
          get: (n: string) => (n in estado.cookies ? { name: n, value: estado.cookies[n] } : undefined),
        }),
        headers: async () => new Headers({ host: "localhost:3100" }),
      };
    }
    return original.call(this, peticion, ...resto);
  };
  M.__parcheadoNextHeaders = true;
}

export const cookiesActuales = estado;
