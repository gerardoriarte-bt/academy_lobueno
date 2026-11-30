import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { cargarContenido } from "@/lib/content/cargar";
import { remarkRetos } from "@/lib/content/remark-retos";

/**
 * I8 (el reto no valida → falla) e I9 (link interno roto → falla).
 * Cada fixture inválido es el reto `valido.mdx` con UNA sola rotura: si el validador deja
 * de mirar esa regla, el caso pasa a verde y el test se pone rojo.
 */

const RAIZ = process.cwd();
const FIXTURES = path.join(RAIZ, "tests/fixtures/contenido");
const PUBLIC = path.join(RAIZ, "public");
const tmps: string[] = [];

/** Arma un árbol content/ mínimo (un reto + el glosario real) y lo carga. */
function armar(caso: string, nombreArchivo = "tronco-comun-01-valido.mdx") {
  const dir = mkdtempSync(path.join(tmpdir(), "academia-contenido-"));
  tmps.push(dir);
  mkdirSync(path.join(dir, "retos"));
  copyFileSync(path.join(FIXTURES, `${caso}.mdx`), path.join(dir, "retos", nombreArchivo));
  copyFileSync(path.join(RAIZ, "content/glosario.yml"), path.join(dir, "glosario.yml"));
  return dir;
}
function cargar(caso: string, nombreArchivo?: string) {
  return cargarContenido(armar(caso, nombreArchivo), PUBLIC);
}
afterAll(() => tmps.forEach((d) => rmSync(d, { recursive: true, force: true })));

describe("I8 · el schema del reto", () => {
  it("el fixture válido pasa (si no, los casos rotos no prueban nada)", () => {
    const r = cargar("valido");
    expect(r.errores).toEqual([]);
    expect(r.retos).toHaveLength(1);
    expect(r.retos[0].pasos.map((p) => p.id)).toEqual(["primero", "segundo"]);
  });

  const ROTOS: [string, string, string | RegExp][] = [
    ["un paso sin <DeberiasVer>", "sin-deberias-ver", /exactamente un <DeberiasVer> \(tiene 0\)/],
    ["un paso con dos <DeberiasVer>", "dos-deberias-ver", /exactamente un <DeberiasVer> \(tiene 2\)/],
    ["un id de paso repetido", "id-paso-repetido", /id de paso «primero» está repetido/],
    ["una categoría inventada", "categoria-inventada", /frontmatter · categoria/],
    ["antes_de_empezar vacío", "antes-vacio", /antes_de_empezar.*al menos 1/],
    ["antes_de_empezar con 5 ítems", "antes-cinco", /antes_de_empezar.*máximo 4/],
    ["un recurso con URL inválida", "recurso-url-invalida", /recursos\.1\.url.*URL https válida/],
    ["un componente que no existe", "componente-desconocido", /Componente no permitido <Boton>/],
    ["un término que no está en el glosario", "termino-sin-glosario", /«termino-que-no-existe» no está en content\/glosario\.yml/],
  ];
  for (const [nombre, caso, esperado] of ROTOS) {
    it(`rechaza ${nombre}`, () => {
      const r = cargar(caso);
      expect(r.errores.length).toBeGreaterThan(0);
      expect(r.errores.map((e) => e.mensaje).join("\n")).toMatch(esperado);
      expect(r.errores.every((e) => e.tipo === "schema")).toBe(true);
      expect(r.retos).toHaveLength(0);
    });
  }

  it("rechaza un nombre de archivo que no coincide con el frontmatter", () => {
    // orden 7 en el archivo vs orden 1 en el frontmatter
    expect(cargar("valido", "tronco-comun-07-valido.mdx").errores.map((e) => e.mensaje).join("\n")).toMatch(
      /archivo dice orden 07 pero el frontmatter dice 1/,
    );
    // slug distinto del id
    expect(cargar("valido", "tronco-comun-01-otro-nombre.mdx").errores.map((e) => e.mensaje).join("\n")).toMatch(
      /slug «otro-nombre» pero el frontmatter dice id «valido»/,
    );
    // recorrido distinto
    expect(cargar("valido", "area-01-valido.mdx").errores.map((e) => e.mensaje).join("\n")).toMatch(
      /recorrido «area» pero el frontmatter dice «tronco-comun»/,
    );
    // formato inválido (sin orden)
    expect(cargar("valido", "valido.mdx").errores.map((e) => e.mensaje).join("\n")).toMatch(
      /<recorrido>-<orden de 2 dígitos>-<slug>\.mdx/,
    );
  });
});

describe("I9 · enlaces internos", () => {
  it("un link de markdown a un archivo que no existe falla", () => {
    const r = cargar("link-interno-roto");
    expect(r.errores).toHaveLength(1);
    expect(r.errores[0]).toMatchObject({ tipo: "link" });
    expect(r.errores[0].mensaje).toMatch(/\/recursos\/muestras\/no-existe\.pdf/);
  });

  it("un recurso del frontmatter a un archivo que no existe falla", () => {
    const r = cargar("recurso-interno-roto");
    expect(r.errores).toHaveLength(1);
    expect(r.errores[0]).toMatchObject({ tipo: "link" });
    expect(r.errores[0].mensaje).toMatch(/recursos\.0\.url/);
  });

  it("los enlaces externos se recogen para lychee y no se tratan como internos", () => {
    expect(cargar("valido").enlacesExternos.map((e) => e.url)).toEqual(["https://example.com/guia"]);
  });
});

describe("pnpm content:check", () => {
  const CLI = ["--disable-warning=ExperimentalWarning", "--disable-warning=MODULE_TYPELESS_PACKAGE_JSON", path.join(RAIZ, "scripts/content-check.ts")];
  const correr = (contentDir?: string) =>
    spawnSync("node", CLI, {
      cwd: RAIZ,
      encoding: "utf8",
      env: {
        ...process.env,
        CONTENT_CHECK_EXTERNAL: "0",
        ...(contentDir ? { CONTENT_DIR: contentDir } : {}),
      },
    });

  it("sale con 0 con el contenido real", () => {
    const r = correr();
    expect(r.stderr).toBe("");
    expect(r.status).toBe(0);
  });

  it("sale con 0 con el fixture válido", () => {
    expect(correr(armar("valido")).status).toBe(0);
  });

  it("I8: sale con código ≠ 0 ante un reto sin <DeberiasVer>", () => {
    const r = correr(armar("sin-deberias-ver"));
    expect(r.status).not.toBe(0);
    expect(r.stderr).toMatch(/I8.*DeberiasVer/);
  });

  it("I9: sale con código ≠ 0 ante un link interno a un archivo inexistente", () => {
    const r = correr(armar("link-interno-roto"));
    expect(r.status).not.toBe(0);
    expect(r.stderr).toMatch(/I9.*no-existe\.pdf/);
  });
});

describe("contenido real (content/retos)", () => {
  const real = cargarContenido();

  it("valida sin errores", () => {
    expect(real.errores).toEqual([]);
  });

  it("son 4 retos del tronco común con orden 1..4; el 3 y el 4 son borrador (Próximamente)", () => {
    expect(real.retos.map((r) => [r.recorrido, r.orden, r.estado])).toEqual([
      ["tronco-comun", 1, "publicado"],
      ["tronco-comun", 2, "publicado"],
      ["tronco-comun", 3, "borrador"],
      ["tronco-comun", 4, "borrador"],
    ]);
  });

  it("los retos publicados duran lo que dice el estimado y tienen «Si algo falla» con 3 errores", () => {
    for (const r of real.retos.filter((x) => x.estado === "publicado")) {
      expect(r.siAlgoFallaFuente?.match(/^- /gm)).toHaveLength(3);
      expect(r.pasos.length).toBeGreaterThanOrEqual(5);
    }
  });

  it("cada paso tiene id único y su «Deberías ver»", () => {
    for (const r of real.retos) {
      const ids = r.pasos.map((p) => p.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const p of r.pasos) expect(p.fuente).toContain("<DeberiasVer>");
    }
  });
});

describe("remark-retos (glosario inline)", () => {
  it("convierte [[termino]] en <Termino> y desenvuelve los bloques en línea", () => {
    const arbol = {
      type: "root",
      children: [
        {
          type: "paragraph",
          children: [{ type: "text", value: "Un [[prompt]] claro" }],
        },
        {
          type: "paragraph",
          children: [{ type: "mdxJsxTextElement", name: "DeberiasVer", attributes: [], children: [] }],
        },
      ],
    };
    remarkRetos()(arbol);
    const [p, bloque] = arbol.children as { type: string; name?: string; children: { type: string; name?: string }[] }[];
    expect(p.children.map((c) => c.name ?? c.type)).toEqual(["text", "Termino", "text"]);
    expect(bloque).toMatchObject({ type: "mdxJsxFlowElement", name: "DeberiasVer" });
  });
});
