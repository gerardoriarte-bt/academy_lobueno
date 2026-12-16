import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { parse as parseYaml } from "yaml";
import { afterAll, afterEach, describe, expect, it } from "vitest";
import { cargarContenido } from "@/lib/content/cargar";
import { remarkRetos } from "@/lib/content/remark-retos";
import { validarAtajo, validarReto, type ContextoValidacion } from "@/lib/content/validar";

/**
 * I8 (el reto no valida → falla) e I9 (link interno roto → falla).
 * Cada caso inválido es el reto `valido.mdx` con UNA sola rotura: si el validador deja de mirar esa
 * regla, el caso pasa a verde y el test se pone rojo.
 */

const RAIZ = process.cwd();
const FIXTURES = path.join(RAIZ, "tests/fixtures/contenido");
const PUBLIC = path.join(RAIZ, "public");
const CONTENIDO_REAL = path.join(RAIZ, "content");
const GLOSARIO = parseYaml(readFileSync(path.join(CONTENIDO_REAL, "glosario.yml"), "utf8"));
const RUTAS_YML = path.join(RAIZ, "tests/fixtures/content-app/rutas.yml");
const NOMBRE = "tronco-comun-01-valido.mdx";
const NOMBRE_CAMINOS = "ruta-demo-01-valido-con-caminos.mdx";
const tmps: string[] = [];

const leer = (f: string) => readFileSync(path.join(FIXTURES, f), "utf8");
const VALIDO = leer("valido.mdx");
const CON_CAMINOS = leer("valido-con-caminos.mdx");

/** Cambia UNA cosa del texto; si no encuentra lo que hay que cambiar, el test falla (no una mutación vacía). */
function rompe(texto: string, de: string | RegExp, a: string): string {
  const r = texto.replace(de, a);
  expect(r, `la rotura «${String(de)}» no cambió nada`).not.toBe(texto);
  return r;
}

const ctx = (extra: Partial<ContextoValidacion> = {}): ContextoValidacion => ({
  existeEnPublic: (ruta) => existsSync(path.join(PUBLIC, ruta)),
  slugsRetos: new Set(["valido"]),
  glosario: GLOSARIO,
  rutas: new Set(["demo"]),
  hoy: new Date("2026-12-02T00:00:00Z"),
  ...extra,
});
const validar = (texto: string, nombre = NOMBRE, extra: Partial<ContextoValidacion> = {}) =>
  validarReto(nombre, texto, ctx(extra));
const mensajes = (r: { errores: { mensaje: string }[] }) => r.errores.map((e) => e.mensaje).join("\n");

/** Arma un árbol content/ mínimo (retos + glosario real + rutas de prueba) y lo carga desde disco. */
function armar(archivos: Record<string, string>) {
  const dir = mkdtempSync(path.join(tmpdir(), "academia-contenido-"));
  tmps.push(dir);
  for (const [rel, texto] of Object.entries(archivos)) {
    mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    writeFileSync(path.join(dir, rel), texto);
  }
  copyFileSync(path.join(CONTENIDO_REAL, "glosario.yml"), path.join(dir, "glosario.yml"));
  copyFileSync(RUTAS_YML, path.join(dir, "rutas.yml"));
  return dir;
}
afterAll(() => tmps.forEach((d) => rmSync(d, { recursive: true, force: true })));
afterEach(() => {
  delete process.env.CONTENIDO_PENDIENTE_ABIERTO;
});

describe("I8 · el schema del reto", () => {
  it("el fixture válido pasa (si no, los casos rotos no prueban nada)", () => {
    const r = validar(VALIDO);
    expect(r.errores).toEqual([]);
    expect(r.reto?.pasos.map((p) => p.id)).toEqual(["primero", "segundo"]);
    expect(r.reto).toMatchObject({ estado: "publicado", bloquea: true, categorias: ["prompts-criterio"] });
    expect(validar(CON_CAMINOS, NOMBRE_CAMINOS).errores).toEqual([]);
  });

  const ROTOS: [string, (t: string) => string, string | RegExp][] = [
    ["un paso sin <DeberiasVer>", (t) => rompe(t, "<DeberiasVer>Otro resultado en pantalla.</DeberiasVer>", ""), /exactamente un <DeberiasVer> \(tiene 0\)/],
    [
      "un paso con dos <DeberiasVer>",
      (t) => rompe(t, "<DeberiasVer>Otro resultado en pantalla.</DeberiasVer>", "<DeberiasVer>Uno.</DeberiasVer>\n\n<DeberiasVer>Dos.</DeberiasVer>"),
      /exactamente un <DeberiasVer> \(tiene 2\)/,
    ],
    ["un id de paso repetido", (t) => rompe(t, 'id="segundo"', 'id="primero"'), /id de paso «primero» está repetido/],
    ["una categoría inventada", (t) => rompe(t, "categorias: [prompts-criterio]", "categorias: [magia-negra]"), /frontmatter · categorias/],
    ["la `categoria` del formato viejo", (t) => rompe(t, "categorias: [prompts-criterio]", "categoria: prompts-criterio"), /Unrecognized key/],
    ["más de 3 categorías", (t) => rompe(t, "categorias: [prompts-criterio]", "categorias: [prompts-criterio, asistentes, automatizacion, documentos-analisis]"), /máximo 3 categorías/],
    ["antes_de_empezar vacío", (t) => rompe(t, /antes_de_empezar:\n  - Tengo acceso a la herramienta/, "antes_de_empezar: []"), /antes_de_empezar.*al menos 1/],
    ["antes_de_empezar con 5 ítems", (t) => rompe(t, "  - Tengo acceso a la herramienta", "  - Uno\n  - Dos\n  - Tres\n  - Cuatro\n  - Cinco"), /antes_de_empezar.*máximo 4/],
    ["un material con URL inválida", (t) => rompe(t, "url: /recursos/semaforo-datos.txt\n    para_que", "url: esto no es una url\n    para_que"), /materiales\.0\.url.*URL https válida/],
    ["un material sin para_que", (t) => rompe(t, /\n    para_que: .*\n/, "\n"), /materiales\.0\.para_que/],
    ["un componente que no existe", (t) => rompe(t, "Haz otra cosa y lee", "<Boton>Haz otra cosa</Boton> y lee"), /Componente no permitido <Boton>/],
    ["un término que no está en el glosario", (t) => rompe(t, "Haz algo con un [[prompt]]", "Haz algo con un [[termino-que-no-existe]]"), /«termino-que-no-existe» no está en content\/glosario\.yml/],
    ["falta `tipo: reto`", (t) => rompe(t, "tipo: reto\n", ""), /frontmatter · tipo/],
    ["`verificado` que no es fecha ni `pendiente`", (t) => rompe(t, "verificado: 2026-12-01", "verificado: ayer"), /frontmatter · verificado/],
    ["`verificado` con una fecha que no existe", (t) => rompe(t, "verificado: 2026-12-01", "verificado: 2026-02-31"), /la fecha no existe/],
    ["con areas [todas] sin un ejemplo de legal", (t) => rompe(t, "  - area: legal\n    ejemplo: Un ejemplo de legal.\n", ""), /falta al menos un ejemplo para «legal»/],
    [
      "más de 3 ejemplos de la misma área",
      (t) => rompe(t, "  - area: legal\n    ejemplo: Un ejemplo de legal.\n", "  - area: legal\n    ejemplo: Uno.\n  - area: legal\n    ejemplo: Dos.\n  - area: legal\n    ejemplo: Tres.\n  - area: legal\n    ejemplo: Cuatro.\n"),
      /máximo 3 ejemplos por área/,
    ],
    ["un reto de nivel 1 con una lectura que requiere código", (t) => rompe(t, "url: https://example.com/guia", "url: https://example.com/guia\n    requiere_codigo: true"), /nivel 1 o 2 no puede tener materiales ni lecturas con `requiere_codigo: true`/],
    ["un reto de nivel 1 con caminos sin el camino `claude`", (t) => rompe(t, "entrega:", "caminos:\n  - id: google\n    titulo: Con Google\nentrega:"), /el nivel 1 necesita el camino «claude»/],
    ["recorrido ruta sin `ruta`", (t) => rompe(t, "recorrido: tronco-comun", "recorrido: ruta"), /necesita `ruta:/],
    ["tronco común con `ruta`", (t) => rompe(t, "recorrido: tronco-comun", "recorrido: tronco-comun\nruta: demo"), /el tronco común no lleva `ruta`/],
    ["`bloquea` que no es booleano", (t) => rompe(t, "orden: 1", "orden: 1\nbloquea: quizás"), /frontmatter · bloquea/],
    ["un equipo desconocido", (t) => rompe(t, "orden: 1", "orden: 1\nrequiere_equipo: commodore-64"), /frontmatter · requiere_equipo/],
    ["duración fuera de rango", (t) => rompe(t, "duracion_min: 30", "duracion_min: 120"), /máximo 90 min/],
    ["más de un <Ojo> en un paso", (t) => rompe(t, "<Ojo>Un aviso corto, antes del resultado.</Ojo>", "<Ojo>Uno.</Ojo>\n<Ojo>Dos.</Ojo>"), /como máximo un <Ojo> \(tiene 2\)/],
    [
      "un <Ojo> después del <DeberiasVer>",
      (t) => rompe(t, "<Ojo>Un aviso corto, antes del resultado.</Ojo>\n<DeberiasVer>Un resultado en pantalla.</DeberiasVer>", "<DeberiasVer>Un resultado en pantalla.</DeberiasVer>\n<Ojo>Un aviso corto, antes del resultado.</Ojo>"),
      /el <Ojo> va antes del <DeberiasVer>/,
    ],
    ["un <Ojo> vacío", (t) => rompe(t, "<Ojo>Un aviso corto, antes del resultado.</Ojo>", "<Ojo></Ojo>"), /<Ojo> no puede estar vacío/],
    ["un <Media> sin descripción", (t) => rompe(t, "<Ojo>", '<Media src="/media/x.mp4" />\n<Ojo>'), /<Media> necesita descripcion/],
  ];
  const IDEA = "La IA completa con lo más común lo que no le dices. ".repeat(4).trim();
  const conIdea = (texto: string) => rompe(VALIDO, /para_que_sirve: .*\n/, `$&idea_clave: ${texto}\n`);
  ROTOS.push(
    ["una idea_clave de menos de 150 caracteres", () => conIdea("Muy corta."), /idea clave tiene al menos 150 caracteres/],
    ["una idea_clave de más de 700 caracteres", () => conIdea("x".repeat(701)), /idea clave tiene como máximo 700 caracteres/],
  );

  it("idea_clave: opcional; si está (150 a 700 caracteres) llega al reto como `ideaClave`", () => {
    expect(validar(VALIDO).reto?.ideaClave).toBeUndefined();
    const r = validar(conIdea(IDEA));
    expect(r.errores).toEqual([]);
    expect(IDEA.length).toBeGreaterThanOrEqual(150);
    expect(r.reto?.ideaClave).toBe(IDEA);
  });

  for (const [nombre, romper, esperado] of ROTOS) {
    it(`rechaza ${nombre}`, () => {
      const r = validar(romper(VALIDO));
      expect(r.errores.length).toBeGreaterThan(0);
      expect(mensajes(r)).toMatch(esperado);
      expect(r.reto).toBeUndefined();
    });
  }

  it("rechaza un nombre de archivo que no coincide con el frontmatter", () => {
    expect(mensajes(validar(VALIDO, "tronco-comun-07-valido.mdx"))).toMatch(/archivo dice orden 07 pero el frontmatter dice 1/);
    expect(mensajes(validar(VALIDO, "tronco-comun-01-otro-nombre.mdx"))).toMatch(/slug «otro-nombre» pero el frontmatter dice id «valido»/);
    expect(mensajes(validar(VALIDO, "ruta-demo-01-valido.mdx"))).toMatch(/recorrido «ruta» pero el frontmatter dice «tronco-comun»/);
    expect(mensajes(validar(VALIDO, "valido.mdx"))).toMatch(/tronco-comun-<orden de 2 dígitos>-<slug>\.mdx o ruta-<ruta>/);
    // El nombre de una ruta con guion se parte bien: ruta-gestion-proyectos-02-… → ruta «gestion-proyectos».
    expect(mensajes(validar(CON_CAMINOS, "ruta-otra-01-valido-con-caminos.mdx"))).toMatch(/ruta «otra» pero el frontmatter dice «demo»/);
  });

  it("D12: una `ruta` que no está en content/rutas.yml se rechaza", () => {
    const r = validar(CON_CAMINOS, NOMBRE_CAMINOS, { rutas: new Set(["agentes"]) });
    expect(mensajes(r)).toMatch(/«demo» no está definida en content\/rutas\.yml/);
  });
});

describe("I8 · caminos (D13)", () => {
  const ROTOS_CAMINOS: [string, (t: string) => string, string | RegExp][] = [
    ["un reto de nivel 2 sin caminos", (t) => rompe(t, /caminos:\n(?:  .*\n)+antes_de_empezar/, "antes_de_empezar"), /el nivel 2 necesita el camino «google»[\s\S]*«claude»/],
    ["un reto de nivel 3 sin el camino `claude`", (t) => rompe(t, "  - id: claude\n    titulo: Con Claude\n", ""), /necesita el camino «claude»/],
    ["un camino en el frontmatter sin su bloque <Camino>", (t) => rompe(t, /<Camino id="claude">[\s\S]*?<\/Camino>\n\n/, ""), /«claude» está en el frontmatter pero no tiene bloque/],
    ["un bloque <Camino> que no está en el frontmatter", (t) => rompe(t, '<Camino id="claude">', '<Camino id="n8n">'), /<Camino id="n8n"> no está en `caminos`/],
    [
      "dos bloques para el mismo camino",
      (t) => rompe(t, '<Paso id="cierre"', '<Camino id="google">\n\n<Paso id="g-dos" titulo="Otro">\nX.\n\n<DeberiasVer>Y.</DeberiasVer>\n</Paso>\n\n</Camino>\n\n<Paso id="cierre"'),
      /más de un bloque <Camino>/,
    ],
    [
      "un camino con 4 pasos",
      (t) =>
        rompe(
          t,
          "</Camino>\n\n<Camino id=\"claude\">",
          ["dos", "tres", "cuatro"].map((n) => `<Paso id="g-${n}" titulo="${n}">\nX.\n\n<DeberiasVer>Y.</DeberiasVer>\n</Paso>\n\n`).join("") + '</Camino>\n\n<Camino id="claude">',
        ),
      /de 1 a 3 pasos \(tiene 4\)/,
    ],
    ["un camino sin pasos", (t) => rompe(t, /<Paso id="c-uno"[\s\S]*?<\/Paso>\n\n/, ""), /de 1 a 3 pasos \(tiene 0\)/],
    ["un id de paso repetido entre caminos", (t) => rompe(t, 'id="c-uno"', 'id="g-uno"'), /id de paso «g-uno» está repetido/],
    ["un id de paso del camino repetido con uno común", (t) => rompe(t, 'id="g-uno"', 'id="comun"'), /id de paso «comun» está repetido/],
    ["un camino repetido en el frontmatter", (t) => rompe(t, "  - id: claude\n    titulo: Con Claude\n", "  - id: claude\n    titulo: Con Claude\n  - id: claude\n    titulo: Otra vez\n"), /camino está repetido/],
    ["un camino desconocido", (t) => rompe(t, "  - id: claude\n    titulo: Con Claude\n", "  - id: claude\n    titulo: Con Claude\n  - id: bing\n    titulo: Con Bing\n"), /frontmatter · caminos\.2\.id/],
  ];
  for (const [nombre, romper, esperado] of ROTOS_CAMINOS) {
    it(`rechaza ${nombre}`, () => {
      const r = validar(romper(CON_CAMINOS), NOMBRE_CAMINOS);
      expect(mensajes(r)).toMatch(esperado);
      expect(r.reto).toBeUndefined();
    });
  }

  it("«se enseña una vez» (2026-12-16): avisa, sin frenar, un paso «Abre…» desde el nivel 2; en nivel 1 no", () => {
    const conAbre = rompe(CON_CAMINOS, 'titulo="Paso de Claude"', 'titulo="Abre Claude Code en tu carpeta"');
    const n2 = validar(conAbre, NOMBRE_CAMINOS);
    expect(n2.errores).toEqual([]);
    expect(n2.avisos.map((a) => a.mensaje).join("\n")).toMatch(/«Abre Claude Code en tu carpeta» \(c-uno\) parece obvio para el nivel 2/);
    const n1 = validar(rompe(conAbre, "nivel: 2", "nivel: 1"), NOMBRE_CAMINOS);
    expect(n1.avisos.map((a) => a.mensaje).join("\n")).not.toMatch(/parece obvio/);
  });

  it("acepta un reto de nivel 1 con los caminos google y claude (dueño, 2026-12-16)", () => {
    const r = validar(rompe(CON_CAMINOS, "nivel: 2", "nivel: 1"), NOMBRE_CAMINOS);
    expect(r.errores).toEqual([]);
    expect(r.reto?.caminos.map((c) => c.id)).toEqual(["google", "claude"]);
  });

  it("los pasos quedan en orden de documento, cada uno con su camino (o ninguno si es común)", () => {
    const r = validar(CON_CAMINOS, NOMBRE_CAMINOS);
    expect(r.reto?.pasos.map((p) => [p.id, p.camino ?? null])).toEqual([
      ["comun", null],
      ["g-uno", "google"],
      ["c-uno", "claude"],
      ["cierre", null],
    ]);
    expect(r.reto?.caminos.map((c) => c.id)).toEqual(["google", "claude"]);
    expect(r.reto?.entrega.pregunta).toEqual({ texto: "¿Cuántos minutos por semana te ahorraría?", tipo: "numero" });
  });
});

describe("I8 · `verificado` y estado «Próximamente»", () => {
  it("`pendiente` pasa el schema pero el reto queda en «borrador» (no se abre)", () => {
    const r = validar(rompe(VALIDO, "verificado: 2026-12-01", "verificado: pendiente"));
    expect(r.errores).toEqual([]);
    expect(r.reto).toMatchObject({ verificado: "pendiente", estado: "borrador" });
  });

  it("solo en pruebas y demo (`pendientesAbiertos`) un reto pendiente se abre; con fecha siempre está publicado", () => {
    const pendiente = rompe(VALIDO, "verificado: 2026-12-01", "verificado: pendiente");
    expect(validar(pendiente, NOMBRE, { pendientesAbiertos: true }).reto?.estado).toBe("publicado");
    expect(validar(VALIDO).reto?.estado).toBe("publicado");
  });

  it("CONTENIDO_PENDIENTE_ABIERTO se ignora en producción", () => {
    const dir = armar({ "retos/tronco-comun-01-valido.mdx": rompe(VALIDO, "verificado: 2026-12-01", "verificado: pendiente") });
    expect(cargarContenido(dir, PUBLIC).retos[0].estado).toBe("borrador");
    process.env.CONTENIDO_PENDIENTE_ABIERTO = "1";
    expect(cargarContenido(dir, PUBLIC).retos[0].estado).toBe("publicado");
    const nodeEnv = process.env.NODE_ENV;
    (process.env as Record<string, string>).NODE_ENV = "production";
    try {
      expect(cargarContenido(dir, PUBLIC).retos[0].estado).toBe("borrador");
    } finally {
      (process.env as Record<string, string>).NODE_ENV = nodeEnv ?? "test";
    }
  });

  it("un `verificado` de hace más de 120 días da AVISO, no error; uno reciente no avisa", () => {
    const viejo = validar(VALIDO, NOMBRE, { hoy: new Date("2027-06-01T00:00:00Z") });
    expect(viejo.errores).toEqual([]);
    expect(viejo.avisos.map((a) => a.mensaje).join("\n")).toMatch(/verificado hace \d+ días/);
    expect(validar(VALIDO, NOMBRE, { hoy: new Date("2027-03-30T00:00:00Z") }).avisos).toEqual([]);
  });

  it("una duración de 61 a 90 min avisa (guía: 30 a 60)", () => {
    const r = validar(rompe(VALIDO, "duracion_min: 30", "duracion_min: 75"));
    expect(r.errores).toEqual([]);
    expect(r.avisos.map((a) => a.mensaje).join("\n")).toMatch(/pasa de los 60 min/);
  });
});

describe("I9 · enlaces internos y media que falta", () => {
  const conLinkRoto = (t: string) => rompe(t, "[la muestra](/recursos/semaforo-datos.txt)", "[la muestra](/recursos/muestras/no-existe.pdf)");
  const conMaterialRoto = (t: string) => rompe(t, "url: /recursos/semaforo-datos.txt\n    para_que", "url: /recursos/muestras/no-existe.pdf\n    para_que");
  const conMediaFaltante = (t: string) => rompe(t, "<Ojo>", '<Media src="/media/valido/falta.mp4" descripcion="Un video que todavía no se grabó" />\n<Ojo>');
  const pendiente = (t: string) => rompe(t, "verificado: 2026-12-01", "verificado: pendiente");

  it("un link de markdown a un archivo que no existe falla", () => {
    const r = validar(conLinkRoto(VALIDO));
    expect(r.errores).toHaveLength(1);
    expect(r.errores[0]).toMatchObject({ tipo: "link" });
    expect(r.errores[0].mensaje).toMatch(/\/recursos\/muestras\/no-existe\.pdf/);
  });

  it("un material del frontmatter a un archivo que no existe falla", () => {
    const r = validar(conMaterialRoto(VALIDO));
    expect(r.errores).toHaveLength(1);
    expect(r.errores[0]).toMatchObject({ tipo: "link" });
    expect(r.errores[0].mensaje).toMatch(/materiales\.0\.url/);
  });

  it("un <Media> cuyo archivo falta es ERROR en un reto publicado y AVISO en uno pendiente", () => {
    const publicado = validar(conMediaFaltante(VALIDO));
    expect(publicado.errores).toHaveLength(1);
    expect(publicado.errores[0]).toMatchObject({ tipo: "link" });
    expect(publicado.errores[0].mensaje).toMatch(/<Media src>.*falta\.mp4/);

    const enPendiente = validar(pendiente(conMediaFaltante(VALIDO)));
    expect(enPendiente.errores).toEqual([]);
    expect(enPendiente.avisos.map((a) => a.mensaje).join("\n")).toMatch(/<Media src>.*falta\.mp4/);
  });

  it("en un reto pendiente un archivo interno que falta avisa; un link a un reto inexistente sigue siendo error", () => {
    expect(validar(pendiente(conLinkRoto(VALIDO))).errores).toEqual([]);
    expect(validar(pendiente(conLinkRoto(VALIDO))).avisos).toHaveLength(1);
    const aReto = rompe(VALIDO, "[la muestra](/recursos/semaforo-datos.txt)", "[otro](/reto/no-existe)");
    expect(validar(pendiente(aReto)).errores).toHaveLength(1);
  });

  it("los enlaces externos se recogen para lychee y no se tratan como internos", () => {
    expect(validar(VALIDO).enlacesExternos).toEqual(["https://example.com/guia"]);
  });
});

describe("rutas y atajos", () => {
  it("`content/rutas.yml` se carga en orden y un archivo mal armado falla", () => {
    const ok = cargarContenido(armar({ "retos/tronco-comun-01-valido.mdx": VALIDO }), PUBLIC);
    expect(ok.errores).toEqual([]);
    expect(ok.rutas.map((r) => r.id)).toEqual(["demo"]);
    const dir = armar({ "retos/tronco-comun-01-valido.mdx": VALIDO });
    writeFileSync(path.join(dir, "rutas.yml"), "demo:\n  titulo: Sin descripcion\n");
    expect(cargarContenido(dir, PUBLIC).errores.map((e) => e.archivo)).toContain("rutas.yml");
  });

  it("dos retos de la misma ruta no pueden usar el mismo orden; el mismo orden en rutas distintas sí", () => {
    const otro = rompe(CON_CAMINOS, "id: valido-con-caminos", "id: otro");
    const dir = armar({ [`retos/${NOMBRE_CAMINOS}`]: CON_CAMINOS, "retos/ruta-demo-01-otro.mdx": otro });
    expect(cargarContenido(dir, PUBLIC).errores.map((e) => e.mensaje).join("\n")).toMatch(/orden 1 de la ruta «demo» ya lo usa/);
  });

  const ATAJO = `---
tipo: atajo
id: resumir-un-hilo
titulo: Resumir un hilo en Gmail
resumen: Resume un hilo largo con un clic.
para_que_sirve: Ahorrar la lectura de hilos largos.
categorias: [documentos-analisis]
areas: [todas]
duracion_min: 10
herramientas: [gmail]
version: 1
verificado: 2026-12-01
---

<Paso id="abrir" titulo="Abre el hilo">
Abre un hilo largo.

<DeberiasVer>El hilo abierto.</DeberiasVer>
</Paso>

<Paso id="resumir" titulo="Pide el resumen">
Toca el botón de resumen.

<DeberiasVer>Un resumen arriba del hilo.</DeberiasVer>
</Paso>
`;

  it("un atajo válido se carga; uno con 1 paso, con `nivel` o con duración de reto se rechaza", () => {
    const a = validarAtajo("resumir-un-hilo.mdx", ATAJO, ctx());
    expect(a.errores).toEqual([]);
    expect(a.atajo).toMatchObject({ slug: "resumir-un-hilo", estado: "publicado" });
    const unPaso = rompe(ATAJO, /<Paso id="resumir"[\s\S]*<\/Paso>\n/, "");
    expect(mensajes(validarAtajo("resumir-un-hilo.mdx", unPaso, ctx()))).toMatch(/de 2 a 4 pasos \(tiene 1\)/);
    expect(mensajes(validarAtajo("resumir-un-hilo.mdx", rompe(ATAJO, "version: 1", "version: 1\nnivel: 1"), ctx()))).toMatch(/Unrecognized key/);
    expect(mensajes(validarAtajo("resumir-un-hilo.mdx", rompe(ATAJO, "duracion_min: 10", "duracion_min: 40"), ctx()))).toMatch(/máximo 15 min/);
    expect(mensajes(validarAtajo("resumir-un-hilo.mdx", rompe(ATAJO, "id: resumir-un-hilo", "id: otro"), ctx()))).toMatch(/slug «resumir-un-hilo» pero el frontmatter dice id «otro»/);
  });

  it("`content/atajos/` se carga desde disco", () => {
    const dir = armar({ "retos/tronco-comun-01-valido.mdx": VALIDO, "atajos/resumir-un-hilo.mdx": ATAJO });
    const r = cargarContenido(dir, PUBLIC);
    expect(r.errores).toEqual([]);
    expect(r.atajos.map((x) => x.id)).toEqual(["resumir-un-hilo"]);
  });
});

describe("pnpm content:check", () => {
  const CLI = [
    "--disable-warning=ExperimentalWarning",
    "--disable-warning=MODULE_TYPELESS_PACKAGE_JSON",
    path.join(RAIZ, "scripts/content-check.ts"),
  ];
  const correr = (contentDir?: string) => {
    const env: NodeJS.ProcessEnv = { ...process.env, CONTENT_CHECK_EXTERNAL: "0" };
    // Sin `contentDir` se revisa el contenido REAL, no el de pruebas que fija tests/helpers/entorno.ts.
    if (contentDir) env.CONTENT_DIR = contentDir;
    else delete env.CONTENT_DIR;
    return spawnSync("node", CLI, { cwd: RAIZ, encoding: "utf8", env });
  };

  it("sale con 0 con el contenido real", () => {
    const r = correr();
    expect(r.stderr).not.toMatch(/error\(es\)/);
    expect(r.status).toBe(0);
  });

  it("sale con 0 con el fixture válido", () => {
    expect(correr(armar({ "retos/tronco-comun-01-valido.mdx": VALIDO })).status).toBe(0);
  });

  it("I8: sale con código ≠ 0 ante un reto sin <DeberiasVer>", () => {
    const r = correr(armar({ "retos/tronco-comun-01-valido.mdx": rompe(VALIDO, "<DeberiasVer>Otro resultado en pantalla.</DeberiasVer>", "") }));
    expect(r.status).not.toBe(0);
    expect(r.stderr).toMatch(/I8.*DeberiasVer/);
  });

  it("I8: sale con código ≠ 0 ante un camino sin su bloque <Camino>", () => {
    const r = correr(armar({ [`retos/${NOMBRE_CAMINOS}`]: rompe(CON_CAMINOS, /<Camino id="claude">[\s\S]*?<\/Camino>\n\n/, "") }));
    expect(r.status).not.toBe(0);
    expect(r.stderr).toMatch(/I8.*claude.*bloque <Camino/);
  });

  it("I9: sale con código ≠ 0 ante un link interno a un archivo inexistente", () => {
    const r = correr(armar({ "retos/tronco-comun-01-valido.mdx": rompe(VALIDO, "[la muestra](/recursos/semaforo-datos.txt)", "[la muestra](/recursos/muestras/no-existe.pdf)") }));
    expect(r.status).not.toBe(0);
    expect(r.stderr).toMatch(/I9.*no-existe\.pdf/);
  });

  it("un <Media> que falta: AVISO (sale 0) en pendiente, ERROR (sale ≠ 0) en publicado", () => {
    const conMedia = rompe(VALIDO, "<Ojo>", '<Media src="/media/valido/falta.mp4" descripcion="Todavía no grabado" />\n<Ojo>');
    const pend = correr(armar({ "retos/tronco-comun-01-valido.mdx": rompe(conMedia, "verificado: 2026-12-01", "verificado: pendiente") }));
    expect(pend.status).toBe(0);
    expect(pend.stderr).toMatch(/aviso\(s\)[\s\S]*falta\.mp4/);
    const pub = correr(armar({ "retos/tronco-comun-01-valido.mdx": conMedia }));
    expect(pub.status).not.toBe(0);
    expect(pub.stderr).toMatch(/I9.*falta\.mp4/);
  });
});

describe("contenido real (content/)", () => {
  const real = cargarContenido(CONTENIDO_REAL, PUBLIC);

  it("valida sin errores", () => {
    expect(real.errores).toEqual([]);
  });

  it("D12 (fases, entregas 2026-12-08 a 08e): tronco común 1..7, camino común 1..16, Analizar 1..8 y las demás ramas con un reto por fase (huecos = fases sin escribir)", () => {
    const pos = (ruta?: string) =>
      real.retos
        .filter((r) => r.ruta === ruta && (ruta ? r.recorrido === "ruta" : r.recorrido === "tronco-comun"))
        .map((r) => r.orden)
        .sort((a, b) => a - b);
    expect(pos(undefined)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(pos("camino-comun")).toEqual(Array.from({ length: 16 }, (_, i) => i + 1));
    expect(pos("analisis")).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(pos("agentes")).toEqual([1, 5, 6, 7, 8]);
    expect(pos("creativa")).toEqual([3, 4, 5, 7]);
    expect(pos("gestion-proyectos")).toEqual([1, 4, 6]);
    expect(real.rutas.map((r) => r.id)).toEqual(["camino-comun", "creativa", "gestion-proyectos", "analisis", "agentes"]);
    expect(real.retos.find((r) => r.id === "configura-claude")).toMatchObject({ recorrido: "tronco-comun", orden: 6, bloquea: false });
    expect(real.retos.filter((r) => r.requiereEquipo === "mac-apple").map((r) => r.id).sort()).toEqual(["conecta-claude-con-davinci", "edicion-con-claude-y-davinci"]);
  });

  it("D13: todo reto de nivel 2 o 3 tiene los caminos google y claude; los de nivel 1 no tienen caminos o tienen esos dos", () => {
    for (const r of real.retos) {
      const ids = r.caminos.map((c) => c.id);
      if (r.nivel === 1 && ids.length === 0) continue;
      expect(ids, r.id).toEqual(expect.arrayContaining(["google", "claude"]));
    }
    // El único de nivel 1 con caminos hoy (2026-12-16).
    expect(real.retos.filter((r) => r.nivel === 1 && r.caminos.length > 0).map((r) => r.id)).toEqual(["configura-claude"]);
  });

  it("idea_clave (entrega 2026-12-08e): los 43 retos la traen", () => {
    expect(real.retos.filter((r) => !r.ideaClave).map((r) => r.id)).toEqual([]);
  });

  it("cada paso tiene id único en todo el archivo y su «Deberías ver»", () => {
    for (const r of real.retos) {
      const ids = r.pasos.map((p) => p.id);
      expect(new Set(ids).size, r.id).toBe(ids.length);
      for (const p of r.pasos) expect(p.fuente, `${r.id}/${p.id}`).toContain("<DeberiasVer>");
    }
  });

  it("solo se publica lo verificado: los 5 retos del tronco que Ger verificó (2026-12-02 y 2026-12-16); el resto sigue pendiente", () => {
    for (const r of real.retos) {
      if (r.verificado === "pendiente") expect(r.estado, r.id).toBe("borrador");
      else expect(r.estado, r.id).toBe("publicado");
    }
    expect(real.retos.filter((r) => r.estado === "publicado").map((r) => r.id).sort()).toEqual(
      ["configura-claude", "prompts-que-sirven", "tu-biblioteca-de-prompts", "tu-cuaderno-de-consulta", "tu-primer-asistente"],
    );
    expect(real.retos.filter((r) => r.recorrido === "ruta").every((r) => r.verificado === "pendiente")).toBe(true);
  });

  it("con CONTENIDO_PENDIENTE_ABIERTO=1 (demo, nunca en producción) el reto 1 del tronco queda abrible", () => {
    process.env.CONTENIDO_PENDIENTE_ABIERTO = "1";
    const demo = cargarContenido(CONTENIDO_REAL, PUBLIC);
    expect(demo.retos.find((r) => r.recorrido === "tronco-comun" && r.orden === 1)?.estado).toBe("publicado");
  });
});

describe("remark-retos (glosario inline)", () => {
  it("convierte [[termino]] en <Termino> y desenvuelve los bloques en línea", () => {
    const arbol = {
      type: "root",
      children: [
        { type: "paragraph", children: [{ type: "text", value: "Un [[prompt]] claro" }] },
        { type: "paragraph", children: [{ type: "mdxJsxTextElement", name: "DeberiasVer", attributes: [], children: [] }] },
        { type: "paragraph", children: [{ type: "mdxJsxTextElement", name: "Ojo", attributes: [], children: [] }] },
      ],
    };
    remarkRetos()(arbol);
    const [p, bloque, ojo] = arbol.children as { type: string; name?: string; children: { type: string; name?: string }[] }[];
    expect(p.children.map((c) => c.name ?? c.type)).toEqual(["text", "Termino", "text"]);
    expect(bloque).toMatchObject({ type: "mdxJsxFlowElement", name: "DeberiasVer" });
    expect(ojo).toMatchObject({ type: "mdxJsxFlowElement", name: "Ojo" });
  });
});
