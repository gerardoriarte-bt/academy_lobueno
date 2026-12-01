import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireSuperadmin } from "../../lib/auth/dal.ts";
import { SoloSuperadmin } from "../../components/admin/solo-superadmin.tsx";
import { cerrarDb, crearEntrada, limpiarBase, personaConSesion } from "../helpers/db.ts";

type Cookie = { name: string; value: string };
const estado = vi.hoisted(() => ({ jar: [] as { name: string; value: string }[] }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (n: string) => estado.jar.find((c) => c.name === n),
    getAll: () => estado.jar,
  }),
  headers: async () => new Headers({ host: "localhost:3100" }),
}));

const digest = (e: unknown) => String((e as { digest?: string })?.digest ?? "");
const resultado = (p: Promise<unknown>) => p.then(() => null, (e: unknown) => e);

beforeEach(async () => {
  await limpiarBase();
  estado.jar = [];
});
afterAll(cerrarDb);

/** Token troceado en `.2`, `.0`, `.1` (en desorden), como lo puede mandar un navegador. */
const troceado = (t: string, nombre = "next-auth.session-token"): Cookie[] => [
  { name: `${nombre}.2`, value: t.slice(24) },
  { name: `${nombre}.0`, value: t.slice(0, 12) },
  { name: `${nombre}.1`, value: t.slice(12, 24) },
];

describe("I2 · requireSuperadmin / SoloSuperadmin leen la sesión con tokensCandidatos (dal.ts)", () => {
  it("(a) la sesión del superadmin troceada en `.2`/`.0`/`.1` pasa; la de un participante sigue yendo a /sin-permiso", async () => {
    await crearEntrada("otro@example.com", "superadmin");
    const g = await personaConSesion("ger@example.com", "superadmin");
    const p = await personaConSesion("ana@example.com");
    expect(g.token.length).toBeGreaterThanOrEqual(36);
    estado.jar = troceado(g.token);
    expect((await requireSuperadmin()).email).toBe("ger@example.com");
    expect(await SoloSuperadmin({ children: "secreto" })).toBeTruthy();
    estado.jar = troceado(p.token);
    expect(digest(await resultado(requireSuperadmin()))).toContain("/sin-permiso");
  });

  it("(b) `next-auth.session-token=basura` (nombre configurado) delante de la real `__Secure-…`: el superadmin pasa", async () => {
    const g = await personaConSesion("ger@example.com", "superadmin");
    estado.jar = [
      { name: "next-auth.session-token", value: "basura" },
      { name: "__Secure-next-auth.session-token", value: g.token },
    ];
    expect((await requireSuperadmin()).email).toBe("ger@example.com");
    expect(await SoloSuperadmin({ children: "secreto" })).toBeTruthy();
  });

  it("solo basura sigue mandando a /ingresar", async () => {
    await crearEntrada("ger@example.com", "superadmin");
    estado.jar = [
      { name: "next-auth.session-token", value: "basura" },
      { name: "next-auth.session-token.0", value: "nada" },
    ];
    expect(digest(await resultado(requireSuperadmin()))).toContain("/ingresar");
  });
});
