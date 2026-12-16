import { Bloque, Cargando, TarjetaEsqueleto } from "@/components/ui/esqueleto";

/** Se ve al instante al navegar mientras el servidor arma la página (antes la pantalla quedaba quieta). */
export default function CargandoParticipante() {
  return (
    <div className="space-y-6">
      <Cargando texto="Cargando…" />
      <Bloque className="h-10 w-2/3 max-w-xl" />
      <Bloque className="h-5 w-full max-w-2xl" />
      <ul aria-hidden="true" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <li key={i}>
            <TarjetaEsqueleto />
          </li>
        ))}
      </ul>
    </div>
  );
}
