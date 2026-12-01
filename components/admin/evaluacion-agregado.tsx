import { PREGUNTAS } from "@/lib/nivelacion/cuestionario";
import type { Agregado, Distribucion } from "@/lib/nivelacion/reporte";
import { PERFILES, PERFIL_LABEL } from "@/lib/nivelacion/score";
import { NIVEL_LABEL } from "@/lib/content/taxonomia";

function etiquetaOpcion(preguntaId: string, id: string): string {
  const p = PREGUNTAS.find((x) => x.id === preguntaId);
  return p?.opciones?.find((o) => o.id === id)?.texto ?? id;
}

const personasTexto = (n: number) => (n === 1 ? "1 persona" : `${n} personas`);

/** Distribución en el orden de las opciones del cuestionario (no por tamaño: sin «ranking» de nadie). */
function Lista({ titulo, preguntaId, datos, total }: { titulo: string; preguntaId: string; datos: Distribucion; total: number }) {
  const opciones = PREGUNTAS.find((p) => p.id === preguntaId)?.opciones ?? [];
  const filas = opciones.filter((o) => (datos[o.id] ?? 0) > 0);
  return (
    <div>
      <h4 className="font-semibold text-neutral-900">{titulo}</h4>
      {filas.length === 0 ? (
        <p className="text-sm text-neutral-700">Sin respuestas.</p>
      ) : (
        <ul className="mt-1 space-y-1 text-neutral-900">
          {filas.map((o) => (
            <li key={o.id}>
              {o.texto}: {personasTexto(datos[o.id])} ({Math.round((100 * datos[o.id]) / total)} %)
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Dato({ titulo, valor }: { titulo: string; valor: string }) {
  return (
    <div className="rounded-input border border-neutral-200 bg-neutral-50 p-3">
      <dt className="text-sm text-neutral-700">{titulo}</dt>
      <dd className="mt-1 text-2xl font-bold text-neutral-950 tabular">{valor}</dd>
    </div>
  );
}

/** Un grupo del reporte (toda la empresa, un área u «Otras áreas»). Solo agregados: sin nombres. */
export function EvaluacionAgregado({ a }: { a: Agregado }) {
  const herramientas = Object.entries(a.herramientas).sort(([x], [y]) => x.localeCompare(y));
  const filasHerr = PREGUNTAS.find((p) => p.id === "E4")?.filas ?? [];
  return (
    <div className="space-y-5">
      <p className="text-neutral-700">{personasTexto(a.personas)} respondieron.</p>

      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Dato titulo="Usan IA 3 días o más por semana" valor={`${a.usoSemanalPct} %`} />
        <Dato titulo="Usan alguna herramienta con cuenta personal" valor={`${a.cuentaPersonalPct} %`} />
        <Dato titulo="Cuidan los datos de clientes al usar IA" valor={`${a.cuidadoDatosPct} %`} />
        <Dato titulo="Saben qué información pueden usar" valor={`${a.conoceReglasPct} %`} />
        <Dato
          titulo="Ahorro semanal declarado (mediana)"
          valor={a.ahorroMediana ? etiquetaOpcion("E12", a.ahorroMediana) : "—"}
        />
      </dl>

      <div className="grid gap-5 md:grid-cols-2">
        <div>
          <h4 className="font-semibold text-neutral-900">Niveles</h4>
          <ul className="mt-1 space-y-1 text-neutral-900">
            {([1, 2, 3] as const).map((n) => (
              <li key={n}>
                {NIVEL_LABEL[n]}: {personasTexto(a.niveles[n])}
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h4 className="font-semibold text-neutral-900">Perfiles</h4>
          <ul className="mt-1 space-y-1 text-neutral-900">
            {PERFILES.map((p) => (
              <li key={p}>
                {PERFIL_LABEL[p]}: {personasTexto(a.perfiles[p])}
              </li>
            ))}
          </ul>
        </div>
        <Lista titulo="Profundidad de uso" preguntaId="E7" datos={a.profundidad} total={a.personas} />
        <Lista titulo="Entorno del equipo" preguntaId="E13" datos={a.entorno} total={a.personas} />
        <Lista titulo="Tiempo para aprender por semana" preguntaId="E15" datos={a.tiempoAprender} total={a.personas} />
        <Lista titulo="Lo que más los frena" preguntaId="E14" datos={a.barreras} total={a.personas} />
      </div>

      <div>
        <h4 className="font-semibold text-neutral-900">Herramientas y cuentas</h4>
        {herramientas.length === 0 ? (
          <p className="text-sm text-neutral-700">Nadie usó herramientas de IA el último mes.</p>
        ) : (
          <ul className="mt-1 space-y-1 text-neutral-900">
            {filasHerr
              .filter((f) => a.herramientas[f.id])
              .map((f) => (
                <li key={f.id}>
                  {f.texto}: {a.herramientas[f.id].empresa} con cuenta de la empresa, {a.herramientas[f.id].personal} con
                  cuenta personal
                </li>
              ))}
          </ul>
        )}
      </div>
    </div>
  );
}
