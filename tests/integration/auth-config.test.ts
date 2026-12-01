import { createRequire } from "node:module";
import { createServer, type Server } from "node:http";
import { resolve } from "node:path";
import type { AddressInfo } from "node:net";
import { count, eq, sql } from "drizzle-orm";
import NextAuth from "next-auth";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db/index.ts";
import { accounts, events, sessions, users } from "../../db/schema.ts";
import { valorSessionStore } from "../../lib/auth/sesion.ts";
import { iniciarSesionDePrueba } from "../../lib/auth/login-prueba.ts";
import { authOptions as authOptionsEstaticas } from "../../lib/auth/options.ts";
import { cerrarDb, crearEntrada, limpiarBase } from "../helpers/db.ts";
import { cookiesActuales } from "../helpers/next-headers.ts";

const jar = cookiesActuales;
let authOptions = authOptionsEstaticas;

const contar = async (t: typeof users | typeof sessions | typeof events | typeof accounts) =>
  (await getDb().select({ n: count() }).from(t))[0].n;

beforeEach(limpiarBase);
afterAll(cerrarDb);

describe("I1 · la config REAL de next-auth cablea el gate (authOptions.callbacks.signIn)", () => {
  const perfil = (email: string, verificado: boolean) => ({
    user: { id: "x", email },
    account: null,
    profile: { email, email_verified: verificado },
  });
  const signIn = (args: ReturnType<typeof perfil>) =>
    authOptions.callbacks!.signIn!(args as unknown as Parameters<NonNullable<typeof authOptions.callbacks>["signIn"] & object>[0]);

  it("la config exporta un callback signIn", () => {
    expect(typeof authOptions.callbacks?.signIn).toBe("function");
  });

  it("fuera de la allowlist y email_verified=false terminan en /pide-acceso; uno válido entra", async () => {
    await crearEntrada("ana@example.com");
    expect(await signIn(perfil("intruso@example.com", true))).toBe("/pide-acceso");
    expect(await signIn(perfil("ana@example.com", false))).toBe("/pide-acceso");
    expect(await signIn(perfil("  ANA@example.com ", true))).toBe(true);
    expect(await contar(users)).toBe(0);
  });

  it("no hay enlace automático de cuentas por email (I22)", () => {
    const google = authOptions.providers.find((p) => p.id === "google") as unknown as {
      options: { allowDangerousEmailAccountLinking?: boolean };
    };
    expect(google.options.allowDangerousEmailAccountLinking).toBeFalsy();
    expect(authOptions.session?.strategy).toBe("database");
  });
});

describe("I1 · flujo OAuth completo contra el handler real (proveedor simulado, config real)", () => {
  let idp: Server;
  let perfilActual: Record<string, unknown>;
  let base = "";
  let setCookies: string[] = [];
  let sobrescribir: Partial<typeof authOptionsEstaticas> = {};

  beforeAll(async () => {
    idp = createServer((req, res) => {
      res.setHeader("content-type", "application/json");
      if (req.url?.startsWith("/token")) res.end(JSON.stringify({ access_token: "tok", token_type: "Bearer" }));
      else if (req.url?.startsWith("/userinfo")) res.end(JSON.stringify(perfilActual));
      else res.end("{}");
    });
    await new Promise<void>((ok) => idp.listen(0, "127.0.0.1", ok));
    base = `http://127.0.0.1:${(idp.address() as AddressInfo).port}`;
  });
  afterAll(() => new Promise<void>((ok) => idp.close(() => ok())));

  // Misma config que la real, con un OAuth falso en lugar de Google (es lo único que cambia).
  const manejador = () =>
    NextAuth({
      ...authOptions,
      ...sobrescribir,
      providers: [
        {
          id: "falso",
          name: "Falso",
          type: "oauth",
          authorization: { url: `${base}/authorize`, params: { scope: "email" } },
          token: `${base}/token`,
          userinfo: `${base}/userinfo`,
          checks: ["state"],
          clientId: "id",
          clientSecret: "secreto",
          profile: (p: Record<string, string>) => ({ id: p.sub, name: p.name, email: p.email, image: null }),
        },
      ],
    }) as (req: NextRequest, ctx: { params: Promise<{ nextauth: string[] }> }) => Promise<Response>;

  async function llamar(metodo: string, ruta: string, cuerpo?: Record<string, string>) {
    const url = new URL(ruta, "http://localhost:3100");
    const init: RequestInit = { method: metodo };
    if (cuerpo) {
      init.body = new URLSearchParams(cuerpo).toString();
      init.headers = { "content-type": "application/x-www-form-urlencoded" };
    }
    const r = await manejador()(new NextRequest(url, init as never), {
      params: Promise.resolve({ nextauth: url.pathname.replace("/api/auth/", "").split("/") }),
    });
    for (const c of r.headers.getSetCookie()) {
      setCookies.push(c);
      const [par] = c.split(";");
      const i = par.indexOf("=");
      jar.cookies[par.slice(0, i)] = decodeURIComponent(par.slice(i + 1));
    }
    return r;
  }

  async function iniciarFlujo(perfil: Record<string, unknown>, opts: { conservarSesion?: boolean } = {}) {
    const sesionPrevia = Object.fromEntries(Object.entries(jar.cookies).filter(([n]) => n.endsWith("next-auth.session-token")));
    jar.cookies = opts.conservarSesion ? sesionPrevia : {};
    perfilActual = perfil;
    const csrf = (await (await llamar("GET", "/api/auth/csrf")).json()) as { csrfToken: string };
    const signin = await llamar("POST", "/api/auth/signin/falso", { csrfToken: csrf.csrfToken, callbackUrl: "/", json: "true" });
    const { url } = (await signin.json()) as { url: string };
    const state = new URL(url).searchParams.get("state")!;
    const callback = await llamar("GET", `/api/auth/callback/falso?code=abc&state=${encodeURIComponent(state)}`);
    return callback.headers.get("location") ?? "";
  }

  /** Flujo OAuth completo partiendo de un jar EXACTO (cualquier nombre de cookie, incluso basura). */
  async function flujoConCookies(cookiesIniciales: Record<string, string | undefined>, perfil: Record<string, unknown>) {
    jar.cookies = Object.fromEntries(Object.entries(cookiesIniciales).filter(([, v]) => v !== undefined)) as Record<string, string>;
    perfilActual = perfil;
    const csrf = (await (await llamar("GET", "/api/auth/csrf")).json()) as { csrfToken: string };
    const signin = await llamar("POST", "/api/auth/signin/falso", { csrfToken: csrf.csrfToken, callbackUrl: "/", json: "true" });
    const { url } = (await signin.json()) as { url: string };
    const state = new URL(url).searchParams.get("state")!;
    const callback = await llamar("GET", `/api/auth/callback/falso?code=abc&state=${encodeURIComponent(state)}`);
    return callback.headers.get("location") ?? "";
  }

  it("email fuera de la allowlist: termina en /pide-acceso y hay 0 filas en users", async () => {
    const destino = await iniciarFlujo({ sub: "1", email: "intruso@example.com", email_verified: true, name: "I" });
    expect(destino).toContain("/pide-acceso");
    expect(await contar(users)).toBe(0);
    expect(await contar(sessions)).toBe(0);
  });

  it("email_verified=false aunque esté en la allowlist: /pide-acceso y 0 filas", async () => {
    await crearEntrada("ana@example.com");
    const destino = await iniciarFlujo({ sub: "2", email: "ana@example.com", email_verified: false, name: "Ana" });
    expect(destino).toContain("/pide-acceso");
    expect(await contar(users)).toBe(0);
  });

  it("persona en la allowlist y verificada: entra, 1 usuario, 1 sesión en BD y 1 evento login", async () => {
    await crearEntrada("ana@example.com");
    const destino = await iniciarFlujo({ sub: "3", email: "ANA@example.com", email_verified: true, name: "Ana" });
    expect(destino).not.toContain("/pide-acceso");
    expect(destino).not.toContain("error");
    expect(await contar(users)).toBe(1);
    expect(await contar(sessions)).toBe(1);
    expect(await contar(events)).toBe(1);
    expect(jar.cookies["next-auth.session-token"]).toBeTruthy();
  });

  it("m07 · el perfil del proveedor SIN email_verified (o sin email) termina en /pide-acceso y 0 filas", async () => {
    await crearEntrada("ana@example.com");
    const sinCampo = await iniciarFlujo({ sub: "4", email: "ana@example.com", name: "Ana" });
    expect(sinCampo).toContain("/pide-acceso");
    const sinNada = await iniciarFlujo({ sub: "5" });
    expect(sinNada).toContain("/pide-acceso");
    expect(await contar(users)).toBe(0);
    expect(await contar(accounts)).toBe(0);
    expect(await contar(sessions)).toBe(0);
  });

  describe("I24 · enlace de cuentas con sesión abierta", () => {
    const sesionDe = async (email: string) => {
      const [u] = await getDb().select().from(users).where(eq(users.email, email));
      return u;
    };

    it("Ger con sesión abierta y Bea entra con SU Google: no se enlaza nada a Ger y no hay sesión de Ger para Bea", async () => {
      await crearEntrada("ger@example.com", "superadmin");
      await crearEntrada("bea@example.com");
      // 1. Ger entra con su cuenta A (queda enlazada a Ger).
      const destinoGer = await iniciarFlujo({ sub: "cuenta-A", email: "ger@example.com", email_verified: true, name: "Ger" });
      expect(destinoGer).not.toContain("error");
      const ger = await sesionDe("ger@example.com");
      expect(await contar(accounts)).toBe(1);
      const sesionesAntes = await contar(sessions);

      // 2. En ESE navegador (sesión de Ger abierta) entra Bea con la cuenta B.
      const destino = await iniciarFlujo(
        { sub: "cuenta-B", email: "bea@example.com", email_verified: true, name: "Bea" },
        { conservarSesion: true },
      );
      expect(destino).toContain("SesionAbierta");

      // Ninguna fila nueva en accounts, ninguna cuenta B ligada a Ger, ninguna sesión nueva ni usuario Bea.
      expect(await contar(accounts)).toBe(1);
      const deGer = await getDb().select().from(accounts).where(eq(accounts.userId, ger.id));
      expect(deGer.map((a) => a.providerAccountId)).toEqual(["cuenta-A"]);
      expect(await contar(sessions)).toBe(sesionesAntes);
      expect(await sesionDe("bea@example.com")).toBeUndefined();

      // 3. Bea, sin sesión previa, entra como Bea (no como Ger).
      const destinoBea = await iniciarFlujo({ sub: "cuenta-B", email: "bea@example.com", email_verified: true, name: "Bea" });
      expect(destinoBea).not.toContain("error");
      const bea = await sesionDe("bea@example.com");
      expect(bea.id).not.toBe(ger.id);
      const token = jar.cookies["next-auth.session-token"];
      const [fila] = await getDb().select().from(sessions).where(eq(sessions.sessionToken, token));
      expect(fila.userId).toBe(bea.id);
      const deBea = await getDb().select().from(accounts).where(eq(accounts.userId, bea.id));
      expect(deBea.map((a) => a.providerAccountId)).toEqual(["cuenta-B"]);
    });

    it("con sesión abierta y el MISMO email del perfil, el login sigue funcionando", async () => {
      await crearEntrada("ger@example.com", "superadmin");
      await iniciarFlujo({ sub: "cuenta-A", email: "ger@example.com", email_verified: true, name: "Ger" });
      const destino = await iniciarFlujo(
        { sub: "cuenta-A", email: "GER@example.com", email_verified: true, name: "Ger" },
        { conservarSesion: true },
      );
      expect(destino).not.toContain("error");
      expect(destino).not.toContain("/pide-acceso");
    });

    const BEA = { sub: "cuenta-B", email: "bea@example.com", email_verified: true, name: "Bea" };
    const cuentasDe = async (email: string) => {
      const u = await sesionDe(email);
      if (!u) return [];
      return (await getDb().select().from(accounts).where(eq(accounts.userId, u.id))).map((a) => a.providerAccountId);
    };
    /** Ger entra con la cuenta A; devuelve el token de su sesión. */
    async function gerConSesion() {
      await crearEntrada("ger@example.com", "superadmin");
      await crearEntrada("bea@example.com");
      await iniciarFlujo({ sub: "cuenta-A", email: "ger@example.com", email_verified: true, name: "Ger" });
      return jar.cookies["next-auth.session-token"] ?? jar.cookies["__Secure-next-auth.session-token"];
    }
    /** Tras el ataque: Ger sigue con solo la cuenta A y no hay usuario ni sesión nuevos para Bea. */
    async function afirmarSinEnlace(destino: string) {
      expect(destino).toContain("error=");
      expect(await cuentasDe("ger@example.com")).toEqual(["cuenta-A"]);
      expect(await contar(accounts)).toBe(1);
      expect(await sesionDe("bea@example.com")).toBeUndefined();
    }
    async function enProduccionConfig<T>(fn: () => Promise<T>): Promise<T> {
      vi.resetModules();
      vi.stubEnv("NODE_ENV", "production");
      try {
        authOptions = (await import("../../lib/auth/options.ts")).authOptions;
        return await fn();
      } finally {
        vi.unstubAllEnvs();
        (process.env as Record<string, string>).NODE_ENV = "test";
        authOptions = authOptionsEstaticas;
      }
    }

    it("camino (a) · desarrollo: cookie basura con la otra variante de nombre ANTES de la real", async () => {
      const t = await gerConSesion();
      const destino = await flujoConCookies({ "__Secure-next-auth.session-token": "basura", "next-auth.session-token": t }, BEA);
      await afirmarSinEnlace(destino);
      expect(destino).toContain("SesionAbierta");
    });

    it("camino (a) · producción: basura sin prefijo ANTES de la real `__Secure-`", async () => {
      await enProduccionConfig(async () => {
        await crearEntrada("ger@example.com", "superadmin");
        await crearEntrada("bea@example.com");
        await flujoConCookies({}, { sub: "cuenta-A", email: "ger@example.com", email_verified: true, name: "Ger" });
        const t = jar.cookies["__Secure-next-auth.session-token"];
        expect(t).toBeTruthy();
        const destino = await flujoConCookies({ "next-auth.session-token": "basura", "__Secure-next-auth.session-token": t }, BEA);
        await afirmarSinEnlace(destino);
        expect(destino).toContain("SesionAbierta");
      });
    });

    it("camino (b) · la sesión de Ger solo como `next-auth.session-token.0` (troceada), dev y producción", async () => {
      const t = await gerConSesion();
      const d1 = await flujoConCookies({ "next-auth.session-token.0": t }, BEA);
      await afirmarSinEnlace(d1);
      expect(d1).toContain("SesionAbierta");
      await limpiarBase();
      await enProduccionConfig(async () => {
        await crearEntrada("ger@example.com", "superadmin");
        await crearEntrada("bea@example.com");
        await flujoConCookies({}, { sub: "cuenta-A", email: "ger@example.com", email_verified: true, name: "Ger" });
        const tp = jar.cookies["__Secure-next-auth.session-token"];
        const d2 = await flujoConCookies({ "__Secure-next-auth.session-token.0": tp }, BEA);
        await afirmarSinEnlace(d2);
        expect(d2).toContain("SesionAbierta");
      });
    });

    /** Parte el token en 3 trozos y los devuelve en desorden (`.2`, `.0`, `.1`), como los puede mandar un navegador. */
    const troceado = (t: string, nombre = "next-auth.session-token") => {
      expect(t.length).toBeGreaterThanOrEqual(36);
      return { [`${nombre}.2`]: t.slice(24), [`${nombre}.0`]: t.slice(0, 12), [`${nombre}.1`]: t.slice(12, 24) };
    };

    it("camino (b) · la sesión de Ger troceada en VARIOS `.N` desordenados (`.2`, `.0`, `.1`), dev y producción", async () => {
      const t = await gerConSesion();
      const d1 = await flujoConCookies(troceado(t), BEA);
      await afirmarSinEnlace(d1);
      expect(d1).toContain("SesionAbierta");
      await limpiarBase();
      await enProduccionConfig(async () => {
        await crearEntrada("ger@example.com", "superadmin");
        await crearEntrada("bea@example.com");
        await flujoConCookies({}, { sub: "cuenta-A", email: "ger@example.com", email_verified: true, name: "Ger" });
        const tp = jar.cookies["__Secure-next-auth.session-token"];
        const d2 = await flujoConCookies(troceado(tp, "__Secure-next-auth.session-token"), BEA);
        await afirmarSinEnlace(d2);
        expect(d2).toContain("SesionAbierta");
      });
    });

    it("estructural SOLA · con el chequeo del callback apagado, el enlace igual falla (unique + linkAccount)", async () => {
      sobrescribir = { callbacks: { ...authOptions.callbacks, signIn: async () => true } };
      try {
        const t = await gerConSesion();
        for (const cookies of [
          { "next-auth.session-token": t },
          { "__Secure-next-auth.session-token": "basura", "next-auth.session-token": t },
          { "next-auth.session-token.0": t },
        ]) {
          const destino = await flujoConCookies(cookies, BEA);
          await afirmarSinEnlace(destino);
          // next-auth envuelve el error del adapter: termina en su página de error (= /ingresar,
          // ver `pages.error`) con `error=Callback`, no en un 500. El copy lo cubre el e2e.
          expect(destino).toContain("/api/auth/error?error=Callback");
        }
      } finally {
        sobrescribir = {};
      }
    });

    it("estructural SOLA · la base misma rechaza una 2.ª cuenta del mismo proveedor para el mismo usuario (unique)", async () => {
      await gerConSesion();
      const ger = await sesionDe("ger@example.com");
      await expect(
        getDb().insert(accounts).values({ userId: ger.id, type: "oauth", provider: "falso", providerAccountId: "otra" }),
      ).rejects.toThrow();
    });

    it("lectura SOLA · sin unique ni chequeo en linkAccount, el callback igual rechaza los caminos (a) y (b)", async () => {
      const adapterSinDefensa = {
        ...authOptions.adapter!,
        linkAccount: async (c: { userId: string; type: string; provider: string; providerAccountId: string }) => {
          await getDb().insert(accounts).values({ userId: c.userId, type: c.type, provider: c.provider, providerAccountId: c.providerAccountId });
        },
      };
      try {
        sobrescribir = { adapter: adapterSinDefensa as never };
        await getDb().execute(sql`alter table accounts drop constraint if exists accounts_user_id_provider_unique`);
        const t = await gerConSesion();
        for (const cookies of [
          { "__Secure-next-auth.session-token": "basura", "next-auth.session-token": t },
          { "next-auth.session-token.0": t },
          { "next-auth.session-token": t },
          troceado(t),
        ]) {
          const destino = await flujoConCookies(cookies, BEA);
          await afirmarSinEnlace(destino);
          expect(destino).toContain("SesionAbierta");
        }
      } finally {
        sobrescribir = {};
        await limpiarBase();
        await getDb().execute(sql`alter table accounts drop constraint if exists accounts_user_id_provider_unique`);
        await getDb().execute(sql`alter table accounts add constraint accounts_user_id_provider_unique unique (user_id, provider)`);
      }
    });

    it("usuario SIN cuenta aún (creado por el login de prueba) + sesión ajena y cookies trucadas: tampoco enlaza", async () => {
      await crearEntrada("ger@example.com", "superadmin");
      await crearEntrada("bea@example.com");
      const r = await iniciarSesionDePrueba({ email: "ger@example.com" });
      if (!r.ok) throw new Error("login de prueba falló");
      expect(await contar(accounts)).toBe(0);
      for (const cookies of [
        { "next-auth.session-token": r.sessionToken },
        { "__Secure-next-auth.session-token": "basura", "next-auth.session-token.0": r.sessionToken },
      ]) {
        const destino = await flujoConCookies(cookies, BEA);
        expect(destino).toContain("error=");
        expect(await contar(accounts)).toBe(0);
        expect(await sesionDe("bea@example.com")).toBeUndefined();
      }
    });

    describe("usuario SIN cuenta aún: `linkAccount` mira el email del id_token (hueco cuando las cookies fallan)", () => {
      const idToken = (email: string) => `cab.${Buffer.from(JSON.stringify({ email })).toString("base64url")}.firma`;
      const cuenta = (userId: string, sub: string, email?: string) => ({
        userId,
        type: "oauth" as const,
        provider: "google",
        providerAccountId: sub,
        ...(email ? { id_token: idToken(email) } : {}),
      });

      it("el id_token con OTRO email que el del usuario destino se rechaza; con el mismo email se enlaza", async () => {
        await crearEntrada("ger@example.com", "superadmin");
        const r = await iniciarSesionDePrueba({ email: "ger@example.com" });
        if (!r.ok) throw new Error("login de prueba falló");
        const adapter = authOptions.adapter!;
        await expect(adapter.linkAccount!(cuenta(r.userId, "cuenta-B", "bea@example.com"))).rejects.toThrow();
        expect(await contar(accounts)).toBe(0);
        await adapter.linkAccount!(cuenta(r.userId, "cuenta-A", " GER@example.com "));
        expect(await contar(accounts)).toBe(1);
      });

      it("linkAccount EN PARALELO para el mismo usuario y proveedor: exactamente 1 resuelve, el resto se rechaza y queda 1 sola fila", async () => {
        await crearEntrada("ger@example.com", "superadmin");
        const r = await iniciarSesionDePrueba({ email: "ger@example.com" });
        if (!r.ok) throw new Error("login de prueba falló");
        const adapter = authOptions.adapter!;
        // Varias rondas y varios enlaces por ronda: la carrera real entre el SELECT de "ya tiene
        // cuenta" y el INSERT solo la frena el unique (user_id, provider), y un `onConflictDoNothing`
        // sin target se tragaría ese error devolviendo OK sin guardar nada.
        for (let ronda = 0; ronda < 15; ronda++) {
          await getDb().delete(accounts);
          const resultados = await Promise.allSettled(
            Array.from({ length: 6 }, (_, i) => adapter.linkAccount!(cuenta(r.userId, `cuenta-${ronda}-${i}`))),
          );
          expect(resultados.filter((x) => x.status === "fulfilled"), `ronda ${ronda}`).toHaveLength(1);
          expect(resultados.filter((x) => x.status === "rejected"), `ronda ${ronda}`).toHaveLength(5);
          expect(await contar(accounts), `ronda ${ronda}`).toBe(1);
        }
      });

      it("un usuario que ya tiene una cuenta de ese proveedor no puede enlazar otra (aunque no haya id_token)", async () => {
        await crearEntrada("ger@example.com", "superadmin");
        const r = await iniciarSesionDePrueba({ email: "ger@example.com" });
        if (!r.ok) throw new Error("login de prueba falló");
        const adapter = authOptions.adapter!;
        await adapter.linkAccount!(cuenta(r.userId, "cuenta-A"));
        await expect(adapter.linkAccount!(cuenta(r.userId, "cuenta-B"))).rejects.toThrow();
        expect(await contar(accounts)).toBe(1);
      });
    });

    it("regresión · usuario nuevo: entra la primera vez y su cuenta queda enlazada; entra otra vez (sin y con sesión) con la misma cuenta", async () => {
      await crearEntrada("ana@example.com");
      const perfil = { sub: "ana-1", email: "ana@example.com", email_verified: true, name: "Ana" };
      const d1 = await flujoConCookies({}, perfil);
      expect(d1).not.toContain("error");
      expect(await cuentasDe("ana@example.com")).toEqual(["ana-1"]);
      const d2 = await flujoConCookies({}, perfil);
      expect(d2).not.toContain("error");
      const t = jar.cookies["next-auth.session-token"];
      const d3 = await flujoConCookies({ "next-auth.session-token": t }, perfil);
      expect(d3).not.toContain("error");
      expect(await cuentasDe("ana@example.com")).toEqual(["ana-1"]);
    });

    it("regresión · misma persona con sesión abierta pero OTRA cuenta de Google del mismo proveedor: error claro, sin enlazar", async () => {
      await crearEntrada("ana@example.com");
      await flujoConCookies({}, { sub: "ana-1", email: "ana@example.com", email_verified: true, name: "Ana" });
      const t = jar.cookies["next-auth.session-token"];
      const destino = await flujoConCookies({ "next-auth.session-token": t }, { sub: "ana-2", email: "ana@example.com", email_verified: true, name: "Ana" });
      expect(destino).toContain("error=Callback");
      expect(await cuentasDe("ana@example.com")).toEqual(["ana-1"]);
    });

    it("valorSessionStore replica el SessionStore REAL de next-auth (nombre exacto, trozos .N, prefijos)", async () => {
      // El paquete no exporta ese archivo (por eso se replica); se carga por ruta solo para comparar.
      const { SessionStore } = createRequire(import.meta.url)(resolve("node_modules/next-auth/core/lib/cookie.js")) as {
        SessionStore: new (o: { name: string; options: object }, req: { cookies: Record<string, string> }, l: unknown) => { value: string };
      };
      const casos: Record<string, string>[] = [
        { "next-auth.session-token": "abc" },
        { "next-auth.session-token.1": "B", "next-auth.session-token.0": "A", "next-auth.session-token.2": "C" },
        { "__Secure-next-auth.session-token": "X", "next-auth.session-token": "Y" },
        { "next-auth.session-token.0": "solo", otra: "z" },
      ];
      for (const jarCaso of casos) {
        const lista = Object.entries(jarCaso).map(([name, value]) => ({ name, value }));
        for (const nombre of ["next-auth.session-token", "__Secure-next-auth.session-token"]) {
          const real = new SessionStore({ name: nombre, options: {} }, { cookies: jarCaso }, { debug() {} }).value;
          expect(valorSessionStore(lista, nombre)).toBe(real);
        }
      }
    });
  });

  describe("I25 · atributos de las cookies (config real; NODE_ENV simulado)", () => {
    const atributos = (c: string) => c.split(";").map((x) => x.trim());
    const nombre = (c: string) => atributos(c)[0].split("=")[0];

    function verificar(cookie: string, produccion: boolean) {
      const a = atributos(cookie).map((x) => x.toLowerCase());
      expect(a, cookie).toContain("httponly");
      expect(a, cookie).toContain("samesite=lax");
      expect(a, cookie).toContain("path=/");
      if (produccion) {
        expect(a, cookie).toContain("secure");
        expect(nombre(cookie), cookie).toMatch(/^__(Secure|Host)-/);
      } else {
        expect(a, cookie).not.toContain("secure");
      }
    }

    async function recorrer() {
      await crearEntrada("ana@example.com");
      setCookies = [];
      await iniciarFlujo({ sub: "c1", email: "ana@example.com", email_verified: true, name: "Ana" });
      const nombres = setCookies.map(nombre);
      return { cookies: [...setCookies], nombres };
    }

    it("desarrollo/test: todas las cookies que emite next-auth van HttpOnly + SameSite=Lax (sin Secure)", async () => {
      const { cookies, nombres } = await recorrer();
      expect(nombres).toContain("next-auth.session-token");
      expect(nombres).toContain("next-auth.csrf-token");
      for (const c of cookies) verificar(c, false);
    });

    it("producción (NODE_ENV=production, NEXTAUTH_URL http): sesión y demás cookies salen Secure con prefijo, aunque la URL no sea https", async () => {
      vi.resetModules();
      vi.stubEnv("NODE_ENV", "production");
      try {
        authOptions = (await import("../../lib/auth/options.ts")).authOptions;
        expect(process.env.NEXTAUTH_URL).toMatch(/^http:/);
        const { cookies, nombres } = await recorrer();
        expect(nombres).toContain("__Secure-next-auth.session-token");
        expect(nombres).toContain("__Host-next-auth.csrf-token");
        expect(nombres).toContain("__Secure-next-auth.state");
        for (const c of cookies) verificar(c, true);
      } finally {
        vi.unstubAllEnvs();
        (process.env as Record<string, string>).NODE_ENV = "test";
        authOptions = authOptionsEstaticas;
      }
    });
  });
});
