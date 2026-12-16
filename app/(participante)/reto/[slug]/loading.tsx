import { Bloque, Cargando } from "@/components/ui/esqueleto";

export default function CargandoReto() {
  return (
    <div>
      <Cargando texto="Cargando el reto…" />
      <Bloque className="mb-4 h-4 w-64" />
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px] xl:gap-12">
        <div className="space-y-4">
          <Bloque className="h-10 w-3/4" />
          <Bloque className="h-5 w-full" />
          <Bloque className="h-5 w-5/6" />
          <Bloque className="mt-6 h-32 w-full rounded-card" />
          {[0, 1, 2].map((i) => (
            <Bloque key={i} className="h-14 w-full rounded-card" />
          ))}
        </div>
        <div className="space-y-4">
          <Bloque className="h-28 w-full rounded-card" />
          <Bloque className="h-40 w-full rounded-card" />
        </div>
      </div>
    </div>
  );
}
