import { afterEach, describe, expect, it } from "vitest";
import { NOMBRE_CONTACTO, contactosSoporte, textoContactos } from "../../lib/contacto.ts";
import { respuestaSinPermiso } from "../../lib/auth/pagina-403.ts";

describe("contactos de soporte (CONTACTOS_SOPORTE)", () => {
  const antes = process.env.CONTACTOS_SOPORTE;
  afterEach(() => {
    if (antes === undefined) delete process.env.CONTACTOS_SOPORTE;
    else process.env.CONTACTOS_SOPORTE = antes;
  });

  it("sin la variable: los dos nombres, sin correo", () => {
    expect(contactosSoporte({})).toEqual([
      { nombre: "Gerardo Riarte", correo: null },
      { nombre: "Mauricio Pardo", correo: null },
    ]);
    expect(NOMBRE_CONTACTO).toBe("Gerardo Riarte o Mauricio Pardo");
  });

  it("lee «Nombre <correo>; Nombre <correo>» y pasa el correo a minúsculas", () => {
    const c = contactosSoporte({ CONTACTOS_SOPORTE: " Uno Apellido <Uno@Academia.test>;Dos <dos@academia.test>; " });
    expect(c).toEqual([
      { nombre: "Uno Apellido", correo: "uno@academia.test" },
      { nombre: "Dos", correo: "dos@academia.test" },
    ]);
    expect(textoContactos(c)).toBe("Uno Apellido (uno@academia.test) o Dos (dos@academia.test)");
  });

  it("si una entrada está mal escrita, no inventa correos: vuelve a los nombres", () => {
    for (const malo of ["uno@academia.test", "Uno <no-es-correo>", "Uno <a@b.test>; <c@d.test>"]) {
      expect(contactosSoporte({ CONTACTOS_SOPORTE: malo }).every((c) => c.correo === null), malo).toBe(true);
    }
  });

  it("el 403 de /admin muestra los contactos y escapa el HTML", async () => {
    process.env.CONTACTOS_SOPORTE = "Uno <uno@academia.test>";
    const html = await respuestaSinPermiso().text();
    expect(html).toContain("Uno (uno@academia.test)");
    process.env.CONTACTOS_SOPORTE = "Uno&Co <uno@academia.test>";
    expect(await respuestaSinPermiso().text()).toContain("Uno&amp;Co (uno@academia.test)");
  });
});
