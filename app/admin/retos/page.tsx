import type { Metadata } from "next";
import Link from "next/link";
import { CircleCheck, Eye, TriangleAlert } from "lucide-react";
import { Icon } from "@/components/ui/icon";
import { RevisionReto } from "@/components/admin/revision-reto";
import { requireSuperadmin } from "@/lib/auth/dal";
import { listarRetosAdmin, type FilaRetoAdmin } from "@/lib/admin/retos";

export const metadata: Metadata = { title: "Retos · Admin" };

function Estado({ fila }: { fila: FilaRetoAdmin }) {
  const clase = "inline-flex flex-col gap-0.5 text-sm font-semibold text-neutral-900";
  if (fila.verificado !== "pendiente") {
    return (
      <span className={clase}>
        <span className="inline-flex items-center gap-1.5">
          <Icon as={CircleCheck} size={16} />
          Verificado el {fila.verificado} (en el repo)
        </span>
      </span>
    );
  }
  if (fila.verificacionPlataforma) {
    return (
      <span className={clase}>
        <span className="inline-flex items-center gap-1.5">
          <Icon as={CircleCheck} size={16} />
          Verificado en la plataforma el {fila.verificacionPlataforma.fecha.slice(0, 10)}
        </span>
        {fila.cambioDesdeVerificacion && (
          <span className="inline-flex items-center gap-1.5 font-normal text-accent-800">
            <Icon as={TriangleAlert} size={16} />
            Cambió desde tu verificación: revísalo de nuevo
          </span>
        )}
      </span>
    );
  }
  return (
    <span className={clase}>
      <span className="inline-flex items-center gap-1.5">
        <Icon as={TriangleAlert} size={16} />
        Pendiente
        {fila.porVerificar > 0 && <span className="font-normal text-neutral-700">· {fila.porVerificar} por verificar</span>}
      </span>
    </span>
  );
}

// Revisión interna del contenido (D7: el superadmin abre cualquier reto, también los pendientes).
export default async function RetosAdminPage() {
  await requireSuperadmin();
  const filas = await listarRetosAdmin();
  const pendientes = filas.filter((f) => f.verificado === "pendiente" && !f.verificacionPlataforma).length;
  const grupos = [...new Set(filas.map((f) => f.grupo))];

  return (
    <div className="space-y-10">
      <header>
        <h1 className="text-3xl font-bold sm:text-4xl">Retos</h1>
        <p className="mt-2 max-w-[70ch] text-lg text-neutral-700">
          Todos los retos, tal como los verá cada persona. Ábrelos para revisarlos aunque estén pendientes o
          bloqueados. {pendientes} de {filas.length} siguen pendientes de verificar.
        </p>
        <p className="mt-2 max-w-[70ch] text-sm text-neutral-700">
          Para publicar uno: hazlo completo con tu cuenta de trabajo, pulsa «Verificar este reto», marca cada punto como
          «Funciona» o «Hay un problema» y pulsa «Marcar como verificado»: se publica al instante. Después usa
          «Copiar para Claude» para que él ponga el reto al día en el repo con tus notas y la fecha.
        </p>
      </header>

      {grupos.map((g) => (
        <section key={g} aria-labelledby={`g-${g}`}>
          <h2 id={`g-${g}`} className="mb-3 text-2xl font-bold">
            {g}
          </h2>
          <ul className="divide-y divide-neutral-200 overflow-hidden rounded-card border border-neutral-200 bg-neutral-0">
            {filas
              .filter((f) => f.grupo === g)
              .map((f) => (
                <li key={f.slug} className="flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-neutral-900">
                      <span className="tabular text-neutral-600">{f.orden}.</span> {f.titulo}
                    </p>
                    <p className="text-sm text-neutral-700">
                      Nivel {f.nivel} · {f.duracionMin} min · {f.pasos} pasos
                      {f.caminos.length > 0 && ` · caminos: ${f.caminos.join(", ")}`} ·{" "}
                      <span className="font-mono text-xs">{f.archivo}</span>
                    </p>
                  </div>
                  <Estado fila={f} />
                  <Link
                    href={`/reto/${f.slug}`}
                    className="inline-flex min-h-11 items-center gap-1.5 font-medium text-neutral-900 underline underline-offset-2 hover:text-accent-800"
                  >
                    <Icon as={Eye} size={16} />
                    Revisar<span className="sr-only"> {f.titulo}</span>
                  </Link>
                  {(f.itemsVerificar.length > 0 || f.verificado === "pendiente") && <RevisionReto fila={f} />}
                </li>
              ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
