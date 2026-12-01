import type { Metadata } from "next";
import { EvaluacionAgregado } from "@/components/admin/evaluacion-agregado";
import { requireSuperadmin } from "@/lib/auth/dal";
import { cargarReporteEvaluacion } from "@/lib/admin/evaluacion";
import { MINIMO_PERSONAS } from "@/lib/nivelacion/reporte";

export const metadata: Metadata = { title: "Evaluación · Admin" };

/**
 * Reporte de la empresa (evaluación inicial, toma 1). Solo agregados por área: un área con menos de
 * 3 personas no se muestra sola. La única lista con nombres es la de candidatos a referente (E17).
 * TODO (fuera del piloto): comparación entre tomas (Δ), con `calcularDelta` de lib/nivelacion/indicadores.
 */
export default async function EvaluacionPage() {
  await requireSuperadmin();
  const r = await cargarReporteEvaluacion();

  return (
    <div className="space-y-10">
      <header>
        <h1 className="text-3xl font-bold sm:text-4xl">Evaluación inicial</h1>
        <p className="mt-2 text-lg text-neutral-700">
          Cómo usa el equipo la IA hoy, por área y por empresa del grupo. Solo se muestran grupos de {MINIMO_PERSONAS}{" "}
          personas o más, para que nadie quede identificado: las áreas y empresas más pequeñas se juntan en «Otras áreas»
          y «Otras empresas».
        </p>
      </header>

      {!r.total ? (
        <p className="rounded-card border border-neutral-200 bg-neutral-0 p-6 text-neutral-900">
          {r.personas === 0
            ? "Todavía nadie ha respondido la evaluación."
            : `Hay ${r.personas} ${r.personas === 1 ? "persona" : "personas"} con evaluación. El reporte aparece cuando respondan ${MINIMO_PERSONAS} o más.`}
        </p>
      ) : (
        <>
          <section aria-labelledby="total-titulo" className="space-y-3 rounded-card border border-neutral-200 bg-neutral-0 p-5">
            <h2 id="total-titulo" className="text-2xl font-bold">Toda la empresa</h2>
            <EvaluacionAgregado a={r.total} />
          </section>

          {[...r.grupos, ...(r.otras ? [r.otras] : [])].map((g) => (
            <section
              key={g.clave}
              aria-labelledby={`area-${g.clave}`}
              className="space-y-3 rounded-card border border-neutral-200 bg-neutral-0 p-5"
            >
              <h2 id={`area-${g.clave}`} className="text-2xl font-bold">{g.etiqueta}</h2>
              <EvaluacionAgregado a={g.agregado} />
            </section>
          ))}

          {[...r.empresas, ...(r.otrasEmpresas ? [r.otrasEmpresas] : [])].map((g) => (
            <section
              key={`empresa-${g.clave}`}
              aria-labelledby={`empresa-${g.clave}`}
              className="space-y-3 rounded-card border border-neutral-200 bg-neutral-0 p-5"
            >
              <h2 id={`empresa-${g.clave}`} className="text-2xl font-bold">
                {g.clave === "otras" ? g.etiqueta : `Empresa: ${g.etiqueta}`}
              </h2>
              <EvaluacionAgregado a={g.agregado} />
            </section>
          ))}

          {r.textos && (
            <section aria-labelledby="textos-titulo" className="space-y-6">
              <h2 id="textos-titulo" className="text-2xl font-bold">Lo que cuentan, sin nombres</h2>
              <div>
                <h3 className="text-lg font-semibold">Para qué usaron la IA la última vez</h3>
                {r.textos.E5.length === 0 ? (
                  <p className="text-neutral-700">Nadie lo contó.</p>
                ) : (
                  <ul className="mt-2 space-y-2">
                    {r.textos.E5.map((t, i) => (
                      <li key={i} className="whitespace-pre-line rounded-card border border-neutral-200 bg-neutral-0 p-3 text-neutral-900">{t}</li>
                    ))}
                  </ul>
                )}
              </div>
              <div>
                <h3 className="text-lg font-semibold">Tareas que quieren que la IA haga</h3>
                {r.textos.E16.length === 0 ? (
                  <p className="text-neutral-700">Nadie lo contó.</p>
                ) : (
                  <ul className="mt-2 space-y-2">
                    {r.textos.E16.map((t, i) => (
                      <li key={i} className="whitespace-pre-line rounded-card border border-neutral-200 bg-neutral-0 p-3 text-neutral-900">{t}</li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          )}
        </>
      )}

      <section aria-labelledby="referentes-titulo" className="space-y-3">
        <h2 id="referentes-titulo" className="text-2xl font-bold">Candidatos a referente</h2>
        <p className="text-neutral-700">
          Personas que dijeron que les gustaría ser referentes de IA en su área. Es la única lista con nombres.
        </p>
        {r.referentes.length === 0 ? (
          <p className="rounded-card border border-neutral-200 bg-neutral-0 p-6 text-neutral-900">
            Nadie se ha ofrecido todavía.
          </p>
        ) : (
          <ul className="space-y-3">
            {r.referentes.map((p) => (
              <li key={p.email} className="rounded-card border border-neutral-200 bg-neutral-0 p-4">
                <p className="font-semibold text-neutral-900">
                  {p.nombre} · {p.area}
                </p>
                <p className="text-sm text-neutral-700">{p.email} · {p.respuesta === "si" ? "Sí quiere" : "Tal vez"}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
