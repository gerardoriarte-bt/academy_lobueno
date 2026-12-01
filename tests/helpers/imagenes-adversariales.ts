/** Variantes adversariales de las imágenes de prueba (S4, checker): todas generadas en el test. */
import { chunkWebp, MARCA, marcador, texto, u32le, unir } from "./imagenes.ts";

const SOI = new Uint8Array([0xff, 0xd8]);
const EOI = new Uint8Array([0xff, 0xd9]);
const EXIF_GPS = () => marcador(0xe1, unir(texto("Exif\0\0MM\0*"), texto(`GPSLatitude=${MARCA}`)));
const JFIF = () => marcador(0xe0, unir(texto("JFIF\0"), new Uint8Array([1, 1, 0, 0, 1, 0, 1, 0, 0])));

/** Datos entrópicos con un 0xFF escapado (FF00) y un reinicio (FFD0), como los de un JPEG real. */
export const SCAN_CON_ESCAPES = new Uint8Array([0x12, 0xff, 0x00, 0x34, 0xff, 0xd0, 0x56, 0x78]);
export const SCAN_2 = new Uint8Array([0xaa, 0xbb, 0xff, 0x00, 0xcc]);

/** MPO: imagen principal limpia y, DESPUÉS de su EOI, una 2.ª imagen completa con EXIF/GPS y XMP. */
export function jpegMpoConSegundaImagen(): Uint8Array {
  const principal = unir(
    SOI, JFIF(),
    marcador(0xdb, new Uint8Array(65).fill(1)),
    marcador(0xc0, new Uint8Array([8, 0, 1, 0, 1, 1, 1, 0x11, 0])),
    marcador(0xda, new Uint8Array([1, 1, 0, 0, 63, 0])),
    SCAN_CON_ESCAPES, EOI,
  );
  const segunda = unir(
    SOI, EXIF_GPS(),
    marcador(0xe1, texto(`http://ns.adobe.com/xap/1.0/\0<x:xmpmeta>${MARCA}</x:xmpmeta>`)),
    marcador(0xda, new Uint8Array([1, 1, 0, 0, 63, 0])),
    new Uint8Array([1, 2, 3]), EOI,
  );
  return unir(principal, segunda);
}

/** JPEG progresivo con un APP1/EXIF con GPS y un comentario ENTRE el primer scan y el segundo. */
export function jpegProgresivoConExifEntreScans(): Uint8Array {
  return unir(
    SOI, JFIF(),
    marcador(0xdb, new Uint8Array(65).fill(1)),
    marcador(0xc2, new Uint8Array([8, 0, 1, 0, 1, 1, 1, 0x11, 0])),
    marcador(0xda, new Uint8Array([1, 1, 0, 0, 0, 0])), SCAN_CON_ESCAPES,
    EXIF_GPS(),
    marcador(0xfe, texto(`comentario ${MARCA}`)),
    marcador(0xc4, new Uint8Array(17).fill(0)),
    marcador(0xda, new Uint8Array([1, 1, 0, 1, 5, 0])), SCAN_2,
    EOI,
  );
}

/** WebP con un chunk desconocido (que puede llevar lo que sea) además de EXIF. */
export function webpConChunkDesconocido(): Uint8Array {
  const vp8l = new Uint8Array([0x2f, 0, 0, 0, 0x10, 0x07, 0x10, 0x11, 0x11, 0x88, 0x88, 0xfe, 0x07, 0]);
  const cuerpo = unir(texto("WEBP"), chunkWebp("VP8L", vp8l), chunkWebp("ZZZZ", texto(`desconocido ${MARCA}`)), chunkWebp("EXIF", texto(MARCA)));
  return unir(texto("RIFF"), u32le(cuerpo.length), cuerpo);
}
