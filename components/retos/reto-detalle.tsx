"use client";

import { Clock, Gauge, LifeBuoy, Tag } from "lucide-react";
import { useState } from "react";
import { Icon } from "@/components/ui/icon";
import { ProgressBar } from "@/components/ui/progress-bar";
import { GlosarioProvider } from "@/components/ui/glosario";
import { RichText } from "@/components/ui/rich-text";
import { CATEGORIA_LABEL, NIVEL_LABEL } from "@/lib/content/taxonomia";
import type { Glosario, RetoMeta } from "@/lib/content/tipos";
import { CONTACTO_GER } from "@/lib/fixtures/participante";
import { EntregaPanel } from "./entrega-panel";
import { PasoDesplegable } from "./paso-desplegable";
import { RecursoApoyo } from "./recurso-apoyo";
import { SiAlgoFalla } from "./si-algo-falla";

/** Contenido del reto. El avance vive en estado local (V0): no se guarda. */
export function RetoDetalle({
  reto,
  pasos,
  siAlgoFalla,
  paraIrMasAlla,
  glosario,
  pasosHechosIniciales,
}: {
  reto: RetoMeta;
  /** Contenido MDX de cada paso, renderizado en el servidor (mismo orden que `reto.pasos`). */
  pasos: { id: string; titulo: string; contenido: React.ReactNode }[];
  siAlgoFalla?: React.ReactNode;
  paraIrMasAlla?: React.ReactNode;
  glosario: Glosario;
  pasosHechosIniciales: string[];
}) {
  const [hechos, setHechos] = useState<string[]>(pasosHechosIniciales);
  const [abierto, setAbierto] = useState<string | null>(
    pasos.find((p) => !pasosHechosIniciales.includes(p.id))?.id ?? null,
  );
  const [revisados, setRevisados] = useState<string[]>([]);
  const total = pasos.length;
  const terminado = hechos.length === total;

  function marcarHecho(id: string) {
    setHechos((h) => (h.includes(id) ? h : [...h, id]));
    const i = pasos.findIndex((p) => p.id === id);
    const siguiente = pasos[i + 1];
    setAbierto(siguiente ? siguiente.id : null);
    if (siguiente) document.getElementById(`paso-btn-${siguiente.id}`)?.focus();
  }

  return (
    <GlosarioProvider entradas={glosario}>
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px] xl:gap-12">
      <div className="min-w-0 space-y-8">
        <header>
          <h1 className="text-3xl font-bold sm:text-4xl">{reto.titulo}</h1>
          <p className="mt-3 max-w-[70ch] text-lg text-neutral-700">{reto.paraQueSirve}</p>
          <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-sm text-neutral-700">
            <li className="inline-flex items-center gap-1.5">
              <Icon as={Clock} size={16} />
              {reto.duracionMin} min
            </li>
            <li className="inline-flex items-center gap-1.5">
              <Icon as={Gauge} size={16} />
              Nivel {reto.nivel} · {NIVEL_LABEL[reto.nivel]}
            </li>
            <li className="inline-flex items-center gap-1.5">
              <Icon as={Tag} size={16} />
              {CATEGORIA_LABEL[reto.categoria]}
            </li>
          </ul>
        </header>

        <section aria-labelledby="antes-titulo" className="rounded-card border border-neutral-200 bg-neutral-0 p-5 sm:p-6">
          <h2 id="antes-titulo" className="text-xl font-bold">
            Antes de empezar
          </h2>
          <ul className="mt-3 space-y-1">
            {reto.antesDeEmpezar.map((item) => {
              const id = `antes-${item}`;
              return (
                <li key={item}>
                  <label className="flex min-h-11 cursor-pointer items-center gap-3">
                    <input
                      type="checkbox"
                      checked={revisados.includes(item)}
                      onChange={(e) =>
                        setRevisados((r) => (e.target.checked ? [...r, item] : r.filter((x) => x !== item)))
                      }
                      id={id}
                      className="size-5 shrink-0 accent-neutral-900"
                    />
                    <span>{item}</span>
                  </label>
                </li>
              );
            })}
          </ul>
        </section>

        {reto.recursos.length > 0 && (
          <section aria-labelledby="materiales-titulo">
            <h2 id="materiales-titulo" className="text-xl font-bold">
              Materiales
            </h2>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {reto.recursos.map((r) => (
                <li key={r.titulo}>
                  <RecursoApoyo recurso={r} />
                </li>
              ))}
            </ul>
          </section>
        )}

        <section aria-labelledby="pasos-titulo">
          <h2 id="pasos-titulo" className="text-xl font-bold">
            Pasos
          </h2>
          <ol className="mt-3 space-y-3">
            {pasos.map((paso, i) => (
              <PasoDesplegable
                key={paso.id}
                paso={paso}
                numero={i + 1}
                total={total}
                abierto={abierto === paso.id}
                hecho={hechos.includes(paso.id)}
                onToggle={() => setAbierto((a) => (a === paso.id ? null : paso.id))}
                onMarcarHecho={() => marcarHecho(paso.id)}
                onDesmarcar={() => setHechos((h) => h.filter((x) => x !== paso.id))}
              />
            ))}
          </ol>
          {terminado && (
            <p role="status" className="mt-4 rounded-card bg-neutral-100 p-4 text-neutral-900">
              Listo. Hiciste todos los pasos; ya puedes enviar tu entrega.
            </p>
          )}
        </section>

        {siAlgoFalla && <SiAlgoFalla>{siAlgoFalla}</SiAlgoFalla>}

        {paraIrMasAlla && (
          <section aria-labelledby="mas-alla-titulo">
            <h2 id="mas-alla-titulo" className="text-xl font-bold">
              Para ir más allá
            </h2>
            <div className="mt-2">{paraIrMasAlla}</div>
          </section>
        )}
      </div>

      <aside aria-label="Avance, entrega y ayuda" className="space-y-4 lg:sticky lg:top-6 lg:self-start">
        <section aria-labelledby="avance-titulo" className="rounded-card border border-neutral-200 bg-neutral-0 p-5">
          <h2 id="avance-titulo" className="mb-3 text-lg font-bold">
            Tu avance
          </h2>
          <ProgressBar
            valor={hechos.length}
            maximo={total}
            etiqueta={`${hechos.length} de ${total} pasos`}
            nombre={`Avance de «${reto.titulo}»`}
          />
        </section>
        <EntregaPanel entrega={reto.entrega} />
        <section aria-labelledby="ayuda-titulo" className="rounded-card bg-accent-50 p-5 text-neutral-900">
          <h2 id="ayuda-titulo" className="flex items-center gap-2 text-lg font-bold">
            <Icon as={LifeBuoy} />
            Ayuda
          </h2>
          <p className="mt-2">
            Si algo no sale, abre «Me trabé» en el paso o escríbele a {CONTACTO_GER.nombre}:{" "}
            <a href={`mailto:${CONTACTO_GER.correo}`} className="font-medium underline underline-offset-2">
              {CONTACTO_GER.correo}
            </a>
            .
          </p>
          <p className="mt-2 text-sm text-neutral-700">
            <RichText texto="Si ves un error de [[credencial]], no la cambies: avísale a Ger." />
          </p>
        </section>
      </aside>
    </div>
    </GlosarioProvider>
  );
}
