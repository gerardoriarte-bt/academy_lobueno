import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { getDb } from "../../db/index.ts";
import { entregas, events } from "../../db/schema.ts";
import { enviarEntrega } from "../../lib/entregas/index.ts";
import { urlFirmada, VIDA_URL_FIRMADA_SEG } from "../../lib/storage/index.ts";
import { cerrarDb, limpiarBase, personaConSesion, retoDePrueba, uuid } from "../helpers/db.ts";
import { aBlob, contiene, jpegConExif, MARCA, pngConMetadatos, webpConExif } from "../helpers/imagenes.ts";
import { claves, objetoExiste, vaciarBucket } from "../helpers/storage.ts";

// Contenido REAL: reto 1 (texto) y reto 2 (imagen, se abre al entregar el 1).
const R1 = "prompts-que-sirven";
const R2 = "tu-primer-bot";

// Literal a propósito: si alguien cambia la constante de la app, este test lo nota.
const MAX_BYTES_IMAGEN = 5 * 1024 * 1024;

beforeEach(async () => {
  await limpiarBase();
  await vaciarBucket();
});
afterAll(cerrarDb);

type Persona = Awaited<ReturnType<typeof personaConSesion>>;

async function entregarTexto(p: Persona, slug = R1) {
  const m = await import("../../app/api/retos/[slug]/entrega/route.ts");
  return m.POST(
    new Request(`http://localhost/api/retos/${slug}/entrega`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie: p.cookie },
      body: JSON.stringify({ contenido: "Mi mejor prompt, porque pide un formato", intento: uuid() }),
    }),
    { params: Promise.resolve({ slug }) } as never,
  );
}

async function subir(
  p: Persona,
  archivo: Blob | string | null,
  opciones: { nombre?: string; intento?: string; slug?: string; cookie?: string | null } = {},
) {
  const slug = opciones.slug ?? R2;
  const m = await import("../../app/api/retos/[slug]/entrega/route.ts");
  const datos = new FormData();
  if (typeof archivo === "string") datos.set("archivo", archivo);
  else if (archivo !== null) datos.set("archivo", archivo, opciones.nombre ?? "captura.png");
  datos.set("intento", opciones.intento ?? uuid());
  const headers: Record<string, string> = {};
  const cookie = opciones.cookie === undefined ? p.cookie : opciones.cookie;
  if (cookie) headers.cookie = cookie;
  return m.POST(new Request(`http://localhost/api/retos/${slug}/entrega`, { method: "POST", headers, body: datos }), {
    params: Promise.resolve({ slug }),
  } as never);
}

/** Una persona con el reto 1 entregado (el 2, de imagen, queda abierto). */
async function personaConR2Abierto(email = "ana@academia.test") {
  const p = await personaConSesion(email);
  expect((await entregarTexto(p)).status).toBe(201);
  return p;
}

async function leerRuta(
  ruta: "" | "/archivo",
  id: string,
  cookie?: string,
): Promise<Response> {
  const m =
    ruta === ""
      ? await import("../../app/api/entregas/[id]/route.ts")
      : await import("../../app/api/entregas/[id]/archivo/route.ts");
  return m.GET(new Request(`http://localhost/api/entregas/${id}${ruta}`, { headers: cookie ? { cookie } : {} }), {
    params: Promise.resolve({ id }),
  } as never);
}

describe("I19 · una captura válida se guarda SIN metadatos en el bucket privado", () => {
  const casos = [
    ["PNG", () => pngConMetadatos(), "image/png", "png"],
    ["JPG", () => jpegConExif(), "image/jpeg", "jpg"],
    ["WebP", () => webpConExif(), "image/webp", "webp"],
  ] as const;

  for (const [nombre, crear, mime, ext] of casos) {
    it(`${nombre} con GPS: 201, el objeto guardado no trae la marca y se sirve con el tipo correcto`, async () => {
      const p = await personaConR2Abierto();
      const original = crear();
      expect(contiene(original, MARCA)).toBe(true);
      const r = await subir(p, aBlob(original, mime), { nombre: `foto.${ext}` });
      expect(r.status).toBe(201);

      const [f] = await getDb().select().from(entregas).where(eq(entregas.retoSlug, R2));
      expect(f).toMatchObject({ userId: p.userId, tipo: "imagen", estado: "enviada" });
      expect(f.contenido).toMatch(new RegExp(`^entregas/${p.userId}/[0-9a-f-]{36}\\.${ext}$`));

      // Lo que quedó en el bucket (pedido como el dueño, por la URL firmada):
      const redir = await leerRuta("/archivo", f.id, p.cookie);
      expect(redir.status).toBe(307);
      const servido = await fetch(redir.headers.get("location")!);
      expect(servido.status).toBe(200);
      expect(servido.headers.get("content-type")).toBe(mime);
      const bytes = new Uint8Array(await servido.arrayBuffer());
      expect(contiene(bytes, MARCA)).toBe(false);
      expect(bytes.length).toBeLessThan(original.length);
    });
  }

  it("la extensión y el Content-Type MIENTEN: un HTML llamado captura.png se rechaza (415) y no queda nada", async () => {
    const p = await personaConR2Abierto();
    const html = new Blob(["<html><script>alert(document.cookie)</script></html>"], { type: "image/png" });
    const r = await subir(p, html, { nombre: "captura.png" });
    expect(r.status).toBe(415);
    expect(await r.json()).toMatchObject({ motivo: "formato_no_permitido" });
    const svg = new Blob(['<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>'], { type: "image/webp" });
    expect((await subir(p, svg, { nombre: "x.webp" })).status).toBe(415);
    expect(await getDb().select().from(entregas).where(eq(entregas.retoSlug, R2))).toHaveLength(0);
    expect(await claves()).toHaveLength(0);
  });

  it("un archivo de más de 5 MB se rechaza (413) y no queda nada; uno de 5 MB justos pasa", async () => {
    const p = await personaConR2Abierto();
    const base = pngConMetadatos();
    const grande = pngConMetadatos({ relleno: MAX_BYTES_IMAGEN - base.length + 1 });
    const r = await subir(p, aBlob(grande, "image/png"));
    expect(r.status).toBe(413);
    expect(await r.json()).toMatchObject({ motivo: "archivo_muy_grande" });
    expect(await getDb().select().from(entregas).where(eq(entregas.retoSlug, R2))).toHaveLength(0);
    expect(await claves()).toHaveLength(0);

    const justo = pngConMetadatos({ relleno: MAX_BYTES_IMAGEN - base.length });
    expect((await subir(p, aBlob(justo, "image/png"))).status).toBe(201);
  });

  it("sin archivo o con un campo que no es archivo: 422, no guarda nada", async () => {
    const p = await personaConR2Abierto();
    expect((await subir(p, null)).status).toBe(422);
    expect((await subir(p, "soy texto, no un archivo")).status).toBe(422);
    expect(await getDb().select().from(entregas).where(eq(entregas.retoSlug, R2))).toHaveLength(0);
  });

  it("una imagen rota (firma buena, estructura mala) se rechaza", async () => {
    const p = await personaConR2Abierto();
    const rota = aBlob(pngConMetadatos().subarray(0, 40), "image/png");
    const r = await subir(p, rota);
    expect(r.status).toBe(422);
    expect(await r.json()).toMatchObject({ motivo: "archivo_danado" });
    expect(await claves()).toHaveLength(0);
  });

  it("emite UN evento `entrega_enviada` (tipo imagen) y la subida repetida con el mismo intento no duplica nada", async () => {
    const p = await personaConR2Abierto();
    const intento = uuid();
    const png = aBlob(pngConMetadatos(), "image/png");
    const r = await Promise.all([1, 2, 3].map(() => subir(p, png, { intento })));
    expect(r.map((x) => x.status).sort()).toEqual([200, 200, 201]);
    expect(await getDb().select().from(entregas).where(eq(entregas.retoSlug, R2))).toHaveLength(1);
    const evs = await getDb().select().from(events).where(eq(events.retoId, R2));
    expect(evs.filter((e) => e.tipo === "entrega_enviada")).toHaveLength(1);
    expect(evs.find((e) => e.tipo === "entrega_enviada")?.props).toEqual({ tipo: "imagen" });
    expect(await claves()).toHaveLength(1);
  });
});

describe("I19 · el bucket es privado: solo se sirve con URL firmada de vida corta", () => {
  async function conCaptura() {
    const p = await personaConR2Abierto();
    await subir(p, aBlob(pngConMetadatos(), "image/png"));
    const [f] = await getDb().select().from(entregas).where(eq(entregas.retoSlug, R2));
    return { p, f };
  }

  it("la URL firmada trae firma y vence en 60 segundos; sin firma, con la firma alterada o sin credenciales, NO se sirve", async () => {
    const { p, f } = await conCaptura();
    const redir = await leerRuta("/archivo", f.id, p.cookie);
    const url = new URL(redir.headers.get("location")!);
    expect(url.searchParams.get("X-Amz-Signature")).toMatch(/^[0-9a-f]{64}$/);
    expect(Number(url.searchParams.get("X-Amz-Expires"))).toBe(VIDA_URL_FIRMADA_SEG);
    expect(VIDA_URL_FIRMADA_SEG).toBeLessThanOrEqual(300);
    expect(redir.headers.get("cache-control")).toBe("no-store");
    expect((await fetch(url)).status).toBe(200);

    const sinFirma = new URL(url);
    sinFirma.search = "";
    expect((await fetch(sinFirma)).status).toBe(403); // el objeto NO es público

    const alterada = new URL(url);
    alterada.searchParams.set("X-Amz-Signature", "0".repeat(64));
    expect((await fetch(alterada)).status).toBe(403);

    const otraClave = new URL(url);
    otraClave.pathname = otraClave.pathname.replace(/\.png$/, "x.png");
    expect((await fetch(otraClave)).status).toBe(403);

    const bucket = new URL(url);
    bucket.pathname = bucket.pathname.split("/").slice(0, 2).join("/") + "/";
    expect((await fetch(bucket)).status).toBe(403); // el listado del bucket tampoco es público
  });

  it("una URL firmada VENCE: con 1 segundo de vida, a los 2,5 s ya no sirve", async () => {
    const { f } = await conCaptura();
    const url = await urlFirmada(f.contenido, 1);
    expect((await fetch(url)).status).toBe(200);
    await new Promise((r) => setTimeout(r, 2500));
    expect((await fetch(url)).status).toBe(403);
  });
});

describe("I3 · solo el dueño y el superadmin leen una entrega o su captura (en el servidor)", () => {
  async function escenario() {
    const ana = await personaConR2Abierto("ana@academia.test");
    await subir(ana, aBlob(pngConMetadatos(), "image/png"));
    const bea = await personaConSesion("bea@academia.test");
    const ger = await personaConSesion("ger@academia.test", "superadmin");
    const [captura] = await getDb().select().from(entregas).where(eq(entregas.retoSlug, R2));
    const [texto] = await getDb().select().from(entregas).where(eq(entregas.retoSlug, R1));
    return { ana, bea, ger, captura, texto };
  }

  it("GET /api/entregas/:id: el dueño y el superadmin la ven; OTRA persona recibe 404 sin ningún dato; sin sesión, 401", async () => {
    const { ana, bea, ger, texto } = await escenario();
    const dueno = await leerRuta("", texto.id, ana.cookie);
    expect(dueno.status).toBe(200);
    expect(await dueno.json()).toMatchObject({ id: texto.id, tipo: "texto", contenido: "Mi mejor prompt, porque pide un formato" });
    expect((await leerRuta("", texto.id, ger.cookie)).status).toBe(200);

    const ajena = await leerRuta("", texto.id, bea.cookie);
    expect(ajena.status).toBe(404);
    const cuerpo = JSON.stringify(await ajena.json());
    expect(cuerpo).not.toContain("Mi mejor prompt");
    expect(cuerpo).not.toContain(ana.userId);
    expect((await leerRuta("", texto.id)).status).toBe(401);
  });

  it("GET /api/entregas/:id/archivo: dueño y superadmin reciben la URL firmada; otra persona NO recibe ninguna URL", async () => {
    const { ana, bea, ger, captura } = await escenario();
    for (const quien of [ana, ger]) {
      const r = await leerRuta("/archivo", captura.id, quien.cookie);
      expect(r.status).toBe(307);
      expect(r.headers.get("location")).toContain("X-Amz-Signature=");
    }
    const ajena = await leerRuta("/archivo", captura.id, bea.cookie);
    expect(ajena.status).toBe(404);
    expect(ajena.headers.get("location")).toBeNull();
    expect((await leerRuta("/archivo", captura.id)).status).toBe(401);
    // Y la captura de OTRA no se pide con el id de la propia.
    expect((await leerRuta("/archivo", uuid(), bea.cookie)).status).toBe(404);
    expect((await leerRuta("/archivo", "no-es-un-uuid", bea.cookie)).status).toBe(404);
  });

  it("el archivo de una entrega de TEXTO no tiene captura: 404 aun para el dueño", async () => {
    const { ana, texto } = await escenario();
    expect((await leerRuta("/archivo", texto.id, ana.cookie)).status).toBe(404);
  });

  it("el dueño NO obtiene el objeto de otra persona aunque adivine su clave: la clave nunca sale de la API", async () => {
    const { ana, captura } = await escenario();
    const cuerpo = JSON.stringify(await (await leerRuta("", captura.id, ana.cookie)).json());
    expect(cuerpo).not.toContain(captura.contenido);
    expect(cuerpo).toContain(`/api/entregas/${captura.id}/archivo`);
  });

  it("un participante degradado o desactivado pierde el acceso en la siguiente request (la sesión se lee de la base)", async () => {
    const { ana, captura } = await escenario();
    const { getDb: db } = await import("../../db/index.ts");
    const { allowlist } = await import("../../db/schema.ts");
    await db().update(allowlist).set({ activo: false }).where(eq(allowlist.email, "ana@academia.test"));
    expect((await leerRuta("/archivo", captura.id, ana.cookie)).status).toBe(401);
  });
});

describe("I19 · link solo https; texto sin tocar (se escapa al mostrarlo)", () => {
  const reto = retoDePrueba("rl", 1, ["a"], { entrega: { tipo: "link" } });

  it("rechaza javascript:, data:, http:, vbscript:, protocolo relativo y mayúsculas disfrazadas; acepta https", async () => {
    const p = await personaConSesion("ana@academia.test");
    const malos = [
      "javascript:alert(1)",
      "JAVASCRIPT:alert(1)",
      " javascript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "vbscript:msgbox(1)",
      "http://inseguro.test/doc",
      "//evil.test/doc",
      "ftp://evil.test/doc",
      "file:///etc/passwd",
      "https",
      "",
    ];
    for (const contenido of malos) {
      const r = await enviarEntrega({ userId: p.userId, reto, contenido, intento: uuid() });
      expect(r.ok, contenido).toBe(false);
    }
    expect(await getDb().select().from(entregas)).toHaveLength(0);
    expect(await enviarEntrega({ userId: p.userId, reto, contenido: " https://ejemplo.test/doc?a=1 ", intento: uuid() })).toEqual({ ok: true, creada: true });
    const [f] = await getDb().select().from(entregas);
    expect(f.contenido).toBe("https://ejemplo.test/doc?a=1");
  });

  it("el texto con HTML se guarda tal cual (sin interpretarlo): lo escapa quien lo muestra", async () => {
    const p = await personaConSesion("ana@academia.test");
    const m = await import("../../app/api/retos/[slug]/entrega/route.ts");
    const peligro = '<img src=x onerror="alert(1)"><script>alert(2)</script>';
    const r = await m.POST(
      new Request(`http://localhost/api/retos/${R1}/entrega`, {
        method: "POST",
        headers: { "content-type": "application/json", cookie: p.cookie },
        body: JSON.stringify({ contenido: peligro, intento: uuid() }),
      }),
      { params: Promise.resolve({ slug: R1 }) } as never,
    );
    expect(r.status).toBe(201);
    const [f] = await getDb().select().from(entregas);
    expect(f.contenido).toBe(peligro);
  });
});

describe("storage no disponible: error claro y nada a medias", () => {
  it("si el bucket no responde, 503 con mensaje y no se crea la entrega", async () => {
    const p = await personaConR2Abierto();
    const antes = process.env.S3_ENDPOINT;
    process.env.S3_ENDPOINT = "http://127.0.0.1:9"; // puerto cerrado
    try {
      const r = await subir(p, aBlob(pngConMetadatos(), "image/png"));
      expect(r.status).toBe(503);
      expect((await r.json()).error).toContain("No pudimos guardar tu captura");
    } finally {
      process.env.S3_ENDPOINT = antes;
    }
    expect(await getDb().select().from(entregas).where(eq(entregas.retoSlug, R2))).toHaveLength(0);
    expect(await objetoExiste("x")).toBe(false);
  }, 30_000);
});
