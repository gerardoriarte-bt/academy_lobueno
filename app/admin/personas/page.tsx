import type { Metadata } from "next";
import { DesbloquearForm } from "@/components/admin/desbloquear-form";
import { requireSuperadmin } from "@/lib/auth/dal";
import { listarMeTrabe, listarPersonas, type FilaMeTrabe, type FilaPersona } from "@/lib/admin/personas";
import { fechaHoraTexto, haceTexto } from "@/lib/tiempo";

export const metadata: Metadata = { title: "Personas · Admin" };

function retoTexto(p: FilaPersona): string {
  if (p.situacion === "sin_ingreso") return "Todavía no ha ingresado";
  if (p.retoActual) return `${p.retoActual.orden} · ${p.retoActual.titulo}`;
  return p.situacion === "termino_lo_disponible" ? "Terminó los retos disponibles" : "Sin empezar";
}

function pasoTexto(p: FilaPersona): string {
  if (!p.pasoActual) return p.retoActual ? "Todos los pasos hechos" : "—";
  return `Paso ${p.pasoActual.numero} de ${p.pasoActual.total} · ${p.pasoActual.titulo}`;
}

function nivelTexto(p: FilaPersona): string {
  if (p.situacion === "sin_ingreso") return "—";
  return p.nivel ? `${p.nivel} · ${p.area}${p.empresa ? ` · ${p.empresa}` : ""}` : "Sin nivelación";
}

function trabeTexto(t: FilaMeTrabe | null, ahora: Date): string {
  if (!t) return "Ninguno";
  return `${haceTexto(t.creadoEn, ahora)} · ${t.pasoTitulo} · «${t.motivo}»`;
}

// Datos reales (S3). Ya detrás del guard de /admin (I2). Sin rankings ni comparaciones (regla 7):
// el orden es alfabético por email.
export default async function PersonasPage() {
  await requireSuperadmin();
  const ahora = new Date();
  const [personas, trabes] = await Promise.all([listarPersonas(), listarMeTrabe({ limite: 30 })]);

  const tareas = personas.filter((p) => p.tarea);

  return (
    <div className="space-y-10">
      <header>
        <h1 className="text-3xl font-bold sm:text-4xl">Personas</h1>
        <p className="mt-2 text-lg text-neutral-700">
          Dónde está cada persona y quién necesita ayuda. Los «Me trabé» aparecen al instante.
        </p>
      </header>

      {personas.length === 0 ? (
        <p className="rounded-card border border-neutral-200 bg-neutral-0 p-6 text-neutral-900">
          Todavía no hay participantes. Invítalos desde Acceso y aquí verás su avance.
        </p>
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-card border border-neutral-200 bg-neutral-0 md:block">
            <table className="w-full text-left">
              <caption className="sr-only">Avance de cada persona</caption>
              <thead className="bg-neutral-100 text-sm text-neutral-900">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold">Persona</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Nivel y área</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Reto actual</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Paso actual</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Última actividad</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Último «Me trabé»</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Desbloqueo manual</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 align-top text-neutral-900">
                {personas.map((p) => (
                  <tr key={p.email}>
                    <th scope="row" className="px-4 py-3 font-medium">
                      {p.nombre}
                      <span className="block text-sm font-normal text-neutral-700">{p.email}</span>
                    </th>
                    <td className="px-4 py-3">{nivelTexto(p)}</td>
                    <td className="px-4 py-3">{retoTexto(p)}</td>
                    <td className="px-4 py-3">{pasoTexto(p)}</td>
                    <td className="px-4 py-3">{p.ultimaActividad ? haceTexto(p.ultimaActividad, ahora) : "Sin actividad"}</td>
                    <td className="px-4 py-3">{trabeTexto(p.ultimoMeTrabe, ahora)}</td>
                    <td className="px-4 py-3">
                      {p.userId ? (
                        <DesbloquearForm variante="tabla" userId={p.userId} nombre={p.nombre} opciones={p.desbloqueables} />
                      ) : (
                        <span className="text-sm text-neutral-700">Cuando ingrese</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="space-y-3 md:hidden">
            {personas.map((p) => (
              <li key={p.email} className="rounded-card border border-neutral-200 bg-neutral-0 p-4">
                <h2 className="text-lg font-bold">{p.nombre}</h2>
                <p className="text-sm text-neutral-700">{p.email}</p>
                <dl className="mt-3 space-y-2 text-sm">
                  <div>
                    <dt className="font-semibold">Nivel y área</dt>
                    <dd>{nivelTexto(p)}</dd>
                  </div>
                  <div>
                    <dt className="font-semibold">Reto actual</dt>
                    <dd>{retoTexto(p)}</dd>
                  </div>
                  <div>
                    <dt className="font-semibold">Paso actual</dt>
                    <dd>{pasoTexto(p)}</dd>
                  </div>
                  <div>
                    <dt className="font-semibold">Última actividad</dt>
                    <dd>{p.ultimaActividad ? haceTexto(p.ultimaActividad, ahora) : "Sin actividad"}</dd>
                  </div>
                  <div>
                    <dt className="font-semibold">Último «Me trabé»</dt>
                    <dd>{trabeTexto(p.ultimoMeTrabe, ahora)}</dd>
                  </div>
                </dl>
                {p.userId && (
                  <div className="mt-4">
                    <DesbloquearForm variante="tarjeta" userId={p.userId} nombre={p.nombre} opciones={p.desbloqueables} />
                  </div>
                )}
              </li>
            ))}
          </ul>
        </>
      )}

      {tareas.length > 0 && (
        <section aria-labelledby="tareas-titulo" className="space-y-3">
          <h2 id="tareas-titulo" className="text-2xl font-bold">
            Tareas que quieren que la IA haga
          </h2>
          <p className="text-neutral-700">Lo que cada persona contó al final de la nivelación. Solo lo ves tú.</p>
          <ul className="space-y-3">
            {tareas.map((p) => (
              <li key={p.email} className="rounded-card border border-neutral-200 bg-neutral-0 p-4">
                <p className="font-semibold text-neutral-900">
                  {p.nombre} · {p.area}
                  {p.empresa ? ` · ${p.empresa}` : ""}
                </p>
                <p className="mt-1 whitespace-pre-line text-neutral-900">{p.tarea}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="trabes-titulo" className="space-y-3">
        <h2 id="trabes-titulo" className="text-2xl font-bold">
          «Me trabé» recientes
        </h2>
        {trabes.length === 0 ? (
          <p className="rounded-card border border-neutral-200 bg-neutral-0 p-6 text-neutral-900">
            Nadie se ha trabado todavía. Cuando alguien toque «Me trabé» en un paso, lo verás aquí con su nombre, el reto y el paso.
          </p>
        ) : (
          <ul className="space-y-3">
            {trabes.map((t) => (
              <li key={t.id} className="rounded-card border border-neutral-200 bg-neutral-0 p-4">
                <p className="font-semibold text-neutral-900">
                  {t.persona} · Reto {t.retoTitulo}
                </p>
                <p className="text-neutral-900">
                  Paso: {t.pasoTitulo} · «{t.motivo}»
                </p>
                {t.texto && <p className="mt-1 text-neutral-700">Escribió: {t.texto}</p>}
                <p className="mt-1 text-sm text-neutral-700">{fechaHoraTexto(t.creadoEn)} (hora de Bogotá)</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
