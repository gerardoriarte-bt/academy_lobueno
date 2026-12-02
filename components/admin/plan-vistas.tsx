import Link from "next/link";
import { Check, CircleCheck, CircleX, Lightbulb, PencilLine, TriangleAlert } from "lucide-react";
import { Icon } from "@/components/ui/icon";
import type { CeldaPlan, ChipPlan, CoberturaArea, EstadoCobertura, FilaPlan, ItemChecklist } from "@/lib/admin/plan-calculo";
import { AREA_LABEL, type AreaOTodas } from "@/lib/content/taxonomia";
import { cn } from "@/lib/utils";

const ETIQUETA_CHIP: Record<ChipPlan["tipo"], string> = {
  verificado: "Verificado",
  pendiente: "Pendiente de verificar",
  idea: "Idea",
  "en-escritura": "En escritura",
};

/** Un reto o idea dentro de la matriz: ícono + texto de estado, nunca solo color. Los retos enlazan a /reto/<slug>. */
function Chip({ chip, esAtajo }: { chip: ChipPlan; esAtajo: boolean }) {
  const icono =
    chip.tipo === "verificado" ? CircleCheck : chip.tipo === "pendiente" ? TriangleAlert : chip.tipo === "idea" ? Lightbulb : PencilLine;
  const estado =
    chip.tipo === "pendiente" && chip.porVerificar > 0
      ? `${ETIQUETA_CHIP.pendiente} · ${chip.porVerificar} por verificar`
      : ETIQUETA_CHIP[chip.tipo];
  const cuerpo = (
    <>
      <span className="flex items-start gap-1.5 font-semibold text-neutral-900">
        <Icon as={icono} size={16} className="mt-0.5" />
        <span className="min-w-0 break-words">{chip.titulo}</span>
      </span>
      <span className="pl-[22px] text-xs text-neutral-700">
        {estado}
        {(chip.tipo === "idea" || chip.tipo === "en-escritura") && ` · prioridad ${chip.prioridad}`}
      </span>
    </>
  );
  const base = "flex flex-col gap-0.5 px-2.5 py-2 text-sm";
  const clases: Record<ChipPlan["tipo"], string> = {
    verificado: "border border-neutral-900 bg-neutral-0",
    pendiente: "border border-neutral-400 bg-neutral-100",
    idea: "border border-dashed border-neutral-500 bg-neutral-0",
    "en-escritura": "border border-neutral-500 bg-neutral-100",
  };
  const real = chip.tipo === "verificado" || chip.tipo === "pendiente";
  return (
    <li>
      {real && !esAtajo ? (
        <Link
          href={`/reto/${chip.slug}`}
          className={cn(base, clases[chip.tipo], "rounded-input underline-offset-2 hover:bg-neutral-200")}
        >
          {cuerpo}
          <span className="sr-only">(abrir el reto)</span>
        </Link>
      ) : (
        <div className={cn(base, clases[chip.tipo], "rounded-input")}>{cuerpo}</div>
      )}
    </li>
  );
}

function Celda({ celda, fila }: { celda: CeldaPlan; fila: FilaPlan }) {
  const titulo = celda.nivel === null ? "Atajos" : `Nivel ${celda.nivel}`;
  return (
    <div className="flex flex-col gap-2 border border-neutral-200 bg-neutral-0 p-3">
      <h4 className="text-xs font-semibold uppercase tracking-[0.08em] text-neutral-700">{titulo}</h4>
      {celda.hueco && (
        <p className="flex items-start gap-1.5 bg-neutral-100 px-2.5 py-2 text-sm font-semibold text-neutral-900">
          <Icon as={TriangleAlert} size={16} className="mt-0.5" />
          <span>
            Hueco
            <span className="block text-xs font-normal text-neutral-700">
              {celda.nivel === null
                ? "Todavía no hay ningún atajo hecho."
                : `El mapa espera un reto de nivel ${celda.nivel} en esta ruta.`}
              {celda.sinIdea && " Y no hay ninguna idea cargada."}
            </span>
          </span>
        </p>
      )}
      {!celda.esperada && celda.chips.length === 0 && (
        <p className="text-sm text-neutral-700">
          <span aria-hidden="true">—</span>
          <span className="sr-only">Nada previsto en {fila.titulo}, {titulo}.</span>
        </p>
      )}
      {celda.chips.length > 0 && (
        <ul className="flex flex-col gap-2">
          {celda.chips.map((c) => (
            <Chip key={`${c.tipo}:${c.id}`} chip={c} esAtajo={fila.tipo === "atajos"} />
          ))}
        </ul>
      )}
    </div>
  );
}

export function MatrizPlan({ filas }: { filas: FilaPlan[] }) {
  return (
    <ul className="space-y-6">
      {filas.map((f) => (
        <li key={f.id}>
          <section aria-labelledby={`fila-${f.id}`} className="border-t-[3px] border-neutral-950 bg-neutral-100/60 p-4">
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <h3 id={`fila-${f.id}`} className="font-display text-2xl font-bold">
                {f.titulo}
              </h3>
              <p className="text-sm text-neutral-700">
                {f.tipo === "atajos"
                  ? "10 a 15 minutos, siempre abiertos"
                  : f.planeada
                    ? `Ruta planeada: no se publica hasta tener ${f.faltanParaPublicar > 0 ? "3 retos" : "retos"}${f.faltanParaPublicar > 0 ? ` (faltan ${f.faltanParaPublicar})` : ""}`
                    : `${f.retosReales} ${f.retosReales === 1 ? "reto" : "retos"}${f.tipo === "ruta" && f.faltanParaPublicar > 0 ? ` · faltan ${f.faltanParaPublicar} para llegar a 3` : ""}`}
              </p>
            </div>
            <div className={cn("mt-3 grid gap-3", f.tipo === "atajos" ? "" : "md:grid-cols-3")}>
              {f.celdas.map((c) => (
                <Celda key={c.nivel ?? "atajos"} celda={c} fila={f} />
              ))}
            </div>
          </section>
        </li>
      ))}
    </ul>
  );
}

const COBERTURA: Record<EstadoCobertura, { icono: typeof CircleCheck; texto: string; ayuda: string }> = {
  cubierta: { icono: CircleCheck, texto: "Cubierta", ayuda: "Tiene una ruta propia que arranca en nivel 2." },
  "falta-n2": { icono: TriangleAlert, texto: "Falta entrada n2", ayuda: "Su ruta propia salta del tronco común al nivel 3." },
  "sin-ruta-propia": { icono: CircleX, texto: "Sin ruta propia", ayuda: "Solo tiene rutas que sirven a todas las áreas." },
};

export function CoberturaPlan({ filas }: { filas: CoberturaArea[] }) {
  return (
    <ul className="divide-y divide-neutral-200 border border-neutral-200 bg-neutral-0">
      {filas.map((f) => {
        const e = COBERTURA[f.estado];
        return (
          <li key={f.area} className="grid gap-3 px-4 py-4 md:grid-cols-[minmax(0,12rem)_minmax(0,1fr)_minmax(0,14rem)_minmax(0,14rem)] md:items-start">
            <h3 className="font-display text-xl font-bold">{AREA_LABEL[f.area]}</h3>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.08em] text-neutral-700">Rutas recomendadas</p>
              {f.rutasRecomendadas.length === 0 ? (
                <p className="mt-1 text-sm text-neutral-700">Ninguna todavía.</p>
              ) : (
                <ul className="mt-1 flex flex-wrap gap-1.5">
                  {f.rutasRecomendadas.map((r) => (
                    <li
                      key={r.id}
                      className={cn(
                        "rounded-pill px-2.5 py-1 text-xs font-medium text-neutral-900",
                        r.planeada ? "border border-dashed border-neutral-500" : "bg-neutral-100",
                      )}
                    >
                      {r.titulo}
                      {r.planeada && " (planeada)"}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <p className="tabular text-sm text-neutral-900">
              <span className="block text-xs font-semibold uppercase tracking-[0.08em] text-neutral-700">
                Retos reales en su ruta propia
              </span>
              Nivel 2: <strong>{f.n2}</strong> · Nivel 3: <strong>{f.n3}</strong>
            </p>
            <p className="flex items-start gap-2 text-sm font-semibold text-neutral-900">
              <Icon as={e.icono} className="mt-0.5" />
              <span>
                {e.texto}
                <span className="block text-xs font-normal text-neutral-700">{e.ayuda}</span>
              </span>
            </p>
          </li>
        );
      })}
    </ul>
  );
}

const ESTADO_ITEM: Record<ItemChecklist["estado"], string> = {
  hecho: "Hecho: ya es un reto verificado",
  "ya-es-reto": "Ya es reto, falta verificarlo",
  "en-escritura": "En escritura",
  idea: "Idea",
  hueco: "Hueco sin idea",
};

const areasTexto = (areas: AreaOTodas[]) => areas.map((a) => AREA_LABEL[a]).join(", ");

/** Checklist visual: no se edita en la web, porque el contenido vive en el repo. Se marca solo desde los datos. */
export function ChecklistPlan({ items }: { items: ItemChecklist[] }) {
  return (
    <ol className="divide-y divide-neutral-200 border border-neutral-200 bg-neutral-0">
      {items.map((i) => (
        <li key={i.clave} className="flex items-start gap-3 px-4 py-3">
          <span
            aria-hidden="true"
            className={cn(
              "mt-0.5 inline-flex size-6 shrink-0 items-center justify-center border-2",
              i.hecho ? "border-neutral-900 bg-neutral-900 text-neutral-0" : "border-neutral-500 bg-neutral-0",
            )}
          >
            {i.hecho && <Icon as={Check} size={16} />}
          </span>
          <div className="min-w-0 flex-1">
            <p className={cn("font-semibold text-neutral-900", i.hecho && "line-through")}>{i.titulo}</p>
            <p className="mt-0.5 text-sm text-neutral-700">
              <span className="font-semibold text-neutral-900">{ESTADO_ITEM[i.estado]}</span>
              {" · "}
              {i.prioridad !== null ? `Prioridad ${i.prioridad}` : "Sin prioridad"}
              {" · "}
              {i.ruta}
              {i.nivel !== null && ` · nivel ${i.nivel}`}
              {i.areas.length > 0 && ` · ${areasTexto(i.areas)}`}
            </p>
            {i.nota && <p className="mt-1 text-sm text-neutral-700">{i.nota}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}
