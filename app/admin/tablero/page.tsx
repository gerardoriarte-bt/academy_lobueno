import type { Metadata } from "next";
import { RefrescarCada } from "@/components/admin/refrescar-cada";
import { requireSuperadmin } from "@/lib/auth/dal";
import { cargarTablero, type GrupoTablero, type PersonaTablero } from "@/lib/admin/tablero";
import {
  CUADRANTE_ACCION,
  CUADRANTE_LABEL,
  UMBRAL_COMPROMISO_ALTO,
  UMBRAL_NIVEL_ALTO,
  type Cuadrante,
} from "@/lib/puntaje";
import { fechaHoraTexto, haceTexto } from "@/lib/tiempo";

export const metadata: Metadata = { title: "Tablero · Admin" };

const CUADRANTES: Cuadrante[] = ["avanzan", "saben_no_participan", "se_esfuerzan", "en_riesgo"];
const guion = (x: number | null, sufijo = "") => (x === null ? "—" : `${x.toLocaleString("es-CO")}${sufijo}`);

function Indicadores({ g }: { g: GrupoTablero }) {
  const items = [
    { t: "Personas", v: `${g.activas} de ${g.personas} activas` },
    { t: "Nivel IA (mediana)", v: guion(g.medianaNivelIA, " / 1.000") },
    { t: "Compromiso (mediana)", v: guion(g.medianaCompromiso, " / 100") },
    { t: "Avance del tronco común", v: guion(g.avanceTronco, " %") },
    { t: "Retos entregados en 7 días", v: guion(g.retosUltimos7) },
    { t: "Alertas de tiempo", v: guion(g.alertas) },
  ];
  return (
    <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((i) => (
        <div key={i.t} className="rounded-card border border-neutral-200 bg-neutral-0 p-4">
          <dt className="text-sm text-neutral-700">{i.t}</dt>
          <dd className="mt-1 text-2xl font-bold text-neutral-900">{i.v}</dd>
        </div>
      ))}
    </dl>
  );
}

function Matriz({ g }: { g: GrupoTablero }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2" aria-label="Matriz nivel por compromiso">
      {CUADRANTES.map((c) => (
        <li key={c} className="rounded-card border border-neutral-200 bg-neutral-0 p-4">
          <p className="font-semibold text-neutral-900">
            {CUADRANTE_LABEL[c]}: {g.cuadrantes[c]}
          </p>
          <p className="mt-1 text-sm text-neutral-700">{CUADRANTE_ACCION[c]}</p>
        </li>
      ))}
    </ul>
  );
}

function situacionTexto(p: PersonaTablero): string {
  if (p.situacion === "sin_ingreso") return "Todavía no ha ingresado";
  if (p.situacion === "sin_nivelacion") return "Sin nivelación";
  return CUADRANTE_LABEL[p.cuadrante!];
}

function alertasTexto(p: PersonaTablero): string {
  if (!p.alertas.length) return "Ninguna";
  return p.alertas
    .map((a) => `${a.tipo === "muy_rapido" ? "Muy rápido" : "Le costó"}: ${a.titulo} (${a.minutos} de ${a.estimadoMin} min)`)
    .join(" · ");
}

function TablaPersonas({ personas, ahora }: { personas: PersonaTablero[]; ahora: Date }) {
  return (
    <div className="overflow-x-auto rounded-card border border-neutral-200 bg-neutral-0">
      <table className="w-full min-w-[56rem] text-left">
        <caption className="sr-only">Nivel IA, compromiso y avance de cada persona</caption>
        <thead className="bg-neutral-100 text-sm text-neutral-900">
          <tr>
            <th scope="col" className="px-4 py-3 font-semibold">Persona</th>
            <th scope="col" className="px-4 py-3 font-semibold">Situación</th>
            <th scope="col" className="px-4 py-3 font-semibold">Nivel IA</th>
            <th scope="col" className="px-4 py-3 font-semibold">Compromiso</th>
            <th scope="col" className="px-4 py-3 font-semibold">Tronco común</th>
            <th scope="col" className="px-4 py-3 font-semibold">Alertas de tiempo</th>
            <th scope="col" className="px-4 py-3 font-semibold">Última actividad</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-neutral-200 align-top text-neutral-900">
          {personas.map((p) => (
            <tr key={p.email}>
              <th scope="row" className="px-4 py-3 font-medium">
                {p.nombre}
                <span className="block text-sm font-normal text-neutral-700">{p.email}</span>
              </th>
              <td className="px-4 py-3">{situacionTexto(p)}</td>
              <td className="px-4 py-3">
                {p.nivelIA ? (
                  <>
                    {p.nivelIA.total}
                    <span className="block text-sm text-neutral-700">
                      Base {p.nivelIA.base} + {p.nivelIA.ganado} por {p.nivelIA.retosCompletados} retos
                    </span>
                  </>
                ) : (
                  "—"
                )}
              </td>
              <td className="px-4 py-3">
                {p.compromiso ? (
                  <>
                    {p.compromiso.total}
                    <span className="block text-sm text-neutral-700">
                      {p.compromiso.diasActivos} días · {p.compromiso.retosEnVentana} retos · {p.compromiso.sesiones} sesiones (4 semanas)
                    </span>
                  </>
                ) : (
                  "—"
                )}
              </td>
              <td className="px-4 py-3">
                {p.tronco.hechos} de {p.tronco.total}
              </td>
              <td className="px-4 py-3 text-sm">{alertasTexto(p)}</td>
              <td className="px-4 py-3">{p.ultimaActividad ? haceTexto(p.ultimaActividad, ahora) : "Sin actividad"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Ya detrás del guard de /admin (I2). Todo se recalcula en cada pedido (I12) y se refresca cada minuto.
export default async function TableroPage() {
  await requireSuperadmin();
  const t = await cargarTablero();
  const ahora = t.calculadoEn;

  return (
    <div className="space-y-10">
      <RefrescarCada segundos={60} />
      <header>
        <h1 className="text-3xl font-bold sm:text-4xl">Tablero</h1>
        <p className="mt-2 text-lg text-neutral-700">
          Nivel IA y compromiso por empresa, área y persona. Se actualiza solo cada minuto. Calculado: {fechaHoraTexto(ahora)}{" "}
          (hora de Bogotá).
        </p>
        <details className="mt-3 text-neutral-700">
          <summary className="cursor-pointer font-semibold text-neutral-900">Cómo se calcula</summary>
          <ul className="mt-2 list-disc space-y-1 pl-6">
            <li>
              <strong>Nivel IA (0 a 1.000):</strong> base de la nivelación (0 a 300) más 20, 40 o 60 puntos por reto de nivel 1, 2 o
              3, multiplicados por la calidad (aprobado 1,0 · sin revisar 0,75 · ajuste pedido 0,5).
            </li>
            <li>
              <strong>Compromiso (0 a 100), últimas 4 semanas:</strong> días con actividad (40), retos entregados (40) y sesiones (20),
              con tope en 12 días, 4 retos y 8 sesiones.
            </li>
            <li>
              <strong>Alertas de tiempo:</strong> el tiempo de un reto no suma ni resta puntos. Menos del 30 % del estimado es «muy
              rápido» y más del 200 % es «le costó». Es aproximado: el trabajo en Gemini no se ve.
            </li>
            <li>
              <strong>Matriz:</strong> nivel alto desde {UMBRAL_NIVEL_ALTO} y compromiso alto desde {UMBRAL_COMPROMISO_ALTO}.
            </li>
          </ul>
        </details>
      </header>

      {t.personas.length === 0 ? (
        <p className="rounded-card border border-neutral-200 bg-neutral-0 p-6 text-neutral-900">
          Todavía no hay participantes. Invítalos desde Acceso y aquí verás su nivel y su avance.
        </p>
      ) : (
        <>
          <section aria-labelledby="total-titulo" className="space-y-4">
            <h2 id="total-titulo" className="text-2xl font-bold">Todo el grupo</h2>
            <Indicadores g={t.total} />
            <Matriz g={t.total} />
          </section>

          {t.empresas.map((e) => (
            <section key={e.clave} aria-labelledby={`empresa-${e.clave}`} className="space-y-4">
              <h2 id={`empresa-${e.clave}`} className="text-2xl font-bold">{e.etiqueta}</h2>
              <Indicadores g={e} />
              {e.areas.map((a) => {
                return (
                  <details key={a.clave} className="rounded-card border border-neutral-200 bg-neutral-0 p-4">
                    <summary className="cursor-pointer text-lg font-semibold text-neutral-900">
                      {a.etiqueta}: {a.activas} de {a.personas} activas · Nivel IA {guion(a.medianaNivelIA)} · Compromiso{" "}
                      {guion(a.medianaCompromiso)} · Tronco {guion(a.avanceTronco, " %")}
                    </summary>
                    <div className="mt-4 space-y-4">
                      <Matriz g={a} />
                      <TablaPersonas personas={a.miembros} ahora={ahora} />
                    </div>
                  </details>
                );
              })}
            </section>
          ))}
        </>
      )}
    </div>
  );
}

