import { sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db/index.ts";
import { getUsuario, requireSuperadmin } from "../../lib/auth/dal.ts";
import { evaluarAccesoAdmin } from "../../lib/auth/guard.ts";
import { usuarioDesdeToken } from "../../lib/auth/sesion.ts";
import { cerrarDb, crearEntrada, limpiarBase, personaConSesion } from "../helpers/db.ts";
import { cookiesActuales } from "../helpers/next-headers.ts";

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (n: string) => (n in cookiesActuales.cookies ? { name: n, value: cookiesActuales.cookies[n] } : undefined),
    getAll: () => Object.entries(cookiesActuales.cookies).map(([name, value]) => ({ name, value })),
  }),
  headers: async () => new Headers({ host: "localhost:3100" }),
}));

vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  connection: async () => {},
}));

const digest = (e: unknown) => String((e as { digest?: string })?.digest ?? "");

beforeEach(async () => {
  await limpiarBase();
  cookiesActuales.cookies = {};
});
afterAll(cerrarDb);

describe("I22 · el rol y `activo` salen de allowlist en cada lectura (cambio directo por SQL)", () => {
  it("cambiar allowlist por SQL, sin modificarEntrada, se refleja en la siguiente lectura de sesión", async () => {
    await crearEntrada("otro@example.com", "superadmin");
    const g = await personaConSesion("ger@example.com", "superadmin");
    cookiesActuales.cookies = { "next-auth.session-token": g.token };

    expect((await getUsuario())?.rol).toBe("superadmin");
    expect((await usuarioDesdeToken(g.token))?.rol).toBe("superadmin");
    expect((await evaluarAccesoAdmin(g.token)).tipo).toBe("ok");

    // Degradación directa en la base; `users.rol` sigue diciendo "superadmin" (reflejo viejo).
    await getDb().execute(sql`update allowlist set rol = 'participante' where email = 'ger@example.com'`);
    const [{ rol }] = await getDb().execute<{ rol: string }>(sql`select rol from users where email = 'ger@example.com'`);
    expect(rol).toBe("superadmin");

    expect((await getUsuario())?.rol).toBe("participante");
    expect((await usuarioDesdeToken(g.token))?.rol).toBe("participante");
    expect((await evaluarAccesoAdmin(g.token)).tipo).toBe("prohibido");
    const error = await requireSuperadmin().then(() => null, (e: unknown) => e);
    expect(digest(error)).toContain("/sin-permiso");
  });

  it("subir a superadmin por SQL se refleja sin volver a iniciar sesión", async () => {
    const p = await personaConSesion("ana@example.com");
    cookiesActuales.cookies = { "next-auth.session-token": p.token };
    expect((await evaluarAccesoAdmin(p.token)).tipo).toBe("prohibido");
    await getDb().execute(sql`update allowlist set rol = 'superadmin' where email = 'ana@example.com'`);
    expect((await getUsuario())?.rol).toBe("superadmin");
    expect((await evaluarAccesoAdmin(p.token)).tipo).toBe("ok");
  });

  it("desactivar por SQL corta la sesión abierta (getServerSession, guard y lectura)", async () => {
    const p = await personaConSesion("ana@example.com");
    cookiesActuales.cookies = { "next-auth.session-token": p.token };
    expect(await getUsuario()).not.toBeNull();
    await getDb().execute(sql`update allowlist set activo = false where email = 'ana@example.com'`);
    expect(await getUsuario()).toBeNull();
    expect(await usuarioDesdeToken(p.token)).toBeNull();
    expect((await evaluarAccesoAdmin(p.token)).tipo).toBe("sin_sesion");
  });
});
