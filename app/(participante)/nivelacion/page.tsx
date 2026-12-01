import type { Metadata } from "next";
import { NivelacionClient } from "@/components/encuesta/nivelacion-client";
import { ResultadoNivelacion } from "@/components/encuesta/resultado-nivelacion";
import { requireUsuario } from "@/lib/auth/dal";
import { getRetos } from "@/lib/content/retos";
import { aMeta } from "@/lib/content/tipos";
import type { Respuestas } from "@/lib/nivelacion/cuestionario";
import { armarResultado } from "@/lib/nivelacion/resultado-vista";
import { obtenerToma1 } from "@/lib/nivelacion/toma";
import { estadosDe, ordenCatalogo } from "@/lib/unlock";

export const metadata: Metadata = { title: "Evaluación inicial" };

/**
 * Esta es la única pantalla del participante que NO exige la toma 1 (es la que la hace).
 * Si la persona ya la hizo, ve SU propio resultado (la toma 1 no se repite: I11); nunca la de otra (I3).
 */
export default async function NivelacionPage() {
  const usuario = await requireUsuario();
  const toma = await obtenerToma1(usuario.id);
  const retos = getRetos().map(aMeta);
  const primero = retos
    .filter((r) => r.recorrido === "tronco-comun" && r.estado === "publicado")
    .sort((a, b) => a.orden - b.orden)[0];
  let primerReto = primero ? { slug: primero.slug, titulo: primero.titulo, enCurso: false } : null;

  if (toma) {
    // Quien vuelve aquí: el reto que tiene en curso o el siguiente que tiene abierto.
    const { estados } = await estadosDe(usuario.id, retos);
    const ordenados = ordenCatalogo(retos);
    const siguiente =
      ordenados.find((r) => estados.get(r.id)?.estado === "en-curso") ??
      ordenados.find((r) => estados.get(r.id)?.estado === "disponible");
    if (siguiente) {
      primerReto = { slug: siguiente.slug, titulo: siguiente.titulo, enCurso: estados.get(siguiente.id)?.estado === "en-curso" };
    }
    const vista = armarResultado(toma.respuestas as Partial<Respuestas>);
    return (
      <div className="space-y-6">
        <header className="mx-auto max-w-[640px]">
          <h1 className="text-3xl font-bold sm:text-4xl">Evaluación inicial</h1>
          <p className="mt-2 text-lg text-neutral-700">Ya completaste tu evaluación inicial. Solo la haces una vez al empezar.</p>
        </header>
        <ResultadoNivelacion vista={vista} primerReto={primerReto} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header className="mx-auto max-w-[640px]">
        <h1 className="text-3xl font-bold sm:text-4xl">Evaluación inicial</h1>
        <p className="mt-2 text-lg text-neutral-700">
          Son 17 preguntas y toma menos de 7 minutos. Con tus respuestas te decimos por dónde empezar.
          No hay respuestas buenas ni malas. Debes terminarla para ver los retos.
        </p>
      </header>
      <NivelacionClient primerReto={primerReto} />
    </div>
  );
}
