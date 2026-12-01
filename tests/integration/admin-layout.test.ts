import { isValidElement, type ReactNode } from "react";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import AdminLayout from "../../app/admin/layout.tsx";
import { SoloSuperadmin } from "../../components/admin/solo-superadmin.tsx";
import { cerrarDb, crearEntrada, limpiarBase, personaConSesion } from "../helpers/db.ts";

const estado = vi.hoisted(() => ({ token: null as string | null }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (n: string) => (n === "next-auth.session-token" && estado.token ? { name: n, value: estado.token } : undefined),
    getAll: () => (estado.token ? [{ name: "next-auth.session-token", value: estado.token }] : []),
  }),
}));

const digest = (e: unknown) => String((e as { digest?: string })?.digest ?? "");
const resultado = (p: Promise<unknown>) => p.then(() => null, (e: unknown) => e);

beforeEach(async () => {
  await limpiarBase();
  estado.token = null;
});
afterAll(cerrarDb);

/** Recorre el árbol de elementos buscando un componente. */
function contiene(nodo: ReactNode, tipo: unknown): boolean {
  if (Array.isArray(nodo)) return nodo.some((n) => contiene(n, tipo));
  if (!isValidElement(nodo)) return false;
  if (nodo.type === tipo) return true;
  const props = nodo.props as { children?: ReactNode; acciones?: ReactNode };
  return contiene(props.children, tipo) || contiene(props.acciones, tipo);
}

describe("I2 · la capa del layout de /admin", () => {
  it("el layout envuelve a sus hijos en SoloSuperadmin", () => {
    expect(contiene(AdminLayout({ children: "contenido" }), SoloSuperadmin)).toBe(true);
  });

  it("SoloSuperadmin manda al participante a /sin-permiso y a quien no tiene sesión a /ingresar", async () => {
    await crearEntrada("otro@example.com", "superadmin");
    const p = await personaConSesion("ana@example.com");
    estado.token = p.token;
    expect(digest(await resultado(SoloSuperadmin({ children: "secreto" })))).toContain("/sin-permiso");
    estado.token = null;
    expect(digest(await resultado(SoloSuperadmin({ children: "secreto" })))).toContain("/ingresar");
  });

  it("SoloSuperadmin deja pasar al superadmin", async () => {
    const g = await personaConSesion("ger@example.com", "superadmin");
    estado.token = g.token;
    const r = await SoloSuperadmin({ children: "secreto" });
    expect(isValidElement(r)).toBe(true);
  });
});
