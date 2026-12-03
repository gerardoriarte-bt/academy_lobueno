import { afterEach, describe, expect, it, vi } from "vitest";
import { proveedorDePruebaActivo, validarEntorno } from "@/lib/auth/entorno";
import { normalizarEmail } from "@/lib/auth/email";
import { cookiesDesdeHeader } from "@/lib/auth/sesion";

afterEach(() => vi.unstubAllEnvs());

/** Un entorno de producción completo y válido (valores falsos). */
const PROD_OK = {
  NODE_ENV: "production",
  DATABASE_URL: "postgres://u:p@academia.abc123.us-east-1.rds.amazonaws.com:5432/academia",
  NEXTAUTH_URL: "https://academia.example.com",
  NEXTAUTH_SECRET: "x".repeat(44),
  AUTH_GOOGLE_ID: "id-falso",
  AUTH_GOOGLE_SECRET: "secreto-falso",
  SUPERADMIN_EMAIL: "ger@example.com",
  CONTACTOS_SOPORTE: "Persona Uno <uno@example.com>",
  S3_BUCKET: "academia-capturas",
};
const DEMO_OK = { ...PROD_OK, MODO_DEMO: "1", DEMO_PASSWORD: "clave-de-demo-1234", AUTH_TEST_PROVIDER: "1" };

describe("proveedor de pruebas vs producción", () => {
  it("se niega a arrancar con NODE_ENV=production y AUTH_TEST_PROVIDER=1", () => {
    expect(() => validarEntorno({ NODE_ENV: "production", AUTH_TEST_PROVIDER: "1" })).toThrow(/AUTH_TEST_PROVIDER/);
  });

  it("deja arrancar producción sin el proveedor de pruebas, y desarrollo con él", () => {
    expect(() => validarEntorno(PROD_OK)).not.toThrow();
    expect(() => validarEntorno({ ...PROD_OK, AUTH_TEST_PROVIDER: "0" })).not.toThrow();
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
    for (const [k, v] of Object.entries(PROD_OK)) vi.stubEnv(k, v);
    for (const k of ["CONTENIDO_PENDIENTE_ABIERTO", "CONTENT_DIR", "CONTENT_PUBLIC_DIR", "MODO_DEMO"]) vi.stubEnv(k, "");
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

describe("validación del entorno de producción (D16)", () => {
  const sin = (k: string) => ({ ...PROD_OK, [k]: undefined });

  it.each(["DATABASE_URL", "NEXTAUTH_URL", "NEXTAUTH_SECRET", "AUTH_GOOGLE_ID", "AUTH_GOOGLE_SECRET", "SUPERADMIN_EMAIL", "CONTACTOS_SOPORTE", "S3_BUCKET"])(
    "se niega a arrancar si falta %s y lo dice por su nombre",
    (k) => {
      expect(() => validarEntorno(sin(k))).toThrow(new RegExp(k));
      expect(() => validarEntorno({ ...PROD_OK, [k]: "   " })).toThrow(new RegExp(k));
    },
  );

  it("la base puede venir armada con DB_HOST, DB_USER, DB_PASSWORD y DB_NAME (RDS con contraseña gestionada)", () => {
    const partes = { DB_HOST: "rds.example.com", DB_USER: "academia", DB_PASSWORD: "p@ss:/word", DB_NAME: "academia" };
    expect(() => validarEntorno({ ...PROD_OK, DATABASE_URL: undefined, ...partes })).not.toThrow();
    expect(() => validarEntorno({ ...PROD_OK, DATABASE_URL: undefined, ...partes, DB_PASSWORD: undefined })).toThrow(/DATABASE_URL/);
  });

  it("junta todos los problemas en un solo mensaje", () => {
    try {
      validarEntorno({ NODE_ENV: "production" });
      expect.unreachable();
    } catch (e) {
      const m = (e as Error).message;
      for (const k of ["DATABASE_URL", "NEXTAUTH_URL", "S3_BUCKET", "SUPERADMIN_EMAIL"]) expect(m).toContain(k);
    }
  });

  it("acepta los alias AUTH_SECRET y GOOGLE_CLIENT_*", () => {
    const resto: Record<string, string | undefined> = { ...PROD_OK, NEXTAUTH_SECRET: undefined, AUTH_GOOGLE_ID: undefined, AUTH_GOOGLE_SECRET: undefined };
    expect(() => validarEntorno({ ...resto, AUTH_SECRET: "y".repeat(40), GOOGLE_CLIENT_ID: "a", GOOGLE_CLIENT_SECRET: "b" })).not.toThrow();
  });

  it("NEXTAUTH_URL tiene que ser https (solo localhost puede ser http)", () => {
    expect(() => validarEntorno({ ...PROD_OK, NEXTAUTH_URL: "http://academia.example.com" })).toThrow(/https/);
    expect(() => validarEntorno({ ...PROD_OK, NEXTAUTH_URL: "no es una url" })).toThrow(/NEXTAUTH_URL/);
    expect(() => validarEntorno({ ...PROD_OK, NEXTAUTH_URL: "http://localhost:3101" })).not.toThrow();
  });

  it("el secreto de sesión tiene que ser largo", () => {
    expect(() => validarEntorno({ ...PROD_OK, NEXTAUTH_SECRET: "corto" })).toThrow(/NEXTAUTH_SECRET/);
  });

  it("CONTENIDO_PENDIENTE_ABIERTO y CONTENT_DIR no se permiten en producción", () => {
    expect(() => validarEntorno({ ...PROD_OK, CONTENIDO_PENDIENTE_ABIERTO: "1" })).toThrow(/CONTENIDO_PENDIENTE_ABIERTO/);
    expect(() => validarEntorno({ ...PROD_OK, CONTENT_DIR: "/tmp/otro" })).toThrow(/CONTENT_DIR/);
    // vacías (como las deja el e2e para pisar .env.local) no cuentan como puestas
    expect(() => validarEntorno({ ...PROD_OK, CONTENIDO_PENDIENTE_ABIERTO: "", CONTENT_DIR: "" })).not.toThrow();
  });

  it("sslmode=disable solo hacia localhost", () => {
    expect(() => validarEntorno({ ...PROD_OK, DATABASE_URL: "postgres://u:p@rds.example.com/db?sslmode=disable" })).toThrow(/sslmode=disable/);
    expect(() => validarEntorno({ ...PROD_OK, DATABASE_URL: "postgres://u:p@host.docker.internal:54340/db?sslmode=disable" })).not.toThrow();
  });

  it("fuera de producción no exige nada de esto", () => {
    expect(() => validarEntorno({ NODE_ENV: "development" })).not.toThrow();
    expect(() => validarEntorno({ NODE_ENV: "test", CONTENIDO_PENDIENTE_ABIERTO: "1" })).not.toThrow();
  });
});

describe("modo demo: las tres combinaciones de producción con AUTH_TEST_PROVIDER=1", () => {
  it("1) sin MODO_DEMO: no arranca", () => {
    expect(() => validarEntorno({ ...DEMO_OK, MODO_DEMO: undefined })).toThrow(/AUTH_TEST_PROVIDER/);
  });

  it("2) con MODO_DEMO pero sin DEMO_PASSWORD válida (ausente o de menos de 16): no arranca", () => {
    expect(() => validarEntorno({ ...DEMO_OK, DEMO_PASSWORD: undefined })).toThrow(/DEMO_PASSWORD/);
    expect(() => validarEntorno({ ...DEMO_OK, DEMO_PASSWORD: "corta-15-carac" })).toThrow(/DEMO_PASSWORD/);
  });

  it("3) con MODO_DEMO=1 y DEMO_PASSWORD de 16 o más: arranca, sin Google y con retos pendientes", () => {
    expect(() => validarEntorno({ ...DEMO_OK, DEMO_PASSWORD: "x".repeat(16) })).not.toThrow();
    const sinGoogle = { ...DEMO_OK, AUTH_GOOGLE_ID: undefined, AUTH_GOOGLE_SECRET: undefined };
    expect(() => validarEntorno({ ...sinGoogle, CONTENIDO_PENDIENTE_ABIERTO: "1" })).not.toThrow();
  });

  it("CONTENT_DIR sigue prohibido en la demo y el login de pruebas solo está activo en ella", () => {
    expect(() => validarEntorno({ ...DEMO_OK, CONTENT_DIR: "/x" })).toThrow(/CONTENT_DIR/);
    expect(proveedorDePruebaActivo(DEMO_OK)).toBe(true);
    expect(proveedorDePruebaActivo({ ...DEMO_OK, MODO_DEMO: undefined })).toBe(false);
    expect(proveedorDePruebaActivo({ ...DEMO_OK, DEMO_PASSWORD: "corta" })).toBe(false);
  });

  it("MODO_DEMO=1 sin AUTH_TEST_PROVIDER también exige la contraseña", () => {
    expect(() => validarEntorno({ ...PROD_OK, MODO_DEMO: "1" })).toThrow(/DEMO_PASSWORD/);
  });
});
