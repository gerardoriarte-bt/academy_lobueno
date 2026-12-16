import { Bloque, Cargando, TarjetaEsqueleto } from "@/components/ui/esqueleto";

export default function CargandoCatalogo() {
  return (
    <div className="space-y-6">
      <Cargando texto="Cargando el catálogo…" />
      <header>
        <h1 className="text-3xl font-bold sm:text-4xl">Catálogo de retos</h1>
        <Bloque className="mt-3 h-5 w-full max-w-2xl" />
      </header>
      <div className="grid gap-6 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-8">
        <div aria-hidden="true" className="space-y-3 rounded-card border border-neutral-200 bg-neutral-0 p-4">
          <Bloque className="h-11 w-full" />
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Bloque key={i} className="hidden h-9 w-full lg:block" />
          ))}
        </div>
        <div className="space-y-4">
          <Bloque className="h-8 w-56" />
          <ul aria-hidden="true" className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">
            {[0, 1, 2, 3].map((i) => (
              <li key={i}>
                <TarjetaEsqueleto />
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
