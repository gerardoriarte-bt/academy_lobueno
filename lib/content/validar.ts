import { parse as parseYaml } from "yaml";
import remarkMdx from "remark-mdx";
import remarkParse from "remark-parse";
import { unified } from "unified";
import { frontmatterSchema, idKebab, type Frontmatter } from "./esquema.ts";
import { RECORRIDOS } from "./taxonomia.ts";
import type { ErrorContenido, Glosario, Reto } from "./tipos.ts";

/**
 * Validador de un reto (I8) y de sus enlaces internos (I9). Función pura: no toca disco.
 * Lo que necesita del entorno (¿existe esta ruta en public/?) entra por `ContextoValidacion`.
 */

export type ContextoValidacion = {
  /** ¿Existe `public/<ruta>`? `ruta` empieza con `/`, sin query ni hash. */
  existeEnPublic: (ruta: string) => boolean;
  /** Slugs de todos los retos del repo (para enlaces `/reto/<slug>`). */
  slugsRetos: ReadonlySet<string>;
  /** Si viene, cada `[[termino]]` tiene que existir aquí. */
  glosario?: Glosario;
};

/** Rutas de la app a las que un reto puede enlazar. */
export const RUTAS_APP: readonly string[] = ["/", "/catalogo", "/nivelacion", "/perfil"];

export const COMPONENTES_MDX = [
  "Paso",
  "DeberiasVer",
  "Media",
  "Recurso",
  "SiAlgoFalla",
  "ParaIrMasAlla",
] as const;
const COMPONENTES = new Set<string>(COMPONENTES_MDX);
const BLOQUES_RAIZ = new Set(["Paso", "SiAlgoFalla", "ParaIrMasAlla"]);

type Atributo = { type: string; name?: string; value?: unknown };
type Nodo = {
  type: string;
  name?: string | null;
  attributes?: Atributo[];
  children?: Nodo[];
  value?: string;
  url?: string;
  position?: { start: { line: number; column: number }; end: { line: number } };
};

const NOMBRE_ARCHIVO = new RegExp(
  `^(${RECORRIDOS.join("|")})-(\\d{2,})-([a-z0-9]+(?:-[a-z0-9]+)*)\\.mdx$`,
);

export type ResultadoValidacion = {
  errores: ErrorContenido[];
  reto?: Reto;
  /** URLs http(s) para el chequeo externo (lychee). */
  enlacesExternos: string[];
};

export function separarFrontmatter(fuente: string): { yaml: string; cuerpo: string; lineasFrontmatter: number } | null {
  const m = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)([\s\S]*)$/.exec(fuente);
  if (!m) return null;
  const consumido = fuente.length - m[2].length;
  const lineasFrontmatter = fuente.slice(0, consumido).split("\n").length - 1;
  return { yaml: m[1], cuerpo: m[2], lineasFrontmatter };
}

function recorrer(nodo: Nodo, fn: (n: Nodo, ancestros: Nodo[]) => void, ancestros: Nodo[] = []) {
  fn(nodo, ancestros);
  for (const hijo of nodo.children ?? []) recorrer(hijo, fn, [...ancestros, nodo]);
}

const esJsx = (n: Nodo) => n.type === "mdxJsxFlowElement" || n.type === "mdxJsxTextElement";

/** Valor de un atributo string. `undefined` si falta; `null` si no es un string literal. */
function atributo(n: Nodo, nombre: string): string | undefined | null {
  const a = n.attributes?.find((x) => x.type === "mdxJsxAttribute" && x.name === nombre);
  if (!a) return undefined;
  return typeof a.value === "string" ? a.value : null;
}

function esVideo(src: string) {
  return /\.(mp4|webm)$/i.test(src);
}

/** Texto de las líneas [desde, hasta] (1-based) sin la sangría común. */
function lineasSinSangria(lineas: string[], desde: number, hasta: number): string {
  const trozo = lineas.slice(desde - 1, hasta);
  const sangria = Math.min(
    ...trozo.filter((l) => l.trim()).map((l) => /^[ \t]*/.exec(l)![0].length),
  );
  return trozo.map((l) => l.slice(Number.isFinite(sangria) ? sangria : 0)).join("\n").trim();
}

export function validarReto(
  nombreArchivo: string,
  fuente: string,
  ctx: ContextoValidacion,
): ResultadoValidacion {
  const errores: ErrorContenido[] = [];
  const enlacesExternos: string[] = [];
  const err = (mensaje: string, tipo: ErrorContenido["tipo"] = "schema") =>
    errores.push({ archivo: nombreArchivo, tipo, mensaje });

  // --- Nombre de archivo (D8)
  const nombre = NOMBRE_ARCHIVO.exec(nombreArchivo);
  if (!nombre) {
    err(
      `El nombre del archivo debe ser <recorrido>-<orden de 2 dígitos>-<slug>.mdx (recorridos: ${RECORRIDOS.join(", ")}).`,
    );
  }

  // --- Frontmatter
  const partes = separarFrontmatter(fuente);
  if (!partes) {
    err("Falta el frontmatter: el archivo debe empezar con una línea `---`.");
    return { errores, enlacesExternos };
  }
  let crudo: unknown;
  try {
    crudo = parseYaml(partes.yaml);
  } catch (e) {
    err(`El frontmatter no es YAML válido: ${(e as Error).message}`);
    return { errores, enlacesExternos };
  }
  const parsed = frontmatterSchema.safeParse(crudo);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      err(`frontmatter · ${issue.path.join(".") || "(raíz)"}: ${issue.message}`);
    }
    return { errores, enlacesExternos };
  }
  const fm: Frontmatter = parsed.data;

  if (nombre) {
    const [, recorrido, orden, slug] = nombre;
    if (recorrido !== fm.recorrido)
      err(`El archivo dice recorrido «${recorrido}» pero el frontmatter dice «${fm.recorrido}».`);
    if (Number(orden) !== fm.orden)
      err(`El archivo dice orden ${orden} pero el frontmatter dice ${fm.orden}.`);
    if (slug !== fm.id) err(`El archivo dice slug «${slug}» pero el frontmatter dice id «${fm.id}».`);
  }

  // --- Enlaces y glosario del frontmatter
  const revisarEnlace = (url: string, donde: string) => {
    if (url.startsWith("#") || url.startsWith("mailto:")) return;
    if (/^https?:\/\//i.test(url)) {
      enlacesExternos.push(url);
      return;
    }
    if (!url.startsWith("/")) {
      err(`${donde}: el enlace «${url}» debe empezar con / (ruta interna) o con https://.`, "link");
      return;
    }
    const ruta = url.split(/[?#]/)[0];
    if (RUTAS_APP.includes(ruta) || ctx.existeEnPublic(ruta)) return;
    const reto = /^\/reto\/([^/]+)$/.exec(ruta);
    if (reto && ctx.slugsRetos.has(reto[1])) return;
    err(`${donde}: el enlace interno «${url}» no existe (ni en public/ ni como ruta de la app).`, "link");
  };
  const revisarGlosario = (texto: string, donde: string) => {
    for (const m of texto.matchAll(/\[\[([^\]]+)\]\]/g)) {
      const clave = m[1];
      if (!idKebab.safeParse(clave).success) err(`${donde}: término de glosario inválido «${clave}».`);
      else if (ctx.glosario && !(clave in ctx.glosario))
        err(`${donde}: el término «${clave}» no está en content/glosario.yml.`);
    }
  };

  fm.recursos.forEach((r, i) => revisarEnlace(r.url, `frontmatter · recursos.${i}.url`));
  for (const [campo, valor] of [
    ["resumen", fm.resumen],
    ["para_que_sirve", fm.para_que_sirve],
    ["entrega.instruccion", fm.entrega.instruccion],
    ...fm.antes_de_empezar.map((t, i) => [`antes_de_empezar.${i}`, t] as const),
  ] as const) {
    revisarGlosario(valor, `frontmatter · ${campo}`);
  }

  // --- Cuerpo MDX
  const lineas = partes.cuerpo.split("\n");
  const desfase = partes.lineasFrontmatter;
  const L = (n: Nodo) => (n.position ? ` (línea ${n.position.start.line + desfase})` : "");

  let raiz: Nodo;
  try {
    raiz = unified().use(remarkParse).use(remarkMdx).parse(partes.cuerpo) as unknown as Nodo;
  } catch (e) {
    const linea = (e as { line?: number }).line;
    err(`El cuerpo MDX no se puede leer${linea ? ` (línea ${linea + desfase})` : ""}: ${(e as Error).message}`);
    return { errores, enlacesExternos };
  }

  const pasos: Reto["pasos"] = [];
  let siAlgoFallaFuente: string | undefined;
  let paraIrMasAllaFuente: string | undefined;
  const idsVistos = new Set<string>();
  let nSiAlgoFalla = 0;
  let nMasAlla = 0;

  const interior = (n: Nodo): string | null => {
    const hijos = n.children ?? [];
    if (!hijos.length || !n.position) return null;
    const desde = hijos[0].position!.start.line;
    const hasta = hijos[hijos.length - 1].position!.end.line;
    if (desde <= n.position.start.line) {
      err(`<${n.name}> debe tener su contenido en líneas propias, debajo de la etiqueta de apertura${L(n)}.`);
      return null;
    }
    return lineasSinSangria(lineas, desde, hasta);
  };

  for (const hijo of raiz.children ?? []) {
    if (hijo.type === "mdxJsxFlowElement" && hijo.name && BLOQUES_RAIZ.has(hijo.name)) continue;
    err(
      `Todo el contenido va dentro de <Paso>, <SiAlgoFalla> o <ParaIrMasAlla>; hay contenido suelto${L(hijo)}.`,
    );
  }

  recorrer(raiz, (n, ancestros) => {
    // JS dentro del MDX: no se admite (el contenido son textos, no código).
    if (n.type === "mdxjsEsm" || n.type === "mdxFlowExpression" || n.type === "mdxTextExpression") {
      err(`No se admiten expresiones {…} ni import/export en un reto${L(n)}.`);
      return;
    }
    if (n.type === "text" && n.value) revisarGlosario(n.value, `cuerpo${L(n)}`);
    if ((n.type === "link" || n.type === "image" || n.type === "definition") && n.url) {
      revisarEnlace(n.url, `cuerpo${L(n)}`);
    }
    if (!esJsx(n)) return;

    const nombreC = n.name ?? "";
    if (!COMPONENTES.has(nombreC)) {
      err(
        `Componente no permitido <${nombreC || "></"}>${L(n)}. Permitidos: ${COMPONENTES_MDX.join(", ")}.`,
      );
      return;
    }
    if (n.attributes?.some((a) => a.type !== "mdxJsxAttribute" || typeof a.value !== "string")) {
      err(`Los atributos de <${nombreC}> deben ser textos entre comillas, sin {…}${L(n)}.`);
    }
    const dentroDe = (nombre: string) => ancestros.some((a) => esJsx(a) && a.name === nombre);

    if (BLOQUES_RAIZ.has(nombreC) && ancestros.some(esJsx)) {
      err(`<${nombreC}> no puede ir dentro de otro componente${L(n)}.`);
    }

    switch (nombreC) {
      case "Paso": {
        const id = atributo(n, "id");
        const titulo = atributo(n, "titulo");
        if (!id || !idKebab.safeParse(id).success) {
          err(`<Paso> necesita un id en kebab-case (por ejemplo id="duplicar-plantilla")${L(n)}.`);
        } else if (idsVistos.has(id)) {
          err(`El id de paso «${id}» está repetido; cada paso necesita un id único${L(n)}.`);
        } else idsVistos.add(id);
        if (!titulo?.trim()) err(`<Paso${id ? ` id="${id}"` : ""}> necesita titulo${L(n)}.`);

        let deberiasVer = 0;
        recorrer(n, (d) => {
          if (esJsx(d) && d.name === "DeberiasVer") deberiasVer++;
        });
        if (deberiasVer !== 1) {
          err(
            `El paso «${id ?? "?"}» debe tener exactamente un <DeberiasVer> (tiene ${deberiasVer})${L(n)}.`,
          );
        }
        const cuerpo = interior(n);
        if (id && titulo && cuerpo !== null) pasos.push({ id, titulo, fuente: cuerpo });
        break;
      }
      case "DeberiasVer":
        if (!dentroDe("Paso")) err(`<DeberiasVer> solo puede ir dentro de un <Paso>${L(n)}.`);
        if (!n.children?.length) err(`<DeberiasVer> no puede estar vacío${L(n)}.`);
        break;
      case "Media": {
        const src = atributo(n, "src");
        const desc = atributo(n, "descripcion");
        if (!dentroDe("Paso")) err(`<Media> solo puede ir dentro de un <Paso>${L(n)}.`);
        if (!src) err(`<Media> necesita src${L(n)}.`);
        else {
          if (!src.startsWith("/")) err(`<Media src> debe ser una ruta que empiece con /${L(n)}.`, "link");
          else revisarEnlace(src, `<Media src>${L(n)}`);
          if (!esVideo(src) && !/\.(png|jpe?g|webp|gif|svg)$/i.test(src))
            err(`<Media src="${src}"> debe ser mp4, webm o una imagen${L(n)}.`);
        }
        if (!desc?.trim()) err(`<Media> necesita descripcion (accesibilidad)${L(n)}.`);
        break;
      }
      case "Recurso": {
        const titulo = atributo(n, "titulo");
        const tipo = atributo(n, "tipo");
        const url = atributo(n, "url");
        if (!dentroDe("Paso") && !dentroDe("SiAlgoFalla") && !dentroDe("ParaIrMasAlla"))
          err(`<Recurso> debe ir dentro de un bloque${L(n)}.`);
        if (!titulo?.trim()) err(`<Recurso> necesita titulo${L(n)}.`);
        if (!tipo || !["guia", "video", "plantilla", "documento", "herramienta", "externo"].includes(tipo))
          err(`<Recurso> tiene un tipo inválido «${tipo ?? ""}»${L(n)}.`);
        const idioma = atributo(n, "idioma");
        if (idioma && !["es", "en"].includes(idioma)) err(`<Recurso> tiene un idioma inválido «${idioma}»${L(n)}.`);
        if (!url) err(`<Recurso> necesita url${L(n)}.`);
        else if (!/^(https?:\/\/|\/)/i.test(url)) err(`<Recurso url="${url}"> no es una URL válida${L(n)}.`);
        else revisarEnlace(url, `<Recurso url>${L(n)}`);
        break;
      }
      case "SiAlgoFalla":
        if (++nSiAlgoFalla > 1) err(`Solo puede haber un <SiAlgoFalla>${L(n)}.`);
        siAlgoFallaFuente = interior(n) ?? undefined;
        break;
      case "ParaIrMasAlla":
        if (++nMasAlla > 1) err(`Solo puede haber un <ParaIrMasAlla>${L(n)}.`);
        paraIrMasAllaFuente = interior(n) ?? undefined;
        break;
    }
  });

  if (pasos.length === 0 && !errores.some((e) => e.mensaje.includes("<Paso"))) {
    err("El reto necesita al menos un <Paso>.");
  }

  if (errores.length > 0) return { errores, enlacesExternos };

  const reto: Reto = {
    id: fm.id,
    slug: fm.id,
    orden: fm.orden,
    titulo: fm.titulo,
    resumen: fm.resumen,
    paraQueSirve: fm.para_que_sirve,
    categoria: fm.categoria,
    nivel: fm.nivel,
    areas: fm.areas,
    recorrido: fm.recorrido,
    duracionMin: fm.duracion_min,
    herramientas: fm.herramientas,
    version: fm.version,
    estado: fm.estado,
    antesDeEmpezar: fm.antes_de_empezar,
    entrega: fm.entrega,
    recursos: fm.recursos.map((r) => ({
      titulo: r.titulo,
      tipo: r.tipo,
      url: r.url,
      idioma: r.idioma,
      duracionMin: r.duracion_min,
    })),
    pasos,
    siAlgoFallaFuente,
    paraIrMasAllaFuente,
  };
  return { errores, reto, enlacesExternos };
}
