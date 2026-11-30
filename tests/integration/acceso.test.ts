import { count, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { getDb } from "../../db/index.ts";
import { sessions, users } from "../../db/schema.ts";
import { crearAdapter } from "../../lib/auth/adapter.ts";
import { puedeIngresar } from "../../lib/auth/allowlist.ts";
import { modificarEntrada } from "../../lib/auth/allowlist-admin.ts";
import { signInCallback } from "../../lib/auth/callbacks.ts";
import { evaluarAccesoAdmin } from "../../lib/auth/guard.ts";
import { iniciarSesionDePrueba } from "../../lib/auth/login-prueba.ts";
import { usuarioDesdeToken } from "../../lib/auth/sesion.ts";
import { cerrarDb, crearEntrada, limpiarBase, personaConSesion } from "../helpers/db.ts";

const contar = async (tabla: typeof users | typeof sessions) =>
  (await getDb().select({ n: count() }).from(tabla))[0].n;

beforeEach(limpiarBase);
afterAll(cerrarDb);

describe("I1 · solo entra quien está activo en la allowlist (gate directo)", () => {
  it("un email fuera de la allowlist no entra", async () => {
    expect(await puedeIngresar("intruso@example.com", true)).toEqual({ ok: false, motivo: "fuera_de_allowlist" });
  });

  it("un email desactivado no entra", async () => {
    await crearEntrada("baja@example.com", "participante", false);
    expect(await puedeIngresar("baja@example.com", true)).toEqual({ ok: false, motivo: "desactivado" });
  });

  it("mayúsculas y espacios: el email de la allowlist sí entra", async () => {
    await crearEntrada("ana@example.com");
    const r = await puedeIngresar("  Ana@Example.COM ", true);
    expect(r.ok).toBe(true);
  });

  it("email_verified distinto de true no entra", async () => {
    await crearEntrada("ana@example.com");
    for (const v of [false, null, undefined]) {
      expect(await puedeIngresar("ana@example.com", v)).toEqual({ ok: false, motivo: "email_no_verificado" });
    }
  });
});

describe("I1 · por el proveedor de pruebas (mismo gate): 0 filas en users si no entra", () => {
  it("fuera de la allowlist: no hay sesión, no hay users, no hay sessions", async () => {
    const r = await iniciarSesionDePrueba({ email: "intruso@example.com" });
    expect(r.ok).toBe(false);
    expect(await contar(users)).toBe(0);
    expect(await contar(sessions)).toBe(0);
  });

  it("desactivado: 0 filas en users", async () => {
    await crearEntrada("baja@example.com", "participante", false);
    expect((await iniciarSesionDePrueba({ email: "baja@example.com" })).ok).toBe(false);
    expect(await contar(users)).toBe(0);
  });

  it("email_verified=false: 0 filas en users aunque esté en la lista", async () => {
    await crearEntrada("ana@example.com");
    expect((await iniciarSesionDePrueba({ email: "ana@example.com", emailVerificado: false })).ok).toBe(false);
    expect(await contar(users)).toBe(0);
  });

  it("con mayúsculas y espacios entra y el usuario queda con el email normalizado", async () => {
    await crearEntrada("ana@example.com");
    const r = await iniciarSesionDePrueba({ email: "  ANA@Example.com  " });
    expect(r.ok).toBe(true);
    const filas = await getDb().select().from(users);
    expect(filas.map((f) => f.email)).toEqual(["ana@example.com"]);
  });
});

describe("I1 · callback signIn (función suelta; el cableado en la config real está en auth-config.test.ts)", () => {
  const google = (email: string, verificado: boolean) => ({
    user: { email },
    profile: { email, email_verified: verificado },
  });

  it("fuera de la allowlist: el callback rechaza y manda a 'Pide acceso'", async () => {
    expect(await signInCallback(google("intruso@example.com", true))).toBe("/pide-acceso");
  });

  it("desactivado y email no verificado: rechaza", async () => {
    await crearEntrada("baja@example.com", "participante", false);
    await crearEntrada("ana@example.com");
    expect(await signInCallback(google("baja@example.com", true))).toBe("/pide-acceso");
    expect(await signInCallback(google("ana@example.com", false))).toBe("/pide-acceso");
  });

  it("en la allowlist, verificado, con mayúsculas y espacios: deja entrar", async () => {
    await crearEntrada("ana@example.com");
    expect(await signInCallback(google(" ANA@example.com ", true))).toBe(true);
  });

  it("m07 · perfil SIN email_verified, con email_verified nulo o sin perfil: rechaza aunque el email esté en la allowlist", async () => {
    await crearEntrada("ana@example.com");
    expect(await signInCallback({ user: { email: "ana@example.com" }, profile: { email: "ana@example.com" } })).toBe("/pide-acceso");
    expect(
      await signInCallback({ user: { email: "ana@example.com" }, profile: { email: "ana@example.com", email_verified: null } }),
    ).toBe("/pide-acceso");
    expect(await signInCallback({ user: { email: "ana@example.com" }, profile: undefined })).toBe("/pide-acceso");
    expect(await signInCallback({ user: { email: "ana@example.com" }, profile: null })).toBe("/pide-acceso");
  });

  it("I24 · el gate usa el email del PERFIL, no el de `user` (la fila guardada)", async () => {
    await crearEntrada("ana@example.com");
    const r = await signInCallback({
      user: { email: "ana@example.com" },
      profile: { email: "intruso@example.com", email_verified: true },
    });
    expect(r).toBe("/pide-acceso");
  });

  it("segunda barrera: el adapter se niega a crear un usuario fuera de la allowlist", async () => {
    const adapter = crearAdapter();
    await expect(
      adapter.createUser!({ id: "x", email: "intruso@example.com", emailVerified: new Date() }),
    ).rejects.toThrow(/allowlist/);
    expect(await contar(users)).toBe(0);
  });
});

describe("I22 · el efecto es en la siguiente request (la sesión sigue abierta)", () => {
  it("desactivar a la persona corta su acceso al instante", async () => {
    const admin = await crearEntrada("ger@example.com", "superadmin");
    void admin;
    const p = await personaConSesion("ana@example.com");
    expect((await usuarioDesdeToken(p.token))?.email).toBe("ana@example.com");

    const [entrada] = await getDb().query.allowlist.findMany({ where: (a, { eq }) => eq(a.email, "ana@example.com") });
    expect(await modificarEntrada(entrada.id, { activo: false })).toEqual({ ok: true });

    expect(await usuarioDesdeToken(p.token)).toBeNull();
    expect((await evaluarAccesoAdmin(p.token)).tipo).toBe("sin_sesion");
  });

  it("degradar de superadmin a participante da 'prohibido' en /admin con la misma sesión", async () => {
    await crearEntrada("otro@example.com", "superadmin");
    const g = await personaConSesion("ger@example.com", "superadmin");
    expect((await evaluarAccesoAdmin(g.token)).tipo).toBe("ok");

    const entrada = await getDb().query.allowlist.findFirst({ where: (a, { eq }) => eq(a.email, "ger@example.com") });
    await modificarEntrada(entrada!.id, { rol: "participante" });

    const despues = await evaluarAccesoAdmin(g.token);
    expect(despues.tipo).toBe("prohibido");
    // El reflejo en users también se actualizó en la misma transacción.
    const u = await getDb().select().from(users).where(eq(users.id, g.userId));
    expect(u[0].rol).toBe("participante");
  });

  it("una sesión vencida no sirve", async () => {
    const p = await personaConSesion("ana@example.com");
    await getDb().update(sessions).set({ expires: new Date(Date.now() - 1000) }).where(eq(sessions.sessionToken, p.token));
    expect(await usuarioDesdeToken(p.token)).toBeNull();
  });
});

describe("primer ingreso simultáneo de la misma persona", () => {
  it("5 logins en paralelo del mismo email dejan 1 usuario y 5 sesiones", async () => {
    await crearEntrada("ana@example.com");
    const r = await Promise.all(Array.from({ length: 5 }, () => iniciarSesionDePrueba({ email: "ana@example.com" })));
    expect(r.every((x) => x.ok)).toBe(true);
    expect(await contar(users)).toBe(1);
    expect(await contar(sessions)).toBe(5);
  });
});
