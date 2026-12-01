import { describe, expect, it } from "vitest";
import { validarYLimpiarImagen } from "../../lib/entregas/imagen.ts";
import {
  jpegMpoConSegundaImagen,
  jpegProgresivoConExifEntreScans,
  SCAN_2,
  SCAN_CON_ESCAPES,
  webpConChunkDesconocido,
} from "../helpers/imagenes-adversariales.ts";
import { contiene, MARCA } from "../helpers/imagenes.ts";

const sinRastros = (b: Uint8Array) => {
  for (const aguja of [MARCA, "Exif", "xmpmeta", "xap", "GPSLatitude", "comentario"]) {
    expect(contiene(b, aguja), aguja).toBe(false);
  }
};
const cuenta = (b: Uint8Array, a: number, c: number) => b.reduce((n, x, i) => n + (x === a && b[i + 1] === c ? 1 : 0), 0);
const incluye = (b: Uint8Array, trozo: Uint8Array) => Buffer.from(b).includes(Buffer.from(trozo));

describe("I19 · JPEG: ni la 2.ª imagen de un MPO ni un EXIF entre scans sobreviven", () => {
  it("MPO: se corta en el PRIMER EOI; la segunda imagen (con GPS) no llega al bucket", () => {
    const entrada = jpegMpoConSegundaImagen();
    expect(contiene(entrada, MARCA)).toBe(true);
    const r = validarYLimpiarImagen(entrada);
    if (!r.ok) throw new Error("no debía fallar");
    sinRastros(r.bytes);
    expect(cuenta(r.bytes, 0xff, 0xd9)).toBe(1);
    expect(cuenta(r.bytes, 0xff, 0xd8)).toBe(1);
    expect([r.bytes.at(-2), r.bytes.at(-1)]).toEqual([0xff, 0xd9]);
    expect(incluye(r.bytes, SCAN_CON_ESCAPES)).toBe(true); // FF00 y RST intactos
  });

  it("progresivo: el APP1/EXIF y el comentario entre scans se van; los dos scans quedan idénticos", () => {
    const entrada = jpegProgresivoConExifEntreScans();
    expect(contiene(entrada, MARCA)).toBe(true);
    const r = validarYLimpiarImagen(entrada);
    if (!r.ok) throw new Error("no debía fallar");
    sinRastros(r.bytes);
    expect(incluye(r.bytes, SCAN_CON_ESCAPES)).toBe(true);
    expect(incluye(r.bytes, SCAN_2)).toBe(true);
    expect(cuenta(r.bytes, 0xff, 0xda)).toBe(2);
  });

  it("sin EOI: archivo dañado", () => {
    const sinEoi = jpegProgresivoConExifEntreScans().slice(0, -2);
    expect(validarYLimpiarImagen(sinEoi)).toEqual({ ok: false, motivo: "archivo_danado" });
  });
});

describe("I19 · WebP: lista blanca de chunks", () => {
  it("un chunk desconocido y EXIF se descartan y el tamaño RIFF cuadra", () => {
    const r = validarYLimpiarImagen(webpConChunkDesconocido());
    if (!r.ok) throw new Error("no debía fallar");
    expect(contiene(r.bytes, MARCA)).toBe(false);
    expect(contiene(r.bytes, "ZZZZ")).toBe(false);
    expect(new DataView(r.bytes.buffer, r.bytes.byteOffset).getUint32(4, true)).toBe(r.bytes.length - 8);
  });
});
