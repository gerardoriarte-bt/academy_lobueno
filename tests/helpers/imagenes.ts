/**
 * Imágenes de prueba GENERADAS en el test (cero archivos binarios en el repo, cero datos reales).
 * Cada una trae metadatos con la marca SECRETO (coordenadas falsas, un «autor» inventado) que la
 * plataforma tiene que quitar (I19). Son estructuralmente válidas; no hace falta que se vean.
 */
import { deflateSync } from "node:zlib";

export const MARCA = "SECRETO-GPS-4.7110N-74.0721W";

const TABLA_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = TABLA_CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export const texto = (s: string) => new TextEncoder().encode(s);
export const unir = (...partes: Uint8Array[]): Uint8Array => {
  const salida = new Uint8Array(partes.reduce((n, p) => n + p.length, 0));
  let pos = 0;
  for (const p of partes) {
    salida.set(p, pos);
    pos += p.length;
  }
  return salida;
};
const u32be = (n: number) => new Uint8Array([(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]);
export const u32le = (n: number) => new Uint8Array([n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255]);

function chunkPng(tipo: string, datos: Uint8Array): Uint8Array {
  const cuerpo = unir(texto(tipo), datos);
  return unir(u32be(datos.length), cuerpo, u32be(crc32(cuerpo)));
}

export const FIRMA_PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** PNG 1x1 real con tEXt, eXIf y tIME llenos de la marca, y basura pegada después de IEND. */
export function pngConMetadatos(opciones: { relleno?: number } = {}): Uint8Array {
  const ihdr = unir(u32be(1), u32be(1), new Uint8Array([8, 2, 0, 0, 0]));
  const pixeles = deflateSync(new Uint8Array([0, 249, 115, 22]));
  const idat = opciones.relleno ? unir(pixeles, new Uint8Array(opciones.relleno)) : pixeles;
  return unir(
    FIRMA_PNG,
    chunkPng("IHDR", ihdr),
    chunkPng("tEXt", texto(`Comment\0${MARCA}`)),
    chunkPng("eXIf", texto(`MM\0*${MARCA}`)),
    chunkPng("tIME", new Uint8Array([7, 234, 12, 1, 10, 0, 0])),
    chunkPng("IDAT", idat),
    chunkPng("IEND", new Uint8Array(0)),
    texto(`COLA-${MARCA}`),
  );
}

export const marcador = (m: number, datos: Uint8Array) => unir(new Uint8Array([0xff, m, ((datos.length + 2) >> 8) & 255, (datos.length + 2) & 255]), datos);

/** JPEG estructuralmente válido con JFIF, APP1/EXIF con GPS, APP1/XMP, APP13, un comentario y una cola. */
export function jpegConExif(): Uint8Array {
  const jfif = marcador(0xe0, unir(texto("JFIF\0"), new Uint8Array([1, 1, 0, 0, 1, 0, 1, 0, 0])));
  const exif = marcador(0xe1, unir(texto("Exif\0\0MM\0*"), texto(`GPSLatitude=${MARCA}`)));
  const xmp = marcador(0xe1, texto(`http://ns.adobe.com/xap/1.0/\0<x:xmpmeta>${MARCA}</x:xmpmeta>`));
  const iptc = marcador(0xed, texto(`Photoshop 3.0\0${MARCA}`));
  const comentario = marcador(0xfe, texto(`comentario ${MARCA}`));
  const dqt = marcador(0xdb, new Uint8Array(65).fill(1));
  const sof = marcador(0xc0, new Uint8Array([8, 0, 1, 0, 1, 1, 1, 0x11, 0]));
  const sos = marcador(0xda, new Uint8Array([1, 1, 0, 0, 63, 0]));
  const scan = new Uint8Array([0x12, 0x34, 0x56, 0x78, 0x9a]);
  return unir(
    new Uint8Array([0xff, 0xd8]),
    jfif, exif, xmp, iptc, comentario, dqt, sof, sos, scan,
    new Uint8Array([0xff, 0xd9]),
    texto(`COLA-${MARCA}`),
  );
}

export const SCAN_JPEG = new Uint8Array([0x12, 0x34, 0x56, 0x78, 0x9a]);

export function chunkWebp(tipo: string, datos: Uint8Array): Uint8Array {
  return unir(texto(tipo), u32le(datos.length), datos, datos.length % 2 ? new Uint8Array(1) : new Uint8Array(0));
}

/** WebP con VP8X (avisos de EXIF y XMP encendidos), una imagen VP8L, EXIF y XMP con la marca. */
export function webpConExif(): Uint8Array {
  const vp8x = new Uint8Array(10);
  vp8x[0] = 0x08 | 0x04 | 0x20; // EXIF + XMP + ICC
  const vp8l = new Uint8Array([0x2f, 0, 0, 0, 0x10, 0x07, 0x10, 0x11, 0x11, 0x88, 0x88, 0xfe, 0x07, 0]);
  const cuerpo = unir(
    texto("WEBP"),
    chunkWebp("VP8X", vp8x),
    chunkWebp("VP8L", vp8l),
    chunkWebp("EXIF", texto(`Exif\0\0${MARCA}`)),
    chunkWebp("XMP ", texto(`<x:xmpmeta>${MARCA}</x:xmpmeta>`)),
  );
  return unir(texto("RIFF"), u32le(cuerpo.length), cuerpo);
}

export const VP8L_WEBP = new Uint8Array([0x2f, 0, 0, 0, 0x10, 0x07, 0x10, 0x11, 0x11, 0x88, 0x88, 0xfe, 0x07, 0]);

export function contiene(bytes: Uint8Array, aguja: string): boolean {
  return Buffer.from(bytes).includes(Buffer.from(aguja));
}

export const aBlob = (bytes: Uint8Array, tipo: string) => new Blob([bytes.slice().buffer], { type: tipo });
