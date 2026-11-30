import type { Metadata } from "next";
import { requireSuperadmin } from "@/lib/auth/dal";
import { PERSONAS_EJEMPLO } from "@/lib/fixtures/admin";

export const metadata: Metadata = { title: "Personas · Admin" };

// Datos de ejemplo (V0). El guard server-side llega en S1-backend.
export default async function PersonasPage() {
  await requireSuperadmin();
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-3xl font-bold sm:text-4xl">Personas</h1>
        <p className="mt-2 text-lg text-neutral-700">
          Dónde está cada persona y quién necesita ayuda. Datos de ejemplo.
        </p>
      </header>

      <div className="hidden overflow-hidden rounded-card border border-neutral-200 bg-neutral-0 md:block">
        <table className="w-full text-left">
          <caption className="sr-only">Avance de cada persona</caption>
          <thead className="bg-neutral-100 text-sm text-neutral-900">
            <tr>
              <th scope="col" className="px-4 py-3 font-semibold">Persona</th>
              <th scope="col" className="px-4 py-3 font-semibold">Reto actual</th>
              <th scope="col" className="px-4 py-3 font-semibold">Paso actual</th>
              <th scope="col" className="px-4 py-3 font-semibold">Última actividad</th>
              <th scope="col" className="px-4 py-3 font-semibold">Último «Me trabé»</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-200 text-neutral-900">
            {PERSONAS_EJEMPLO.map((p) => (
              <tr key={p.id}>
                <th scope="row" className="px-4 py-3 font-medium">
                  {p.nombre}
                  <span className="block text-sm font-normal text-neutral-700">{p.area}</span>
                </th>
                <td className="px-4 py-3">{p.retoActual}</td>
                <td className="px-4 py-3">{p.pasoActual}</td>
                <td className="px-4 py-3">{p.ultimaActividad}</td>
                <td className="px-4 py-3">{p.ultimoMeTrabe ?? "Ninguno"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="space-y-3 md:hidden">
        {PERSONAS_EJEMPLO.map((p) => (
          <li key={p.id} className="rounded-card border border-neutral-200 bg-neutral-0 p-4">
            <h2 className="text-lg font-bold">{p.nombre}</h2>
            <p className="text-sm text-neutral-700">{p.area}</p>
            <dl className="mt-3 space-y-2 text-sm">
              <div>
                <dt className="font-semibold">Reto actual</dt>
                <dd>{p.retoActual}</dd>
              </div>
              <div>
                <dt className="font-semibold">Paso actual</dt>
                <dd>{p.pasoActual}</dd>
              </div>
              <div>
                <dt className="font-semibold">Última actividad</dt>
                <dd>{p.ultimaActividad}</dd>
              </div>
              <div>
                <dt className="font-semibold">Último «Me trabé»</dt>
                <dd>{p.ultimoMeTrabe ?? "Ninguno"}</dd>
              </div>
            </dl>
          </li>
        ))}
      </ul>
    </div>
  );
}
