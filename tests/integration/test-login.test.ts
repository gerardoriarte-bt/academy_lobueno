import { count } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db/index.ts";
import { sessions, users } from "../../db/schema.ts";
import { POST } from "../../app/api/test-login/route.prueba.ts";
import { cerrarDb, crearEntrada, limpiarBase } from "../helpers/db.ts";

const contar = async (t: typeof users | typeof sessions) => (await getDb().select({ n: count() }).from(t))[0].n;
const pedir = (email: string) =>
  POST(new Request("http://localhost/api/test-login", { method: "POST", body: new URLSearchParams({ email }) }));

beforeEach(async () => {
  await limpiarBase();
  await crearEntrada("ger@example.com", "superadmin");
});
afterEach(() => vi.unstubAllEnvs());
afterAll(cerrarDb);

describe("I1 + entorno · /api/test-login, barrera (b) de runtime", () => {
  it("con el proveedor apagado: 404, 0 sesiones, 0 usuarios y ninguna cookie", async () => {
    vi.stubEnv("AUTH_TEST_PROVIDER", "");
    const r = await pedir("ger@example.com");
    expect(r.status).toBe(404);
    expect(r.headers.get("set-cookie")).toBeNull();
    expect(await contar(sessions)).toBe(0);
    expect(await contar(users)).toBe(0);
  });

  it("con NODE_ENV=production aunque AUTH_TEST_PROVIDER=1: 404 y sin sesión", async () => {
    vi.stubEnv("AUTH_TEST_PROVIDER", "1");
    vi.stubEnv("NODE_ENV", "production");
    const r = await pedir("ger@example.com");
    expect(r.status).toBe(404);
    expect(r.headers.get("set-cookie")).toBeNull();
    expect(await contar(sessions)).toBe(0);
  });

  it("con el proveedor encendido (desarrollo): crea la sesión y pone la cookie de next-auth v4", async () => {
    vi.stubEnv("AUTH_TEST_PROVIDER", "1");
    const r = await pedir("ger@example.com");
    expect(r.status).toBe(303);
    expect(r.headers.get("set-cookie")).toMatch(/^next-auth\.session-token=/);
    expect(await contar(sessions)).toBe(1);
  });
});
