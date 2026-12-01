import { describe, expect, it } from "vitest";
import { detectarFormato, validarYLimpiarImagen } from "../../lib/entregas/imagen.ts";
import {
  contiene,
  FIRMA_PNG,
  jpegConExif,
  MARCA,
  pngConMetadatos,
  SCAN_JPEG,
  VP8L_WEBP,
  webpConExif,
} from "../helpers/imagenes.ts";

const enc = (s: string) => new TextEncoder().encode(s);
const tipos = (png: Uint8Array) => {
  const v = new DataView(png.buffer, png.byteOffset, png.byteLength);
  const salida: string[] = [];
  for (let i = 8; i < png.length; ) {
    const tipo = String.fromCharCode(...png.subarray(i + 4, i + 8));
    salida.push(tipo);
    if (tipo === "IEND") break;
    i += 12 + v.getUint32(i);
  }
  return salida;
};

describe("I19 · el formato se decide por el CONTENIDO, no por la extensión ni el tipo declarado", () => {
  it("rechaza HTML, SVG, GIF, PDF y texto aunque se llamen .png/.jpg/.webp", () => {
    const falsos: [string, Uint8Array][] = [
      ["HTML con script", enc("<html><script>alert(1)</script></html>")],
      ["SVG", enc('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')],
      ["GIF", enc("GIF89a\u0001\u0000\u0001\u0000")],
      ["PDF", enc("%PDF-1.7\n")],
      ["texto", enc("hola, soy una captura, créeme")],
      ["ejecutable", new Uint8Array([0x4d, 0x5a, 0x90, 0, 3, 0, 0, 0])],
      ["RIFF que no es WebP (WAV)", enc("RIFF\u0004\u0000\u0000\u0000WAVE")],
    ];
    for (const [nombre, bytes] of falsos) {
      expect(validarYLimpiarImagen(bytes), nombre).toEqual({ ok: false, motivo: "formato_no_permitido" });
      expect(detectarFormato(bytes), nombre).toBeNull();
    }
  });

  it("rechaza un archivo vacío", () => {
    expect(validarYLimpiarImagen(new Uint8Array(0))).toEqual({ ok: false, motivo: "vacia" });
  });

  it("rechaza lo que solo FINGE ser imagen (firma correcta, estructura rota)", () => {
    expect(validarYLimpiarImagen(FIRMA_PNG)).toEqual({ ok: false, motivo: "archivo_danado" });
    expect(validarYLimpiarImagen(new Uint8Array([0xff, 0xd8, 0xff]))).toEqual({ ok: false, motivo: "archivo_danado" });
    expect(validarYLimpiarImagen(enc("RIFF\u0004\u0000\u0000\u0000WEBP"))).toEqual({ ok: false, motivo: "archivo_danado" });
    const cortado = pngConMetadatos().subarray(0, 30);
    expect(validarYLimpiarImagen(cortado)).toEqual({ ok: false, motivo: "archivo_danado" });
    const jpegSinFin = jpegConExif().subarray(0, 60);
    expect(validarYLimpiarImagen(jpegSinFin)).toEqual({ ok: false, motivo: "archivo_danado" });
  });
});

// Literal a propósito: si alguien cambia la constante de la app, este test lo nota.
const MAX_BYTES_IMAGEN = 5 * 1024 * 1024;

describe("I19 · tamaño máximo 5 MB, sobre los bytes reales", () => {
  it("5 MB justos pasan; un byte más no", () => {
    const base = pngConMetadatos();
    const justo = pngConMetadatos({ relleno: MAX_BYTES_IMAGEN - base.length });
    expect(justo.length).toBe(MAX_BYTES_IMAGEN);
    expect(validarYLimpiarImagen(justo).ok).toBe(true);
    const demasiado = pngConMetadatos({ relleno: MAX_BYTES_IMAGEN - base.length + 1 });
    expect(demasiado.length).toBe(MAX_BYTES_IMAGEN + 1);
    expect(validarYLimpiarImagen(demasiado)).toEqual({ ok: false, motivo: "muy_grande" });
  });
});

describe("I19 · se borran los metadatos (EXIF con GPS) y la imagen sigue intacta", () => {
  it("PNG: fuera tEXt, eXIf, tIME y la cola; quedan IHDR, IDAT e IEND con los mismos bytes", () => {
    const entrada = pngConMetadatos();
    expect(contiene(entrada, MARCA)).toBe(true);
    expect(tipos(entrada)).toEqual(["IHDR", "tEXt", "eXIf", "tIME", "IDAT", "IEND"]);
    const r = validarYLimpiarImagen(entrada);
    expect(r.ok && r.formato).toBe("png");
    if (!r.ok) throw new Error("no debía fallar");
    expect(contiene(r.bytes, MARCA)).toBe(false);
    expect(contiene(r.bytes, "COLA")).toBe(false);
    expect(tipos(r.bytes)).toEqual(["IHDR", "IDAT", "IEND"]);
    expect(r.mime).toBe("image/png");
    // Los chunks conservados son byte a byte los originales (no se re-codificó nada).
    expect(Array.from(r.bytes.subarray(8, 33))).toEqual(Array.from(entrada.subarray(8, 33)));
  });

  it("JPEG: fuera EXIF, XMP, IPTC, comentario y cola; quedan JFIF y la imagen comprimida", () => {
    const entrada = jpegConExif();
    expect(contiene(entrada, MARCA)).toBe(true);
    expect(contiene(entrada, "Exif")).toBe(true);
    const r = validarYLimpiarImagen(entrada);
    expect(r.ok && r.formato).toBe("jpg");
    if (!r.ok) throw new Error("no debía fallar");
    expect(contiene(r.bytes, MARCA)).toBe(false);
    expect(contiene(r.bytes, "Exif")).toBe(false);
    expect(contiene(r.bytes, "xap")).toBe(false);
    expect(contiene(r.bytes, "Photoshop")).toBe(false);
    expect(contiene(r.bytes, "COLA")).toBe(false);
    expect(contiene(r.bytes, "JFIF")).toBe(true);
    expect([r.bytes[0], r.bytes[1]]).toEqual([0xff, 0xd8]);
    expect([r.bytes.at(-2), r.bytes.at(-1)]).toEqual([0xff, 0xd9]);
    // Los datos de la imagen (después del SOS) llegan idénticos.
    expect(Buffer.from(r.bytes).includes(Buffer.from(SCAN_JPEG))).toBe(true);
    expect(r.mime).toBe("image/jpeg");
  });

  it("WebP: fuera EXIF y XMP, la cabecera VP8X ya no los anuncia y el tamaño RIFF cuadra", () => {
    const entrada = webpConExif();
    expect(contiene(entrada, MARCA)).toBe(true);
    const r = validarYLimpiarImagen(entrada);
    expect(r.ok && r.formato).toBe("webp");
    if (!r.ok) throw new Error("no debía fallar");
    expect(contiene(r.bytes, MARCA)).toBe(false);
    expect(contiene(r.bytes, "EXIF")).toBe(false);
    expect(contiene(r.bytes, "XMP ")).toBe(false);
    const v = new DataView(r.bytes.buffer, r.bytes.byteOffset, r.bytes.byteLength);
    expect(v.getUint32(4, true)).toBe(r.bytes.length - 8);
    const vp8x = r.bytes.indexOf(0x56); // 'V' de VP8X
    expect(String.fromCharCode(...r.bytes.subarray(vp8x, vp8x + 4))).toBe("VP8X");
    const banderas = r.bytes[vp8x + 8];
    expect(banderas & 0x08).toBe(0); // EXIF apagado
    expect(banderas & 0x04).toBe(0); // XMP apagado
    expect(banderas & 0x20).toBe(0x20); // el perfil de color se conserva
    expect(Buffer.from(r.bytes).includes(Buffer.from(VP8L_WEBP))).toBe(true);
    expect(r.mime).toBe("image/webp");
  });
});
