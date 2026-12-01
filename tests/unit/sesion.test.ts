import { describe, expect, it } from "vitest";
import { tokensCandidatos } from "../../lib/auth/sesion.ts";

describe("I24 · tokensCandidatos junta los trozos `.N` como el SessionStore de next-auth", () => {
  const token = "abcdefghijklmnopqrstuvwxyz0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

  it("une los trozos `.2`, `.0`, `.1` (en desorden) en el token entero", () => {
    const c = [
      { name: "next-auth.session-token.2", value: token.slice(40) },
      { name: "next-auth.session-token.0", value: token.slice(0, 20) },
      { name: "next-auth.session-token.1", value: token.slice(20, 40) },
    ];
    expect(tokensCandidatos(c, "next-auth.session-token")).toContain(token);
  });

  it("ordena por el número del trozo (`.10` después de `.2`), también con el prefijo `__Secure-`", () => {
    const partes = Array.from({ length: 12 }, (_, i) => String.fromCharCode(97 + i));
    const c = partes.map((v, i) => ({ name: `__Secure-next-auth.session-token.${i}`, value: v })).reverse();
    expect(tokensCandidatos(c, "next-auth.session-token")).toContain(partes.join(""));
  });

  it("incluye también el valor suelto de cada cookie con prefijo de sesión y descarta las ajenas", () => {
    const c = [
      { name: "next-auth.session-token", value: "uno" },
      { name: "__Secure-next-auth.session-token", value: "dos" },
      { name: "otra", value: "tres" },
    ];
    const r = tokensCandidatos(c, "next-auth.session-token");
    expect(r).toEqual(expect.arrayContaining(["uno", "dos"]));
    expect(r).not.toContain("tres");
  });
});
