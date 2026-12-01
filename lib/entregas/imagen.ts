/**
 * Validación y limpieza de capturas (I19), sin dependencias de imágenes.
 * - El formato se decide por los PRIMEROS BYTES (magic bytes), nunca por la extensión ni por el
 *   `Content-Type` que manda el cliente.
 * - Se recorre la estructura del archivo; si no cierra, se rechaza.
 * - Se QUITAN los metadatos a mano: EXIF/XMP/comentarios (JPEG), eXIf/tEXt/zTXt/iTXt/tIME (PNG) y
 *   todo chunk fuera de la lista blanca (WebP, ajustando la cabecera VP8X y el tamaño RIFF). Lo que no se reconoce, se descarta.
 *   Los píxeles no se tocan: no se re-codifica nada.
 */

import { MAX_BYTES_IMAGEN } from "./imagen-limites.ts";

export { MAX_BYTES_IMAGEN };

export type FormatoImagen = "png" | "jpg" | "webp";

export const MIME_POR_FORMATO: Record<FormatoImagen, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  webp: "image/webp",
};

export type ResultadoImagen =
  | { ok: true; formato: FormatoImagen; mime: string; bytes: Uint8Array }
  | { ok: false; motivo: "vacia" | "muy_grande" | "formato_no_permitido" | "archivo_danado" };

const iguales = (a: Uint8Array, desde: number, esperado: number[]) =>
  desde + esperado.length <= a.length && esperado.every((b, i) => a[desde + i] === b);

const ascii = (a: Uint8Array, desde: number, largo: number) =>
  String.fromCharCode(...a.subarray(desde, desde + largo));

export function detectarFormato(a: Uint8Array): FormatoImagen | null {
  if (iguales(a, 0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "png";
  if (iguales(a, 0, [0xff, 0xd8, 0xff])) return "jpg";
  if (a.length >= 12 && ascii(a, 0, 4) === "RIFF" && ascii(a, 8, 4) === "WEBP") return "webp";
  return null;
}

function unir(trozos: Uint8Array[]): Uint8Array {
  const total = trozos.reduce((n, t) => n + t.length, 0);
  const salida = new Uint8Array(total);
  let pos = 0;
  for (const t of trozos) {
    salida.set(t, pos);
    pos += t.length;
  }
  return salida;
}

class Danado extends Error {}

/* ------------------------------------------------------------------ JPEG */

function limpiarJpeg(a: Uint8Array): Uint8Array {
  const salida: Uint8Array[] = [a.subarray(0, 2)]; // SOI
  let i = 2;
  let vistoSos = false;
  while (true) {
    if (i + 1 >= a.length) throw new Danado();
    if (a[i] !== 0xff) throw new Danado();
    let marcador = a[i + 1];
    // Bytes de relleno 0xFF antes del marcador.
    while (marcador === 0xff) {
      i++;
      if (i + 1 >= a.length) throw new Danado();
      marcador = a[i + 1];
    }
    // Marcadores sin largo: TEM, RSTn.
    if (marcador === 0x01 || (marcador >= 0xd0 && marcador <= 0xd7)) {
      salida.push(a.subarray(i, i + 2));
      i += 2;
      continue;
    }
    if (marcador === 0xd8) throw new Danado(); // SOI repetido
    if (marcador === 0xd9) {
      // EOI de la imagen principal: se corta AQUÍ. Todo lo que siga (una 2.ª imagen de un MPO,
      // miniaturas, datos pegados) se descarta.
      if (!vistoSos) throw new Danado();
      salida.push(a.subarray(i, i + 2));
      return unir(salida);
    }
    if (i + 3 >= a.length) throw new Danado();
    const largo = (a[i + 2] << 8) | a[i + 3];
    if (largo < 2 || i + 2 + largo > a.length) throw new Danado();
    const segmento = a.subarray(i, i + 2 + largo);

    const esApp = marcador >= 0xe0 && marcador <= 0xef;
    const esComentario = marcador === 0xfe;
    let conservar = true;
    if (esComentario) conservar = false;
    else if (esApp) {
      // JFIF (APP0), perfil de color ICC (APP2 "ICC_PROFILE") y Adobe (APP14, define el color).
      // Todo lo demás (EXIF/XMP en APP1, IPTC en APP13, MPF, miniaturas) se va, también entre scans.
      if (marcador === 0xe0) conservar = ascii(a, i + 4, 4) === "JFIF";
      else if (marcador === 0xe2) conservar = ascii(a, i + 4, 11) === "ICC_PROFILE";
      else if (marcador === 0xee) conservar = ascii(a, i + 4, 5) === "Adobe";
      else conservar = false;
    }
    if (conservar) salida.push(segmento);
    i += 2 + largo;

    if (marcador === 0xda) {
      vistoSos = true;
      // Datos entrópicos: se copian tal cual hasta el próximo marcador de verdad (se saltan
      // FF00 = byte 0xFF escapado, los RSTn y los 0xFF de relleno). Ahí el bucle decide:
      // otro scan, tablas, APPn/COM que se descartan, o el EOI.
      let j = i;
      while (true) {
        if (j + 1 >= a.length) throw new Danado();
        if (a[j] === 0xff && a[j + 1] !== 0x00 && a[j + 1] !== 0xff && !(a[j + 1] >= 0xd0 && a[j + 1] <= 0xd7)) break;
        j++;
      }
      salida.push(a.subarray(i, j));
      i = j;
    }
  }
}

/* ------------------------------------------------------------------- PNG */

// Chunks que el navegador necesita para pintar la imagen. Todo lo demás se descarta.
const PNG_CONSERVAR = new Set([
  "IHDR", "PLTE", "IDAT", "IEND", "tRNS", "gAMA", "cHRM", "sRGB", "iCCP", "sBIT", "bKGD", "pHYs", "hIST",
  "acTL", "fcTL", "fdAT",
]);

function limpiarPng(a: Uint8Array): Uint8Array {
  const salida: Uint8Array[] = [a.subarray(0, 8)];
  const vista = new DataView(a.buffer, a.byteOffset, a.byteLength);
  let i = 8;
  let primero = true;
  while (true) {
    if (i + 12 > a.length) throw new Danado();
    const largo = vista.getUint32(i);
    const tipo = ascii(a, i + 4, 4);
    const total = 12 + largo;
    if (largo > 0x7fffffff || i + total > a.length) throw new Danado();
    if (primero && tipo !== "IHDR") throw new Danado();
    primero = false;
    if (PNG_CONSERVAR.has(tipo)) salida.push(a.subarray(i, i + total));
    i += total;
    if (tipo === "IEND") return unir(salida); // lo que venga después se descarta
  }
}

/* ------------------------------------------------------------------ WebP */

// Lista blanca: solo lo que hace falta para pintar la imagen. EXIF, XMP y cualquier chunk
// desconocido se descartan.
const WEBP_CONSERVAR = new Set(["VP8X", "VP8 ", "VP8L", "ALPH", "ANIM", "ANMF", "ICCP"]);

function limpiarWebp(a: Uint8Array): Uint8Array {
  const vista = new DataView(a.buffer, a.byteOffset, a.byteLength);
  const tamanoRiff = vista.getUint32(4, true);
  if (tamanoRiff + 8 > a.length || tamanoRiff < 4) throw new Danado();
  const fin = tamanoRiff + 8;
  const chunks: Uint8Array[] = [];
  let i = 12;
  let hayImagen = false;
  while (i < fin) {
    if (i + 8 > fin) throw new Danado();
    const tipo = ascii(a, i + 0, 4);
    const largo = vista.getUint32(i + 4, true);
    const conRelleno = 8 + largo + (largo % 2);
    if (i + 8 + largo > fin) throw new Danado();
    const fin_chunk = Math.min(i + conRelleno, fin);
    if (!WEBP_CONSERVAR.has(tipo)) {
      i += conRelleno;
      continue;
    }
    if (tipo === "VP8 " || tipo === "VP8L" || tipo === "ANMF") hayImagen = true;
    let chunk = a.slice(i, fin_chunk);
    if (tipo === "VP8X") {
      if (largo < 10) throw new Danado();
      chunk[8] = chunk[8] & ~0x0c; // apaga los avisos de EXIF (0x08) y XMP (0x04)
    }
    // Relleno faltante al final de un chunk impar.
    if (chunk.length < conRelleno) {
      const completo = new Uint8Array(conRelleno);
      completo.set(chunk);
      chunk = completo;
    }
    chunks.push(chunk);
    i += conRelleno;
  }
  if (!hayImagen) throw new Danado();
  const cuerpo = unir(chunks);
  const cabecera = new Uint8Array(12);
  cabecera.set(a.subarray(0, 4), 0); // "RIFF"
  new DataView(cabecera.buffer).setUint32(4, 4 + cuerpo.length, true);
  cabecera.set(a.subarray(8, 12), 8); // "WEBP"
  return unir([cabecera, cuerpo]);
}

/* ------------------------------------------------------------- Entrada */

/** Valida (tamaño y formato por contenido) y devuelve la imagen SIN metadatos, lista para guardar. */
export function validarYLimpiarImagen(entrada: Uint8Array): ResultadoImagen {
  if (entrada.length === 0) return { ok: false, motivo: "vacia" };
  if (entrada.length > MAX_BYTES_IMAGEN) return { ok: false, motivo: "muy_grande" };
  const formato = detectarFormato(entrada);
  if (!formato) return { ok: false, motivo: "formato_no_permitido" };
  try {
    const bytes =
      formato === "png" ? limpiarPng(entrada) : formato === "jpg" ? limpiarJpeg(entrada) : limpiarWebp(entrada);
    return { ok: true, formato, mime: MIME_POR_FORMATO[formato], bytes };
  } catch (e) {
    if (e instanceof Danado || e instanceof RangeError) return { ok: false, motivo: "archivo_danado" };
    throw e;
  }
}

export const EXTENSION_POR_FORMATO: Record<FormatoImagen, string> = { png: "png", jpg: "jpg", webp: "webp" };

/** Formato según la clave guardada (la clave la arma el servidor con el formato DETECTADO). */
export function formatoDeClave(clave: string): FormatoImagen | null {
  const ext = clave.split(".").pop();
  return ext === "png" || ext === "jpg" || ext === "webp" ? ext : null;
}
