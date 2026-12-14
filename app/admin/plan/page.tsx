import type { Metadata } from "next";
import { ChecklistPlan, CoberturaPlan, MatrizPlan } from "@/components/admin/plan-vistas";
import { ProgressBar } from "@/components/ui/progress-bar";
import { vistaPlan } from "@/lib/admin/plan";
import { requireSuperadmin } from "@/lib/auth/dal";

export const metadata: Metadata = { title: "Plan · Admin" };

// Verificación del contenido: qué retos de qué áreas y niveles faltan desarrollar. Solo lectura:
// el contenido vive en el repo (content/ y content/plan.yml), no se edita en la web.
export default async function PlanAdminPage() {
  await requireSuperadmin();
  const { resumen, matriz, cobertura, checklist } = await vistaPlan();
  const numeros: { valor: number; texto: string }[] = [
    { valor: resumen.publicados, texto: "publicados" },
    { valor: resumen.verificados, texto: "verificados" },
    { valor: resumen.pendientes, texto: "pendientes de verificar" },
    { valor: resumen.enEscritura, texto: "en escritura" },
    { valor: resumen.ideas, texto: "ideas" },
  ];

  return (
    <div className="space-y-14">
      <header className="max-w-[70ch]">
        <h1 className="border-t-[3px] border-neutral-950 pt-3 font-display text-4xl font-extrabold uppercase leading-[0.95] sm:text-5xl">
          Plan de contenido
        </h1>
        <p className="mt-3 text-lg text-neutral-700">
          Qué retos de qué áreas y niveles faltan por desarrollar. Los retos reales salen de{" "}
          <code className="rounded-input bg-neutral-100 px-1">content/</code>; las ideas y los huecos, de{" "}
          <code className="rounded-input bg-neutral-100 px-1">content/plan.yml</code>.
        </p>
        <p className="mt-3 border-l-[3px] border-neutral-950 bg-neutral-0 px-4 py-3 text-sm text-neutral-900">
          Para sumar una idea, pásasela a Claude; él la ubica con las reglas del mapa y actualiza{" "}
          <code className="rounded-input bg-neutral-100 px-1">content/plan.yml</code>.
        </p>
      </header>

      <section aria-labelledby="resumen-titulo">
        <h2 id="resumen-titulo" className="font-display text-3xl font-bold">
          Resumen
        </h2>
        <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {numeros.map((n) => (
            <div key={n.texto} className="border border-neutral-200 bg-neutral-0 p-4">
              <dd className="tabular font-display text-4xl font-extrabold leading-none">{n.valor}</dd>
              <dt className="mt-1 text-sm text-neutral-700">{n.texto}</dt>
            </div>
          ))}
        </dl>
        <ProgressBar
          className="mt-6 max-w-xl"
          valor={resumen.verificados}
          maximo={resumen.total}
          nombre="Avance del plan de contenido"
          etiqueta={`${resumen.verificados} de ${resumen.total} verificados (${resumen.porcentaje} %), contando retos e ideas`}
        />
      </section>

      <section aria-labelledby="matriz-titulo">
        <h2 id="matriz-titulo" className="font-display text-3xl font-bold">
          Ruta por nivel
        </h2>
        <p className="mt-2 max-w-[70ch] text-neutral-700">
          Cada ruta empieza en nivel 2 y termina en nivel 3; el tronco común es nivel 1. Un «hueco» es una celda
          donde el mapa espera un reto y todavía no hay ninguno hecho.
        </p>
        <div className="mt-6">
          <MatrizPlan filas={matriz} />
        </div>
      </section>

      <section aria-labelledby="cobertura-titulo">
        <h2 id="cobertura-titulo" className="font-display text-3xl font-bold">
          Cobertura por área
        </h2>
        <p className="mt-2 max-w-[70ch] text-neutral-700">
          La ruta propia de un área es una ruta publicada que se le recomienda y que no sirve a todas las áreas
          por igual.
        </p>
        <div className="mt-6">
          <CoberturaPlan filas={cobertura} />
        </div>
      </section>

      <section aria-labelledby="pasos-titulo">
        <h2 id="pasos-titulo" className="font-display text-3xl font-bold">
          Próximos pasos
        </h2>
        <p className="mt-2 max-w-[70ch] text-neutral-700">
          Por prioridad (1 es lo primero). Cada casilla se marca sola cuando la idea pasa a ser un reto
          verificado; aquí no se edita.
        </p>
        <div className="mt-6">
          <ChecklistPlan items={checklist} />
        </div>
      </section>
    </div>
  );
}
