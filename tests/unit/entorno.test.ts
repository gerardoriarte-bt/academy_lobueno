import { afterEach, describe, expect, it, vi } from "vitest";
import { proveedorDePruebaActivo, validarEntorno } from "@/lib/auth/entorno";
import { normalizarEmail } from "@/lib/auth/email";
import { cookiesDesdeHeader } from "@/lib/auth/sesion";

afterEach(() => vi.unstubAllEnvs());

describe("proveedor de pruebas vs producción", () => {
  it("se niega a arrancar con NODE_ENV=production y AUTH_TEST_PROVIDER=1", () => {
    expect(() => validarEntorno({ NODE_ENV: "production", AUTH_TEST_PROVIDER: "1" })).toThrow(/AUTH_TEST_PROVIDER/);
  });

  it("deja arrancar producción sin el proveedor de pruebas, y desarrollo con él", () => {
    expect(() => validarEntorno({ NODE_ENV: "production" })).not.toThrow();
    expect(() => validarEntorno({ NODE_ENV: "production", AUTH_TEST_PROVIDER: "0" })).not.toThrow();
    expect(() => validarEntorno({ NODE_ENV: "development", AUTH_TEST_PROVIDER: "1" })).not.toThrow();
  });

  it("el proveedor de pruebas nunca está activo en producción, aunque la variable esté", () => {
    expect(proveedorDePruebaActivo({ NODE_ENV: "production", AUTH_TEST_PROVIDER: "1" })).toBe(false);
    expect(proveedorDePruebaActivo({ NODE_ENV: "development", AUTH_TEST_PROVIDER: "1" })).toBe(true);
    expect(proveedorDePruebaActivo({ NODE_ENV: "development" })).toBe(false);
  });

  it("el hook de arranque de Next (instrumentation) lanza el error al iniciar (runtime edge)", async () => {
    const { register } = await import("../../instrumentation");
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("AUTH_TEST_PROVIDER", "1");
    vi.stubEnv("NEXT_RUNTIME", "edge");
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(register()).rejects.toThrow(/AUTH_TEST_PROVIDER/);
    log.mockRestore();
  });

  it("en el runtime de Node, register() loguea el error y TERMINA el proceso con código 1", async () => {
    const { register } = await import("../../instrumentation");
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("AUTH_TEST_PROVIDER", "1");
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const salida = vi.spyOn(process, "exit").mockImplementation((() => {
      throw new Error("process.exit llamado");
    }) as never);
    await expect(register()).rejects.toThrow(/process\.exit llamado/);
    expect(salida).toHaveBeenCalledWith(1);
    expect(String(log.mock.calls[0]?.[0])).toMatch(/AUTH_TEST_PROVIDER/);
    salida.mockRestore();
    log.mockRestore();
  });

  it("sin la combinación peligrosa, register() no termina el proceso", async () => {
    const { register } = await import("../../instrumentation");
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("AUTH_TEST_PROVIDER", "");
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    const salida = vi.spyOn(process, "exit").mockImplementation((() => undefined) as never);
    await expect(register()).resolves.toBeUndefined();
    expect(salida).not.toHaveBeenCalled();
    salida.mockRestore();
  });
});

describe("normalización y cookie", () => {
  it("normaliza con trim y minúsculas", () => {
    expect(normalizarEmail("  Ana.Perez@Example.COM \n")).toBe("ana.perez@example.com");
  });

  it("parsea el header Cookie (decodifica, tolera valores mal codificados, ignora lo que no es par)", () => {
    expect(cookiesDesdeHeader("a=1; next-auth.session-token=ab%2Bc; b=%E0%A4%A; suelta")).toEqual([
      { name: "a", value: "1" },
      { name: "next-auth.session-token", value: "ab+c" },
      { name: "b", value: "%E0%A4%A" },
    ]);
    expect(cookiesDesdeHeader(null)).toEqual([]);
  });
});
