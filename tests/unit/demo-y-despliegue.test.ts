import { describe, expect, it } from "vitest";
import { opcionesDeConexion, sslDeConexion, urlDeBase } from "@/db/conexion";
import {
  DEMO_EMAILS,
  DEMO_PARTICIPANTES,
  ENTREGAS_DEMO,
  ME_TRABE_DEMO,
  PROGRESO_DEMO,
  RETOS_DEMO,
} from "@/db/demo-datos";
import { claveDeBasicAuth, decidirPuertaDemo, mismaClave } from "@/lib/demo/puerta";
import path from "node:path";
import { cargarContenido } from "@/lib/content/cargar";
import { CUESTIONARIO_VERSION, validarRespuestas } from "@/lib/nivelacion/cuestionario";
import { construirReporte } from "@/lib/nivelacion/reporte";
import { calcularNivel, SCORING_VERSION } from "@/lib/nivelacion/score";
import { configStorage, StorageNoConfigurado } from "@/lib/storage";

const basic = (clave: string, usuario = "demo") => `Basic ${Buffer.from(`${usuario}:${clave}`).toString("base64")}`;
const CLAVE = "clave-de-demo-1234";
const DEMO = { MODO_DEMO: "1", DEMO_PASSWORD: CLAVE };

describe("puerta de la demo (contraseña del sitio)", () => {
  it("sin MODO_DEMO no hace nada (producción real y desarrollo)", () => {
    expect(decidirPuertaDemo(null, {})).toBe("no_aplica");
    expect(decidirPuertaDemo(null, { DEMO_PASSWORD: CLAVE })).toBe("no_aplica");
  });

  it("con MODO_DEMO: sin header o con clave equivocada pide la clave; con la correcta pasa", () => {
    expect(decidirPuertaDemo(null, DEMO)).toBe("pedir_clave");
    expect(decidirPuertaDemo(basic("otra-clave-distinta"), DEMO)).toBe("pedir_clave");
    expect(decidirPuertaDemo(basic(CLAVE.slice(0, -1)), DEMO)).toBe("pedir_clave");
    expect(decidirPuertaDemo(`Bearer ${CLAVE}`, DEMO)).toBe("pedir_clave");
    expect(decidirPuertaDemo(basic(CLAVE), DEMO)).toBe("pasa");
    expect(decidirPuertaDemo(basic(CLAVE, "cualquiera"), DEMO)).toBe("pasa");
  });

  it("falla cerrada: con MODO_DEMO=1 y contraseña ausente o corta no deja pasar a nadie", () => {
    expect(decidirPuertaDemo(basic(""), { MODO_DEMO: "1" })).toBe("pedir_clave");
    expect(decidirPuertaDemo(basic("corta"), { MODO_DEMO: "1", DEMO_PASSWORD: "corta" })).toBe("pedir_clave");
  });

  it("la comparación es sobre hashes (misma longitud) y la clave puede tener dos puntos", () => {
    expect(mismaClave("a", "a")).toBe(true);
    expect(mismaClave("a", "ab")).toBe(false);
    expect(claveDeBasicAuth(basic("clave:con:puntos"))).toBe("clave:con:puntos");
    expect(claveDeBasicAuth("Basic !!!")).not.toBe(CLAVE);
    expect(claveDeBasicAuth(undefined)).toBeNull();
  });
});

describe("conexión a la base: SSL", () => {
  it("en producción siempre cifrada (RDS)", () => {
    expect(sslDeConexion("postgres://u:p@h/db", { NODE_ENV: "production" })).toBe("require");
    expect(opcionesDeConexion("postgres://u:p@h/db", { NODE_ENV: "production" }).ssl).toBe("require");
  });
  it("fuera de producción solo si la URL lo pide; sslmode=disable la apaga", () => {
    expect(sslDeConexion("postgres://u:p@h/db", { NODE_ENV: "development" })).toBe(false);
    expect(sslDeConexion("postgres://u:p@h/db?sslmode=require", { NODE_ENV: "development" })).toBe("require");
    expect(sslDeConexion("postgres://u:p@h/db?sslmode=disable", { NODE_ENV: "production" })).toBe(false);
  });
});

describe("URL de la base", () => {
  it("DATABASE_URL manda; si no, se arma con DB_* y se codifican los caracteres raros", () => {
    expect(urlDeBase({ DATABASE_URL: "postgres://a:b@h/d", DB_HOST: "x" })).toBe("postgres://a:b@h/d");
    expect(urlDeBase({ DB_HOST: "h", DB_USER: "u", DB_PASSWORD: "p@:/?#", DB_NAME: "d" })).toBe(
      "postgres://u:p%40%3A%2F%3F%23@h:5432/d",
    );
    expect(urlDeBase({ DB_HOST: "h", DB_USER: "u", DB_PASSWORD: "p" })).toBeUndefined();
  });
});

describe("almacenamiento: rol de IAM (sin claves)", () => {
  it("en AWS solo hace falta el bucket: sin endpoint ni claves, virtual-hosted", () => {
    const c = configStorage({ S3_BUCKET: "b" });
    expect(c).toMatchObject({ bucket: "b", endpoint: undefined, accessKey: undefined, secretKey: undefined, pathStyle: false });
  });
  it("sin bucket no hay almacenamiento", () => {
    expect(() => configStorage({})).toThrow(StorageNoConfigurado);
  });
  it("media pareja de claves es un error, no un rol de IAM", () => {
    expect(() => configStorage({ S3_BUCKET: "b", S3_ACCESS_KEY: "a" })).toThrow(/S3_SECRET_KEY/);
    expect(() => configStorage({ S3_BUCKET: "b", S3_SECRET_KEY: "s" })).toThrow(/S3_ACCESS_KEY/);
  });
  it("MinIO local: endpoint + claves, path-style por defecto y S3_FORCE_PATH_STYLE=0 lo apaga", () => {
    const env = { S3_BUCKET: "b", S3_ENDPOINT: "http://127.0.0.1:54341", S3_ACCESS_KEY: "a", S3_SECRET_KEY: "s" };
    expect(configStorage(env)).toMatchObject({ accessKey: "a", secretKey: "s", pathStyle: true, endpointPublico: "http://127.0.0.1:54341" });
    expect(configStorage({ ...env, S3_FORCE_PATH_STYLE: "0" }).pathStyle).toBe(false);
  });
});

describe("datos ficticios de la demo", () => {
  it("todo es @academia.test (cero datos reales)", () => {
    for (const e of DEMO_EMAILS) expect(e.endsWith("@academia.test")).toBe(true);
  });

  it("las respuestas son válidas para el cuestionario y el scoring vigentes (si cambian, regenera db/demo-datos.ts)", () => {
    expect(CUESTIONARIO_VERSION).toBe("3");
    expect(SCORING_VERSION).toBe("2"); // fijo en scripts/seed-demo.ts
    for (const p of DEMO_PARTICIPANTES) {
      const v = validarRespuestas(p.respuestas);
      expect(v.ok, p.email).toBe(true);
      if (!v.ok) continue;
      expect({ nivel: p.nivel, uso: p.uso, criterio: p.criterio }, p.email).toEqual(calcularNivel(v.respuestas));
      expect(v.respuestas.E1, p.email).toBe(p.area);
      expect(v.respuestas.EMPRESA, p.email).toBe(p.empresa);
    }
  });

  it("al menos un área y una empresa llegan al umbral de 3 personas (el reporte no queda vacío)", () => {
    const cuenta = (campo: "area" | "empresa") => {
      const m = new Map<string, number>();
      for (const p of DEMO_PARTICIPANTES) m.set(p[campo], (m.get(p[campo]) ?? 0) + 1);
      return [...m.values()];
    };
    expect(Math.max(...cuenta("area"))).toBeGreaterThanOrEqual(3);
    expect(Math.max(...cuenta("empresa"))).toBeGreaterThanOrEqual(3);
    // y la gente de áreas sueltas no se puede identificar sola: la supresión complementaria la cubre el reporte
    expect(DEMO_PARTICIPANTES.length).toBeGreaterThanOrEqual(6);
    expect(DEMO_PARTICIPANTES.length).toBeLessThanOrEqual(8);
  });

  it("el reporte de la evaluación real muestra al menos un área y una empresa (umbral de 3)", () => {
    const reporte = construirReporte(
      DEMO_PARTICIPANTES.map((p) => ({ nombre: p.nombre, email: p.email, respuestas: p.respuestas as never })),
    );
    expect(reporte.total).not.toBeNull();
    expect(reporte.grupos.length).toBeGreaterThanOrEqual(1);
    expect(reporte.empresas.length).toBeGreaterThanOrEqual(1);
  });

  it("el progreso, las entregas y los «me trabé» apuntan a retos y pasos que existen", () => {
    // El contenido REAL del repo (los demás tests usan fixtures por CONTENT_DIR).
    const retos = cargarContenido(path.join(process.cwd(), "content")).retos;
    const slug = (k: keyof typeof RETOS_DEMO) => RETOS_DEMO[k].slug;
    for (const k of Object.keys(RETOS_DEMO) as (keyof typeof RETOS_DEMO)[]) {
      const r = retos.find((x) => x.slug === slug(k));
      expect(r, k).toBeDefined();
      expect(r!.id).toBe(RETOS_DEMO[k].id);
      expect(r!.version).toBe(RETOS_DEMO[k].version);
    }
    for (const p of PROGRESO_DEMO) {
      const r = retos.find((x) => x.slug === slug(p.reto))!;
      for (const paso of p.pasos) expect(r.pasos.map((x) => x.id), `${p.persona} ${paso}`).toContain(paso);
      expect(DEMO_EMAILS).toContain(p.persona);
    }
    for (const t of ME_TRABE_DEMO) {
      const r = retos.find((x) => x.slug === slug(t.reto))!;
      expect(r.pasos.map((x) => x.id)).toContain(t.pasoId);
    }
  });

  it("hay una entrega aprobada, una con ajuste pedido (con comentario) y dos «me trabé»; ninguna es imagen", () => {
    expect(ENTREGAS_DEMO.some((e) => e.estado === "aprobada")).toBe(true);
    const ajuste = ENTREGAS_DEMO.filter((e) => e.estado === "ajuste_pedido");
    expect(ajuste.length).toBeGreaterThanOrEqual(1);
    for (const a of ajuste) expect(a.comentario?.trim()).toBeTruthy();
    for (const e of ENTREGAS_DEMO) {
      expect(["texto", "link"]).toContain(e.tipo);
      if (e.tipo === "link") expect(e.contenido.startsWith("https://")).toBe(true);
    }
    expect(ME_TRABE_DEMO).toHaveLength(2);
  });
});

describe("demo pública (sin contraseña, decisión del dueño)", () => {
  const base = { NODE_ENV: "production", MODO_DEMO: "1", AUTH_TEST_PROVIDER: "1" };
  it("con DEMO_PUBLICA=1 la puerta deja pasar sin header", () => {
    expect(decidirPuertaDemo(null, { ...base, DEMO_PUBLICA: "1" })).toBe("pasa");
  });
  it("sin DEMO_PUBLICA sigue pidiendo la contraseña", () => {
    expect(decidirPuertaDemo(null, { ...base, DEMO_PASSWORD: "x".repeat(20) })).toBe("pedir_clave");
  });
  it("DEMO_PUBLICA sin MODO_DEMO no abre nada ni habilita el login de prueba en producción", async () => {
    const { demoPublica, proveedorDePruebaActivo, problemasDeEntorno } = await import("@/lib/auth/entorno");
    const env = { NODE_ENV: "production", DEMO_PUBLICA: "1", AUTH_TEST_PROVIDER: "1" };
    expect(demoPublica(env)).toBe(false);
    expect(proveedorDePruebaActivo(env)).toBe(false);
    expect(problemasDeEntorno(env).some((p) => p.includes("AUTH_TEST_PROVIDER"))).toBe(true);
  });
  it("la demo pública arranca sin DEMO_PASSWORD", async () => {
    const { problemasDeEntorno } = await import("@/lib/auth/entorno");
    expect(problemasDeEntorno({ ...base, DEMO_PUBLICA: "1" }).some((p) => p.includes("DEMO_PASSWORD"))).toBe(false);
  });
});
