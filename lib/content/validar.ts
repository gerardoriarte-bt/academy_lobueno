import { parse as parseYaml } from "yaml";
import remarkMdx from "remark-mdx";
import remarkParse from "remark-parse";
import { unified } from "unified";
import {
  DURACION_RECOMENDADA_MAX,
  atajoSchema,
  idKebab,
  retoSchema,
  type FrontmatterAtajo,
  type FrontmatterReto,
} from "./esquema.ts";
import type { Camino } from "./taxonomia.ts";
import type { Atajo, AvisoContenido, ErrorContenido, Glosario, Recurso, Reto } from "./tipos.ts";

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
  /** Ids de `content/rutas.yml`. Si viene, `ruta` del frontmatter tiene que estar aquí (D12). */
  rutas?: ReadonlySet<string>;
  /** «Hoy» para el aviso de `verificado` viejo (120 días). Por defecto, la fecha real. */
  hoy?: Date;
  /** Solo en pruebas y demo (nunca en producción): un reto `pendiente` se trata como publicado. */
  pendientesAbiertos?: boolean;
};

/** Días tras los cuales un `verificado` viejo da aviso (guía de entrega §3). */
export const DIAS_VERIFICADO_VIEJO = 120;

/** Rutas de la app a las que un reto puede enlazar. */
export const RUTAS_APP: readonly string[] = ["/", "/catalogo", "/nivelacion", "/perfil"];

export const COMPONENTES_MDX = [
  "Paso",
  "DeberiasVer",
  "Ojo",
  "Media",
  "Recurso",
  "SiAlgoFalla",
  "ParaIrMasAlla",
  "Camino",
] as const;
const COMPONENTES = new Set<string>(COMPONENTES_MDX);
/** Bloques que cuelgan de la raíz del archivo. `Paso` también puede ir dentro de un `<Camino>`. */
const BLOQUES_RAIZ = new Set(["Paso", "SiAlgoFalla", "ParaIrMasAlla", "Camino"]);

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

/** `tronco-comun-<orden>-<slug>.mdx` o `ruta-<ruta>-<orden>-<slug>.mdx` (la ruta termina en el primer `-NN-`). */
const NOMBRE_ARCHIVO = /^(?:(tronco-comun)|ruta-([a-z0-9]+(?:-[a-z0-9]+)*?))-(\d{2,})-([a-z0-9]+(?:-[a-z0-9]+)*)\.mdx$/;
const NOMBRE_ATAJO = /^([a-z0-9]+(?:-[a-z0-9]+)*)\.mdx$/;

export type ResultadoValidacion = {
  errores: ErrorContenido[];
  avisos: AvisoContenido[];
  reto?: Reto;
  /** URLs http(s) para el chequeo externo (lychee). */
  enlacesExternos: string[];
};

export type ResultadoValidacionAtajo = Omit<ResultadoValidacion, "reto"> & { atajo?: Atajo };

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

/** `{/* VERIFICAR … *\/}`: los comentarios de MDX son del equipo de contenido y no se renderizan. */
function esComentarioMdx(n: Nodo) {
  return (n.type === "mdxFlowExpression" || n.type === "mdxTextExpression") && /^\s*\/\*[\s\S]*\*\/\s*$/.test(n.value ?? "");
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

type PasoValidado = { id: string; titulo: string; fuente: string; camino?: Camino };

type Analisis<F> = {
  errores: ErrorContenido[];
  avisos: AvisoContenido[];
  enlacesExternos: string[];
  fm?: F;
  pasos: PasoValidado[];
  siAlgoFallaFuente?: string;
  paraIrMasAllaFuente?: string;
};

const aRecurso = (r: {
  titulo: string;
  tipo: Recurso["tipo"];
  url: string;
  idioma?: Recurso["idioma"];
  duracion_min?: number;
  para_que?: string;
  requiere_codigo?: boolean;
}): Recurso => ({
  titulo: r.titulo,
  tipo: r.tipo,
  url: r.url,
  idioma: r.idioma,
  duracionMin: r.duracion_min,
  paraQue: r.para_que,
  requiereCodigo: r.requiere_codigo,
});

/**
 * Validación común de retos y atajos: nombre de archivo, frontmatter (Zod), enlaces, glosario y cuerpo
 * MDX. `tipo` decide el schema y las reglas propias del cuerpo (caminos solo en retos, pasos 2–4 en atajos).
 */
function analizar<F extends FrontmatterReto | FrontmatterAtajo>(
  tipo: "reto" | "atajo",
  nombreArchivo: string,
  fuente: string,
  ctx: ContextoValidacion,
): Analisis<F> {
  const errores: ErrorContenido[] = [];
  const avisos: AvisoContenido[] = [];
  const enlacesExternos: string[] = [];
  const err = (mensaje: string, tipoError: ErrorContenido["tipo"] = "schema") =>
    errores.push({ archivo: nombreArchivo, tipo: tipoError, mensaje });
  const aviso = (mensaje: string) => avisos.push({ archivo: nombreArchivo, mensaje });
  const salir = (): Analisis<F> => ({ errores, avisos, enlacesExternos, pasos: [] });

  // --- Nombre de archivo (D8, D12)
  const nombre = tipo === "reto" ? NOMBRE_ARCHIVO.exec(nombreArchivo) : NOMBRE_ATAJO.exec(nombreArchivo);
  if (!nombre) {
    err(
      tipo === "reto"
        ? "El nombre del archivo debe ser tronco-comun-<orden de 2 dígitos>-<slug>.mdx o ruta-<ruta>-<orden de 2 dígitos>-<slug>.mdx."
        : "El nombre del archivo debe ser <slug>.mdx (kebab-case).",
    );
  }

  // --- Frontmatter
  const partes = separarFrontmatter(fuente);
  if (!partes) {
    err("Falta el frontmatter: el archivo debe empezar con una línea `---`.");
    return salir();
  }
  let crudo: unknown;
  try {
    crudo = parseYaml(partes.yaml);
  } catch (e) {
    err(`El frontmatter no es YAML válido: ${(e as Error).message}`);
    return salir();
  }
  const parsed = (tipo === "reto" ? retoSchema : atajoSchema).safeParse(crudo);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      err(`frontmatter · ${issue.path.join(".") || "(raíz)"}: ${issue.message}`);
    }
    return salir();
  }
  const fm = parsed.data as F;
  const reto = tipo === "reto" ? (fm as FrontmatterReto) : null;
  const pendiente = fm.verificado === "pendiente";

  if (nombre) {
    if (reto) {
      const [, troncoComun, ruta, orden, slug] = nombre;
      const recorrido = troncoComun ? "tronco-comun" : "ruta";
      if (recorrido !== reto.recorrido)
        err(`El archivo dice recorrido «${recorrido}» pero el frontmatter dice «${reto.recorrido}».`);
      if (ruta && ruta !== reto.ruta) err(`El archivo dice ruta «${ruta}» pero el frontmatter dice «${reto.ruta ?? ""}».`);
      if (Number(orden) !== reto.orden) err(`El archivo dice orden ${orden} pero el frontmatter dice ${reto.orden}.`);
      if (slug !== fm.id) err(`El archivo dice slug «${slug}» pero el frontmatter dice id «${fm.id}».`);
    } else if (nombre[1] !== fm.id) {
      err(`El archivo dice slug «${nombre[1]}» pero el frontmatter dice id «${fm.id}».`);
    }
  }
  if (reto?.ruta && ctx.rutas && !ctx.rutas.has(reto.ruta)) {
    err(`frontmatter · ruta: «${reto.ruta}» no está definida en content/rutas.yml.`);
  }

  // --- Avisos de frescura y duración
  if (!pendiente) {
    const hoy = ctx.hoy ?? new Date();
    const dias = Math.floor((hoy.getTime() - new Date(`${fm.verificado}T00:00:00Z`).getTime()) / 86_400_000);
    if (dias > DIAS_VERIFICADO_VIEJO) {
      aviso(`verificado hace ${dias} días (${fm.verificado}): vuelve a probarlo en la cuenta real.`);
    }
  }
  if (reto && reto.duracion_min > DURACION_RECOMENDADA_MAX) {
    aviso(`duracion_min ${reto.duracion_min} pasa de los ${DURACION_RECOMENDADA_MAX} min recomendados.`);
  }

  // --- Enlaces y glosario del frontmatter
  // Un archivo interno que falta en un reto `pendiente` (todavía no se publica) es un aviso; en uno
  // publicado, un error (I9). Los enlaces a retos y a rutas de la app siempre se validan.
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
    const retoLink = /^\/reto\/([^/]+)$/.exec(ruta);
    if (retoLink && ctx.slugsRetos.has(retoLink[1])) return;
    const mensaje = `${donde}: el enlace interno «${url}» no existe (ni en public/ ni como ruta de la app).`;
    if (pendiente && !retoLink) aviso(mensaje);
    else err(mensaje, "link");
  };
  const revisarGlosario = (texto: string, donde: string) => {
    for (const m of texto.matchAll(/\[\[([^\]]+)\]\]/g)) {
      const clave = m[1];
      if (!idKebab.safeParse(clave).success) err(`${donde}: término de glosario inválido «${clave}».`);
      else if (ctx.glosario && !(clave in ctx.glosario))
        err(`${donde}: el término «${clave}» no está en content/glosario.yml.`);
    }
  };

  fm.materiales.forEach((r, i) => revisarEnlace(r.url, `frontmatter · materiales.${i}.url`));
  fm.para_aprender_mas.forEach((r, i) => revisarEnlace(r.url, `frontmatter · para_aprender_mas.${i}.url`));
  const textos: (readonly [string, string])[] = [
    ["resumen", fm.resumen],
    ["para_que_sirve", fm.para_que_sirve],
    ...fm.aplicaciones.map((a, i) => [`aplicaciones.${i}.ejemplo`, a.ejemplo] as const),
    ...fm.materiales.map((m, i) => [`materiales.${i}.para_que`, m.para_que] as const),
  ];
  if (reto) {
    textos.push(["entrega.instruccion", reto.entrega.instruccion]);
    if (reto.entrega.pregunta) textos.push(["entrega.pregunta.texto", reto.entrega.pregunta.texto]);
    reto.antes_de_empezar.forEach((t, i) => textos.push([`antes_de_empezar.${i}`, t]));
    reto.caminos?.forEach((c, i) => c.requisitos.forEach((t, j) => textos.push([`caminos.${i}.requisitos.${j}`, t])));
  }
  for (const [campo, valor] of textos) revisarGlosario(valor, `frontmatter · ${campo}`);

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
    return salir();
  }

  const pasos: PasoValidado[] = [];
  let siAlgoFallaFuente: string | undefined;
  let paraIrMasAllaFuente: string | undefined;
  const idsVistos = new Set<string>();
  const caminosDelFrontmatter = new Set<string>((reto?.caminos ?? []).map((c) => c.id));
  const bloquesCamino = new Map<string, number>();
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
    if (esComentarioMdx(hijo)) continue;
    if (hijo.type === "mdxJsxFlowElement" && hijo.name && BLOQUES_RAIZ.has(hijo.name)) continue;
    err(
      `Todo el contenido va dentro de <Paso>, <Camino>, <SiAlgoFalla> o <ParaIrMasAlla>; hay contenido suelto${L(hijo)}.`,
    );
  }

  recorrer(raiz, (n, ancestros) => {
    // JS dentro del MDX: no se admite (el contenido son textos, no código).
    if (esComentarioMdx(n)) return;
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
    const ancestrosJsx = ancestros.filter(esJsx);

    // `Paso` puede estar en la raíz o dentro de un `<Camino>`; los demás bloques, solo en la raíz.
    if (BLOQUES_RAIZ.has(nombreC)) {
      const soloCamino = nombreC === "Paso" && ancestrosJsx.length === 1 && ancestrosJsx[0].name === "Camino";
      if (ancestrosJsx.length > 0 && !soloCamino) err(`<${nombreC}> no puede ir dentro de otro componente${L(n)}.`);
    }

    switch (nombreC) {
      case "Camino": {
        const id = atributo(n, "id");
        if (!reto) {
          err(`Un atajo no lleva <Camino>${L(n)}.`);
          break;
        }
        if (!id) {
          err(`<Camino> necesita id${L(n)}.`);
          break;
        }
        if (!caminosDelFrontmatter.has(id)) {
          err(`<Camino id="${id}"> no está en \`caminos\` del frontmatter${L(n)}.`);
          break;
        }
        bloquesCamino.set(id, (bloquesCamino.get(id) ?? 0) + 1);
        if (bloquesCamino.get(id) === 2) err(`El camino «${id}» tiene más de un bloque <Camino>${L(n)}.`);
        let nPasos = 0;
        recorrer(n, (d) => {
          if (esJsx(d) && d.name === "Paso") nPasos++;
        });
        if (nPasos < 1 || nPasos > 3) {
          err(`El camino «${id}» debe tener de 1 a 3 pasos (tiene ${nPasos})${L(n)}.`);
        }
        for (const h of n.children ?? []) {
          if (!(h.type === "mdxJsxFlowElement" && h.name === "Paso")) {
            err(`Dentro de <Camino id="${id}"> solo van <Paso>${L(h)}.`);
          }
        }
        break;
      }
      case "Paso": {
        const id = atributo(n, "id");
        const titulo = atributo(n, "titulo");
        if (!id || !idKebab.safeParse(id).success) {
          err(`<Paso> necesita un id en kebab-case (por ejemplo id="duplicar-plantilla")${L(n)}.`);
        } else if (idsVistos.has(id)) {
          err(`El id de paso «${id}» está repetido; cada paso necesita un id único${L(n)}.`);
        } else idsVistos.add(id);
        if (!titulo?.trim()) err(`<Paso${id ? ` id="${id}"` : ""}> necesita titulo${L(n)}.`);

        const deberiasVer: Nodo[] = [];
        const ojos: Nodo[] = [];
        recorrer(n, (d) => {
          if (!esJsx(d)) return;
          if (d.name === "DeberiasVer") deberiasVer.push(d);
          if (d.name === "Ojo") ojos.push(d);
        });
        if (deberiasVer.length !== 1) {
          err(
            `El paso «${id ?? "?"}» debe tener exactamente un <DeberiasVer> (tiene ${deberiasVer.length})${L(n)}.`,
          );
        }
        if (ojos.length > 1) {
          err(`El paso «${id ?? "?"}» debe tener como máximo un <Ojo> (tiene ${ojos.length})${L(n)}.`);
        }
        if (ojos.length === 1 && deberiasVer.length === 1) {
          const lineaOjo = ojos[0].position?.start.line ?? 0;
          const lineaVer = deberiasVer[0].position?.start.line ?? 0;
          if (lineaOjo >= lineaVer) err(`En el paso «${id ?? "?"}» el <Ojo> va antes del <DeberiasVer>${L(ojos[0])}.`);
        }
        const cuerpo = interior(n);
        if (id && titulo && cuerpo !== null) {
          const camino = ancestrosJsx.find((a) => a.name === "Camino");
          const idCamino = camino ? (atributo(camino, "id") as Camino | undefined | null) : undefined;
          pasos.push({ id, titulo, fuente: cuerpo, ...(idCamino ? { camino: idCamino } : {}) });
        }
        break;
      }
      case "DeberiasVer":
        if (!dentroDe("Paso")) err(`<DeberiasVer> solo puede ir dentro de un <Paso>${L(n)}.`);
        if (!n.children?.length) err(`<DeberiasVer> no puede estar vacío${L(n)}.`);
        break;
      case "Ojo":
        if (!dentroDe("Paso")) err(`<Ojo> solo puede ir dentro de un <Paso>${L(n)}.`);
        if (!n.children?.length) err(`<Ojo> no puede estar vacío${L(n)}.`);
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
        const tipoR = atributo(n, "tipo");
        const url = atributo(n, "url");
        if (!dentroDe("Paso") && !dentroDe("SiAlgoFalla") && !dentroDe("ParaIrMasAlla"))
          err(`<Recurso> debe ir dentro de un bloque${L(n)}.`);
        if (!titulo?.trim()) err(`<Recurso> necesita titulo${L(n)}.`);
        if (!tipoR || !["guia", "video", "plantilla", "documento", "herramienta", "externo"].includes(tipoR))
          err(`<Recurso> tiene un tipo inválido «${tipoR ?? ""}»${L(n)}.`);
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
    err(tipo === "reto" ? "El reto necesita al menos un <Paso>." : "El atajo necesita al menos un <Paso>.");
  }
  // Cada camino del frontmatter tiene exactamente un bloque (y al revés: lo otro ya falló arriba).
  for (const id of caminosDelFrontmatter) {
    if (!bloquesCamino.has(id)) err(`El camino «${id}» está en el frontmatter pero no tiene bloque <Camino id="${id}">.`);
  }
  if (tipo === "atajo" && (pasos.length < 2 || pasos.length > 4)) {
    err(`Un atajo lleva de 2 a 4 pasos (tiene ${pasos.length}).`);
  }

  if (errores.length > 0) return { errores, avisos, enlacesExternos, pasos: [] };
  return { errores, avisos, enlacesExternos, fm, pasos, siAlgoFallaFuente, paraIrMasAllaFuente };
}

function estadoDe(verificado: string, ctx: ContextoValidacion): Reto["estado"] {
  return verificado === "pendiente" && !ctx.pendientesAbiertos ? "borrador" : "publicado";
}

/** Títulos de paso que solo abren o entran a una herramienta (aviso desde el nivel 2). */
export const PASO_OBVIO = /^(Abre|Entra|Ingresa|Inicia sesión)\b/i;

export function validarReto(nombreArchivo: string, fuente: string, ctx: ContextoValidacion): ResultadoValidacion {
  const a = analizar<FrontmatterReto>("reto", nombreArchivo, fuente, ctx);
  const { errores, avisos, enlacesExternos } = a;
  if (errores.length > 0 || !a.fm) return { errores, avisos, enlacesExternos };
  const fm = a.fm;
  const reto: Reto = {
    id: fm.id,
    slug: fm.id,
    orden: fm.orden,
    titulo: fm.titulo,
    resumen: fm.resumen,
    paraQueSirve: fm.para_que_sirve,
    ...(fm.idea_clave ? { ideaClave: fm.idea_clave } : {}),
    categorias: fm.categorias,
    nivel: fm.nivel,
    areas: fm.areas,
    recorrido: fm.recorrido,
    ...(fm.ruta ? { ruta: fm.ruta } : {}),
    bloquea: fm.bloquea !== false,
    ...(fm.requiere_equipo ? { requiereEquipo: fm.requiere_equipo } : {}),
    duracionMin: fm.duracion_min,
    herramientas: fm.herramientas,
    version: fm.version,
    verificado: fm.verificado,
    estado: estadoDe(fm.verificado, ctx),
    antesDeEmpezar: fm.antes_de_empezar,
    entrega: fm.entrega,
    aplicaciones: fm.aplicaciones,
    materiales: fm.materiales.map(aRecurso),
    paraAprenderMas: fm.para_aprender_mas.map(aRecurso),
    caminos: (fm.caminos ?? []).map((c) => ({ id: c.id, titulo: c.titulo, requisitos: c.requisitos })),
    pasos: a.pasos,
    siAlgoFallaFuente: a.siAlgoFallaFuente,
    paraIrMasAllaFuente: a.paraIrMasAllaFuente,
  };
  // «Se enseña una vez» (dueño, 2026-12-16): desde el nivel 2, abrir o entrar a una herramienta ya
  // enseñada no es un paso; va en `antes_de_empezar` o en media línea dentro de un paso con contenido.
  if (fm.nivel >= 2) {
    for (const p of a.pasos) {
      if (PASO_OBVIO.test(p.titulo)) {
        avisos.push({
          archivo: nombreArchivo,
          mensaje: `el paso «${p.titulo}» (${p.id}) parece obvio para el nivel ${fm.nivel}: muévelo a antes_de_empezar o súmalo a un paso con contenido (regla «se enseña una vez»).`,
        });
      }
    }
  }
  return { errores, avisos, reto, enlacesExternos };
}

/** Atajos (`content/atajos/`): schema y loader mínimos; todavía no tienen pantalla (TODO S2b). */
export function validarAtajo(nombreArchivo: string, fuente: string, ctx: ContextoValidacion): ResultadoValidacionAtajo {
  const a = analizar<FrontmatterAtajo>("atajo", nombreArchivo, fuente, ctx);
  const { errores, avisos, enlacesExternos } = a;
  if (errores.length > 0 || !a.fm) return { errores, avisos, enlacesExternos };
  const fm = a.fm;
  const atajo: Atajo = {
    id: fm.id,
    slug: fm.id,
    titulo: fm.titulo,
    resumen: fm.resumen,
    paraQueSirve: fm.para_que_sirve,
    ...(fm.idea_clave ? { ideaClave: fm.idea_clave } : {}),
    categorias: fm.categorias,
    areas: fm.areas,
    duracionMin: fm.duracion_min,
    herramientas: fm.herramientas,
    version: fm.version,
    verificado: fm.verificado,
    estado: estadoDe(fm.verificado, ctx),
    aplicaciones: fm.aplicaciones,
    materiales: fm.materiales.map(aRecurso),
    paraAprenderMas: fm.para_aprender_mas.map(aRecurso),
    pasos: a.pasos.map(({ id, titulo, fuente: f }) => ({ id, titulo, fuente: f })),
  };
  return { errores, avisos, atajo, enlacesExternos };
}
