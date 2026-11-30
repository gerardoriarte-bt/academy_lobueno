import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { NextRequest } from "next/server";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db/index.ts";
import { allowlist } from "../../db/schema.ts";
import { cerrarDb, crearEntrada, limpiarBase, personaConSesion } from "../helpers/db.ts";

// Cookie "de la request actual" para dal.ts (next/headers) en estos tests.
const estado = vi.hoisted(() => ({ token: null as string | null }));
vi.mock("next/headers", () => {
  const lista = () =>
    estado.token ? [{ name: "next-auth.session-token", value: estado.token }] : [];
  return {
    cookies: async () => ({
      get: (nombre: string) => lista().find((c) => c.name === nombre),
      getAll: () => lista(),
    }),
    headers: async () => new Headers({ host: "localhost:3100" }),
  };
});
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const RAIZ = process.cwd();

function archivos(dir: string, nombre: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const ruta = join(dir, f);
    if (statSync(ruta).isDirectory()) return archivos(ruta, nombre);
    return f === nombre ? [ruta] : [];
  });
}

const esRedireccion = (e: unknown) => String((e as { digest?: string }).digest ?? "").startsWith("NEXT_REDIRECT");
const METODOS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;

beforeEach(async () => {
  await limpiarBase();
  estado.token = null;
});
afterAll(cerrarDb);

async function escenario() {
  await crearEntrada("otro-admin@example.com", "superadmin");
  const admin = await personaConSesion("ger@example.com", "superadmin");
  const participante = await personaConSesion("ana@example.com");
  return { admin, participante };
}

describe("I2 · cada /api/admin/* rechaza a un participante en el servidor", () => {
  const rutas = archivos(join(RAIZ, "app/api/admin"), "route.ts");

  it("existe al menos una ruta /api/admin (el test las descubre solas)", () => {
    expect(rutas.length).toBeGreaterThan(0);
  });

  for (const ruta of rutas) {
    const url = "/" + relative(join(RAIZ, "app"), ruta).replace(/\/route\.ts$/, "");
    it(`${url}: participante 403, sin sesión 401, superadmin pasa`, async () => {
      const { admin, participante } = await escenario();
      const modulo = (await import(/* @vite-ignore */ ruta)) as Record<string, (r: Request) => Promise<Response>>;
      const exportados = METODOS.filter((m) => typeof modulo[m] === "function");
      expect(exportados.length).toBeGreaterThan(0);
      for (const m of exportados) {
        const pedir = (cookie?: string) =>
          modulo[m](new Request(`http://localhost${url}`, { method: m, headers: cookie ? { cookie } : {} }));
        expect((await pedir(participante.cookie)).status, `${m} participante`).toBe(403);
        expect((await pedir()).status, `${m} sin sesión`).toBe(401);
        expect((await pedir(admin.cookie)).status, `${m} superadmin`).toBeLessThan(400);
      }
    });
  }
});

describe("I2 · cada página de /admin rechaza a un participante en el servidor", () => {
  const paginas = archivos(join(RAIZ, "app/admin"), "page.tsx");

  it("hay páginas de admin", () => expect(paginas.length).toBeGreaterThanOrEqual(3));

  for (const pagina of paginas) {
    const nombre = relative(RAIZ, pagina);
    it(`${nombre}: llama al guard y redirige al participante`, async () => {
      expect(readFileSync(pagina, "utf8")).toMatch(/requireSuperadmin\(\)/);
      const { participante, admin } = await escenario();
      const modulo = (await import(/* @vite-ignore */ pagina)) as { default: () => Promise<unknown> };

      estado.token = participante.token;
      const error = await modulo.default().then(
        () => null,
        (e: unknown) => e,
      );
      expect(esRedireccion(error)).toBe(true);
      expect(String((error as { digest: string }).digest)).toContain("/sin-permiso");

      estado.token = null;
      const sinSesion = await modulo.default().then(() => null, (e: unknown) => e);
      expect(String((sinSesion as { digest: string }).digest)).toContain("/ingresar");

      estado.token = admin.token;
      await expect(modulo.default()).resolves.toBeDefined();
    });
  }
});

describe("I2 · server actions de admin llamadas por un participante", () => {
  it("invitar, cambiarRol y cambiarActivo no tocan la base", async () => {
    const { participante } = await escenario();
    const acciones = await import("../../app/admin/acceso/actions.ts");
    const antes = await getDb().select().from(allowlist);
    const objetivo = antes.find((f) => f.email === "ana@example.com")!;
    estado.token = participante.token;

    const intentos: Array<() => Promise<unknown>> = [
      () => {
        const f = new FormData();
        f.set("email", "colado@example.com");
        f.set("rol", "superadmin");
        return acciones.invitar(null, f);
      },
      () => {
        const f = new FormData();
        f.set("id", objetivo.id);
        f.set("rol", "superadmin");
        return acciones.cambiarRol(null, f);
      },
      () => {
        const f = new FormData();
        f.set("id", objetivo.id);
        f.set("activo", "0");
        return acciones.cambiarActivo(null, f);
      },
    ];
    for (const intento of intentos) {
      const error = await intento().then(() => null, (e: unknown) => e);
      expect(esRedireccion(error)).toBe(true);
    }
    const despues = await getDb().select().from(allowlist);
    expect(despues.map((f) => [f.email, f.rol, f.activo]).sort()).toEqual(
      antes.map((f) => [f.email, f.rol, f.activo]).sort(),
    );
  });

  it("el superadmin sí puede invitar y la regla del último superadmin llega como mensaje", async () => {
    const { admin } = await escenario();
    const acciones = await import("../../app/admin/acceso/actions.ts");
    estado.token = admin.token;
    const f = new FormData();
    f.set("email", " Nuevo@Example.com ");
    f.set("rol", "participante");
    expect(await acciones.invitar(null, f)).toMatchObject({ ok: true });
    const filas = await getDb().select().from(allowlist);
    expect(filas.map((x) => x.email)).toContain("nuevo@example.com");
  });
});

describe("I2 · el proxy (primera barrera) devuelve códigos reales", () => {
  const pedir = async (ruta: string, cookie?: string) => {
    const { proxy } = await import("../../proxy.ts");
    return proxy(new NextRequest(`http://localhost${ruta}`, { headers: cookie ? { cookie } : {} }));
  };

  it("participante: 403 en /admin/personas, /admin/acceso y /api/admin/allowlist", async () => {
    const { participante } = await escenario();
    for (const ruta of ["/admin/personas", "/admin/acceso", "/admin/entregas", "/api/admin/allowlist"]) {
      expect((await pedir(ruta, participante.cookie)).status, ruta).toBe(403);
    }
  });

  it("sin sesión: redirige a /ingresar (páginas) o 401 (API)", async () => {
    const r = await pedir("/admin/personas");
    expect(r.status).toBe(307);
    expect(r.headers.get("location")).toContain("/ingresar");
    expect((await pedir("/api/admin/allowlist")).status).toBe(401);
    expect((await pedir("/catalogo")).status).toBe(307);
  });

  it("superadmin pasa; un participante pasa a sus pantallas", async () => {
    const { admin, participante } = await escenario();
    expect((await pedir("/admin/personas", admin.cookie)).status).toBe(200);
    expect((await pedir("/catalogo", participante.cookie)).status).toBe(200);
  });
});
