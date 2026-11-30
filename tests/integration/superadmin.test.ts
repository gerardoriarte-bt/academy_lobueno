import { and, count, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { getDb } from "../../db/index.ts";
import { allowlist } from "../../db/schema.ts";
import { invitarEmail, modificarEntrada } from "../../lib/auth/allowlist-admin.ts";
import { sembrarSuperadmin } from "../../lib/auth/seed.ts";
import { cerrarDb, crearEntrada, limpiarBase } from "../helpers/db.ts";

const superadminsActivos = async () =>
  (
    await getDb()
      .select({ n: count() })
      .from(allowlist)
      .where(and(eq(allowlist.rol, "superadmin"), eq(allowlist.activo, true)))
  )[0].n;

beforeEach(limpiarBase);
afterAll(cerrarDb);

describe("I23 · siempre hay al menos un superadmin activo", () => {
  it("el seed crea el primer superadmin desde SUPERADMIN_EMAIL y es idempotente", async () => {
    await sembrarSuperadmin("  Ger@Example.com ");
    await sembrarSuperadmin("ger@example.com");
    const filas = await getDb().select().from(allowlist);
    expect(filas).toHaveLength(1);
    expect(filas[0]).toMatchObject({ email: "ger@example.com", rol: "superadmin", activo: true });
  });

  it("m53 · SUPERADMIN_EMAIL ya existe como participante: con 0 superadmins activos el seed lo deja superadmin activo", async () => {
    await crearEntrada("ger@example.com", "participante");
    expect(await superadminsActivos()).toBe(0);
    await sembrarSuperadmin("Ger@Example.com");
    expect(await superadminsActivos()).toBe(1);
    const [fila] = await getDb().select().from(allowlist).where(eq(allowlist.email, "ger@example.com"));
    expect(fila).toMatchObject({ rol: "superadmin", activo: true });
  });

  it("m53 · SUPERADMIN_EMAIL ya existe como superadmin INACTIVO: el seed lo reactiva", async () => {
    await crearEntrada("ger@example.com", "superadmin", false);
    expect(await superadminsActivos()).toBe(0);
    await sembrarSuperadmin("ger@example.com");
    const [fila] = await getDb().select().from(allowlist).where(eq(allowlist.email, "ger@example.com"));
    expect(fila).toMatchObject({ rol: "superadmin", activo: true });
  });

  it("m53 · con otro superadmin activo, el seed NO toca a un SUPERADMIN_EMAIL existente", async () => {
    await crearEntrada("otro@example.com", "superadmin");
    await crearEntrada("ger@example.com", "participante", false);
    await sembrarSuperadmin("ger@example.com");
    const [fila] = await getDb().select().from(allowlist).where(eq(allowlist.email, "ger@example.com"));
    expect(fila).toMatchObject({ rol: "participante", activo: false });
  });

  it("el seed falla sin SUPERADMIN_EMAIL", async () => {
    await expect(sembrarSuperadmin(undefined)).rejects.toThrow(/SUPERADMIN_EMAIL/);
  });

  it("degradar al único superadmin falla", async () => {
    const g = await crearEntrada("ger@example.com", "superadmin");
    expect(await modificarEntrada(g.id, { rol: "participante" })).toEqual({ ok: false, motivo: "ultimo_superadmin" });
    expect(await superadminsActivos()).toBe(1);
  });

  it("desactivar al único superadmin falla", async () => {
    const g = await crearEntrada("ger@example.com", "superadmin");
    expect(await modificarEntrada(g.id, { activo: false })).toEqual({ ok: false, motivo: "ultimo_superadmin" });
    expect(await modificarEntrada(g.id, { rol: "participante", activo: false })).toEqual({
      ok: false,
      motivo: "ultimo_superadmin",
    });
    expect(await superadminsActivos()).toBe(1);
  });

  it("con dos superadmins, degradar a uno sí se puede (y ahora el otro es el último)", async () => {
    const a = await crearEntrada("a@example.com", "superadmin");
    const b = await crearEntrada("b@example.com", "superadmin");
    expect(await modificarEntrada(a.id, { rol: "participante" })).toEqual({ ok: true });
    expect(await modificarEntrada(b.id, { activo: false })).toEqual({ ok: false, motivo: "ultimo_superadmin" });
    expect(await superadminsActivos()).toBe(1);
  });

  it("dos degradaciones EN PARALELO sobre dos superadmins dejan al menos uno (10 rondas)", async () => {
    for (let i = 0; i < 10; i++) {
      await limpiarBase();
      const a = await crearEntrada("a@example.com", "superadmin");
      const b = await crearEntrada("b@example.com", "superadmin");
      const r = await Promise.all([
        modificarEntrada(a.id, { rol: "participante" }),
        modificarEntrada(b.id, { rol: "participante" }),
      ]);
      expect(r.filter((x) => x.ok)).toHaveLength(1);
      expect(r.filter((x) => !x.ok)).toEqual([{ ok: false, motivo: "ultimo_superadmin" }]);
      expect(await superadminsActivos()).toBe(1);
    }
  });

  it("degradar a uno y desactivar al otro en paralelo también deja al menos uno", async () => {
    for (let i = 0; i < 10; i++) {
      await limpiarBase();
      const a = await crearEntrada("a@example.com", "superadmin");
      const b = await crearEntrada("b@example.com", "superadmin");
      await Promise.all([modificarEntrada(a.id, { rol: "participante" }), modificarEntrada(b.id, { activo: false })]);
      expect(await superadminsActivos()).toBe(1);
    }
  });
});

describe("allowlist · invitar", () => {
  it("normaliza el email, rechaza inválidos y duplicados (también con otras mayúsculas)", async () => {
    expect(await invitarEmail({ email: "  Nuevo@Example.COM ", rol: "participante", invitadoPor: null })).toEqual({ ok: true });
    expect((await getDb().select().from(allowlist))[0].email).toBe("nuevo@example.com");
    expect(await invitarEmail({ email: "NUEVO@example.com", rol: "participante", invitadoPor: null })).toEqual({
      ok: false,
      motivo: "ya_existe",
    });
    expect(await invitarEmail({ email: "no-es-email", rol: "participante", invitadoPor: null })).toEqual({
      ok: false,
      motivo: "email_invalido",
    });
  });
});
