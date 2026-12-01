import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ContenidoEntrega } from "../../components/retos/contenido-entrega.tsx";

const html = (tipo: "imagen" | "link" | "texto", contenido: string) =>
  renderToStaticMarkup(createElement(ContenidoEntrega, { entregaId: "00000000-0000-4000-8000-000000000001", tipo, contenido }));

describe("I19 · cómo se muestra lo que entrega una persona", () => {
  it("texto: siempre escapado, nunca HTML vivo", () => {
    const salida = html("texto", '<script>alert(1)</script><img src=x onerror="alert(2)">');
    expect(salida).not.toContain("<script");
    expect(salida).not.toContain("<img");
    expect(salida).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
  });

  it('link https: enlace real con rel="noopener noreferrer" y pestaña nueva', () => {
    const salida = html("link", "https://ejemplo.test/doc?a=1&b=2");
    expect(salida).toContain('href="https://ejemplo.test/doc?a=1&amp;b=2"');
    expect(salida).toContain('rel="noopener noreferrer"');
    expect(salida).toContain('target="_blank"');
  });

  it("link que NO es https (aunque llegara a la base): se muestra como texto, sin href", () => {
    for (const malo of ["javascript:alert(1)", "data:text/html,<script>alert(1)</script>", "http://inseguro.test", "//evil.test"]) {
      const salida = html("link", malo);
      expect(salida, malo).not.toContain("href=");
      expect(salida, malo).not.toContain("<a ");
      expect(salida, malo).not.toContain("<script");
    }
  });

  it("imagen: apunta a la ruta del servidor (que valida y firma), nunca a una URL del bucket", () => {
    const salida = html("imagen", "entregas/usuario/secreta.png");
    expect(salida).toContain('src="/api/entregas/00000000-0000-4000-8000-000000000001/archivo"');
    expect(salida).not.toContain("secreta.png");
    expect(salida).not.toContain("X-Amz");
  });
});
