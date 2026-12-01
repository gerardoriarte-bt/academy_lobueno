/**
 * Plugin remark para el MDX de los retos:
 * 1. `[[termino]]` en un texto se vuelve `<Termino id="termino" />` (glosario inline).
 *    No se usa `{{…}}` porque en MDX `{` abre una expresión de JavaScript.
 * 2. Un párrafo que solo contiene `<DeberiasVer>`, `<Media>` o `<Recurso>` en una línea se
 *    "desenvuelve": son bloques, y un `<div>` dentro de un `<p>` es HTML inválido.
 */

type Nodo = {
  type: string;
  name?: string | null;
  value?: string;
  attributes?: unknown[];
  children?: Nodo[];
};

const BLOQUES_EN_LINEA = new Set(["DeberiasVer", "Ojo", "Media", "Recurso"]);
const TERMINO = /\[\[([a-z0-9-]+)\]\]/g;

function partirTexto(valor: string): Nodo[] {
  const salida: Nodo[] = [];
  let ultimo = 0;
  for (const m of valor.matchAll(TERMINO)) {
    if (m.index > ultimo) salida.push({ type: "text", value: valor.slice(ultimo, m.index) });
    salida.push({
      type: "mdxJsxTextElement",
      name: "Termino",
      attributes: [{ type: "mdxJsxAttribute", name: "id", value: m[1] }],
      children: [],
    });
    ultimo = m.index + m[0].length;
  }
  if (salida.length === 0) return [{ type: "text", value: valor }];
  if (ultimo < valor.length) salida.push({ type: "text", value: valor.slice(ultimo) });
  return salida;
}

function transformar(nodo: Nodo) {
  if (!nodo.children) return;
  nodo.children = nodo.children.flatMap((hijo): Nodo[] => {
    if (hijo.type === "paragraph") {
      const utiles = (hijo.children ?? []).filter((c) => !(c.type === "text" && !c.value?.trim()));
      const unico = utiles[0];
      if (
        utiles.length === 1 &&
        unico.type === "mdxJsxTextElement" &&
        unico.name &&
        BLOQUES_EN_LINEA.has(unico.name)
      ) {
        return [{ ...unico, type: "mdxJsxFlowElement" }];
      }
    }
    if (hijo.type === "text" && hijo.value) return partirTexto(hijo.value);
    return [hijo];
  });
  nodo.children.forEach(transformar);
}

export function remarkRetos() {
  return (arbol: Nodo) => transformar(arbol);
}
