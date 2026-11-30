import { Fragment } from "react";
import { Glosario } from "./glosario";

/** Convierte [[termino]] (o {{termino}}) en un término de glosario. El resto es texto plano. */
export function RichText({ texto }: { texto: string }) {
  const partes = texto.split(/(?:\{\{|\[\[)([a-z0-9-]+)(?:\}\}|\]\])/g);
  return (
    <>
      {partes.map((parte, i) =>
        i % 2 === 1 ? <Glosario key={i} termino={parte} /> : <Fragment key={i}>{parte}</Fragment>,
      )}
    </>
  );
}
