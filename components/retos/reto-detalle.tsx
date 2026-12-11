"use client";

import { Clock, Gauge, LifeBuoy, Lightbulb, Tag } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { ProgressBar } from "@/components/ui/progress-bar";
import { GlosarioProvider } from "@/components/ui/glosario";
import { RichText } from "@/components/ui/rich-text";
import { AREA_LABEL, CATEGORIA_LABEL, NIVEL_LABEL, type Area } from "@/lib/content/taxonomia";
import type { Glosario, RetoMeta } from "@/lib/content/tipos";
import { NOMBRE_CONTACTO, type ContactoSoporte } from "@/lib/contacto";
import { ContactosSoporte } from "@/components/ui/contactos-soporte";
import { avanceDelReto, pasosEfectivos } from "@/lib/progress/avance";
import { AvisoContext, enviarJson, type Aviso } from "./contexto-reto";
import { EntregaPanel, type EntregaDelReto } from "./entrega-panel";
import { EtiquetasReto } from "./etiquetas-reto";
import { PasoDesplegable } from "./paso-desplegable";
import { RecursoApoyo } from "./recurso-apoyo";
import { SelectorCamino } from "./selector-camino";
import { SiAlgoFalla } from "./si-algo-falla";

/**
 * Contenido del reto. El avance se guarda en el servidor (S3): cada «Marcar como hecho» es una
 * petición con su propio intento (I5, I17); la barra refleja lo que el servidor confirma.
 */
export function RetoDetalle({
  reto,
  pasos,
  siAlgoFalla,
  paraIrMasAlla,
  glosario,
  pasosHechosIniciales,
  entrega,
  siguiente,
  contactos,
  caminoInicial,
  areaPersona,
  aplicaciones,
}: {
  /** Camino que la persona ya eligió (D13), o null. */
  caminoInicial: string | null;
  /** Su área según la nivelación: sus ejemplos van primero (D12). */
  areaPersona: Area | null;
  /** Ejemplos de «Cómo lo aplicas», con los del área de la persona primero. */
  aplicaciones: RetoMeta["aplicaciones"];
  /** Soporte con sus correos (los lee el servidor de CONTACTOS_SOPORTE; sin la variable, solo nombres). */
  contactos: ContactoSoporte[];
  reto: RetoMeta;
  /** Su entrega más reciente de este reto (estado y comentario de Ger), o null. */
  entrega: EntregaDelReto | null;
  /** Reto que se abre al entregar (N+1 publicado del mismo recorrido). */
  siguiente: { slug: string; orden: number; titulo: string } | null;
  /** Contenido MDX de cada paso, renderizado en el servidor (mismo orden que `reto.pasos`). */
  pasos: { id: string; titulo: string; camino?: string; contenido: React.ReactNode }[];
  siAlgoFalla?: React.ReactNode;
  paraIrMasAlla?: React.ReactNode;
  glosario: Glosario;
  pasosHechosIniciales: string[];
}) {
  const [hechos, setHechos] = useState<string[]>(pasosHechosIniciales);
  const [camino, setCamino] = useState<string | null>(caminoInicial);
  const [cambiandoCamino, setCambiandoCamino] = useState(false);
  const [errorCamino, setErrorCamino] = useState<string | null>(null);
  // Solo cuentan los pasos comunes y los del camino elegido (D13, I26).
  const visibles = pasosEfectivos(pasos, camino);
  const [abierto, setAbierto] = useState<string | null>(
    visibles.find((p) => !pasosHechosIniciales.includes(p.id))?.id ?? null,
  );
  const [revisados, setRevisados] = useState<string[]>([]);
  const [pendiente, setPendiente] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const avance = avanceDelReto(reto, camino, hechos);
  const total = avance.total;
  const terminado = avance.completo;
  const faltaElegirCamino = reto.caminos.length > 0 && camino === null;

  const avisar = useCallback<Aviso>(
    (tipo, extra) => {
      // Fire-and-forget: medir nunca debe estorbar a la persona (el servidor pone la hora, I13).
      void enviarJson(`/api/retos/${reto.slug}/eventos`, "POST", { tipo, intento: crypto.randomUUID(), ...extra });
    },
    [reto.slug],
  );

  // «Primera vista del reto por sesión»: una vez por pestaña.
  useEffect(() => {
    try {
      const clave = `reto-abierto:${reto.slug}`;
      if (window.sessionStorage.getItem(clave)) return;
      window.sessionStorage.setItem(clave, "1");
    } catch {
      /* sin sessionStorage: se avisa igual, el servidor deduplica por intento */
    }
    avisar("reto_abierto");
  }, [avisar, reto.slug]);

  async function cambiarPaso(id: string, hecho: boolean) {
    if (pendiente) return;
    setPendiente(id);
    setError(null);
    const r = await enviarJson<{ hechos: string[] }>(`/api/retos/${reto.slug}/pasos/${id}`, "PUT", {
      hecho,
      intento: crypto.randomUUID(),
    });
    setPendiente(null);
    if (!r.ok) {
      setError(r.mensaje);
      return;
    }
    setHechos(r.datos.hechos);
    if (!hecho) return;
    const i = visibles.findIndex((p) => p.id === id);
    const proximo = visibles[i + 1];
    setAbierto(proximo ? proximo.id : null);
    if (proximo) document.getElementById(`paso-btn-${proximo.id}`)?.focus();
  }

  async function elegirCamino(id: string) {
    if (cambiandoCamino || id === camino) return;
    setCambiandoCamino(true);
    setErrorCamino(null);
    const r = await enviarJson(`/api/retos/${reto.slug}/camino`, "PUT", { camino: id, intento: crypto.randomUUID() });
    setCambiandoCamino(false);
    if (!r.ok) {
      setErrorCamino(r.mensaje);
      return;
    }
    setCamino(id);
    // Primer paso pendiente del camino nuevo; lo ya hecho (comunes y del camino) se conserva.
    setAbierto(pasosEfectivos(pasos, id).find((p) => !hechos.includes(p.id))?.id ?? null);
  }

  function alternar(id: string) {
    if (abierto !== id) avisar("paso_abierto", { pasoId: id });
    setAbierto((a) => (a === id ? null : id));
  }

  return (
    <AvisoContext.Provider value={avisar}>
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
              {reto.categorias.map((c) => CATEGORIA_LABEL[c]).join(" · ")}
            </li>
          </ul>
          <div className="mt-3">
            <EtiquetasReto reto={reto} />
          </div>
        </header>

        {reto.ideaClave && (
          <section aria-labelledby="idea-titulo" className="rounded-card bg-neutral-100 p-4 text-neutral-900 sm:p-5">
            <h2 id="idea-titulo" className="font-semibold">
              La idea detrás
            </h2>
            <p className="mt-1 max-w-[70ch]">{reto.ideaClave}</p>
          </section>
        )}

        {aplicaciones.length > 0 && <Aplicaciones aplicaciones={aplicaciones} areaPersona={areaPersona} />}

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

        {reto.materiales.length > 0 && (
          <section aria-labelledby="materiales-titulo">
            <h2 id="materiales-titulo" className="text-xl font-bold">
              Materiales
            </h2>
            <p className="mt-1 text-neutral-700">Lo que vas a usar en este reto y para qué.</p>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {reto.materiales.map((r) => (
                <li key={r.titulo}>
                  <RecursoApoyo recurso={r} />
                </li>
              ))}
            </ul>
          </section>
        )}

        {reto.caminos.length > 0 && (
          <SelectorCamino
            caminos={reto.caminos}
            elegido={camino}
            pendiente={cambiandoCamino}
            error={errorCamino}
            onElegir={(id) => void elegirCamino(id)}
          />
        )}

        <section aria-labelledby="pasos-titulo">
          <h2 id="pasos-titulo" className="text-xl font-bold">
            Pasos
          </h2>
          {faltaElegirCamino && (
            <p role="status" className="mt-3 rounded-card bg-neutral-100 p-4 text-neutral-900">
              Elige tu camino arriba para ver también los pasos de tu herramienta. Mientras tanto, puedes hacer los
              pasos comunes.
            </p>
          )}
          <ol className="mt-3 space-y-3">
            {visibles.map((paso, i) => (
              <PasoDesplegable
                key={paso.id}
                retoSlug={reto.slug}
                contactos={contactos}
                paso={paso}
                numero={i + 1}
                total={total}
                abierto={abierto === paso.id}
                hecho={hechos.includes(paso.id)}
                pendiente={pendiente !== null}
                onToggle={() => alternar(paso.id)}
                onMarcarHecho={() => void cambiarPaso(paso.id, true)}
                onDesmarcar={() => void cambiarPaso(paso.id, false)}
              />
            ))}
          </ol>
          {error && (
            <p role="alert" className="mt-4 rounded-card border border-neutral-300 bg-neutral-0 p-4 font-medium text-error">
              {error}
            </p>
          )}
          {terminado && (
            <p role="status" className="mt-4 rounded-card bg-neutral-100 p-4 text-neutral-900">
              Listo. Hiciste todos los pasos; ya puedes enviar tu entrega.
            </p>
          )}
        </section>

        {siAlgoFalla && <SiAlgoFalla>{siAlgoFalla}</SiAlgoFalla>}

        {reto.paraAprenderMas.length > 0 && (
          <section aria-labelledby="aprender-titulo">
            <h2 id="aprender-titulo" className="text-xl font-bold">
              Para aprender más
            </h2>
            <p className="mt-1 text-neutral-700">Lecturas opcionales para después.</p>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {reto.paraAprenderMas.map((r) => (
                <li key={r.titulo}>
                  <RecursoApoyo recurso={r} />
                </li>
              ))}
            </ul>
          </section>
        )}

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
            valor={avance.hechos}
            maximo={total}
            etiqueta={`${avance.hechos} de ${total} pasos`}
            nombre={`Avance de «${reto.titulo}»`}
          />
        </section>
        <EntregaPanel retoSlug={reto.slug} entrega={reto.entrega} vigente={entrega} siguiente={siguiente} />
        <section aria-labelledby="ayuda-titulo" className="rounded-card border-t-[3px] border-neutral-900 bg-neutral-100 p-5 text-neutral-900">
          <h2 id="ayuda-titulo" className="flex items-center gap-2 text-lg font-bold">
            <Icon as={LifeBuoy} />
            Ayuda
          </h2>
          <p className="mt-2">
            Si algo no sale, abre «Me trabé» en el paso o escríbele a <ContactosSoporte contactos={contactos} />.
          </p>
          <p className="mt-2 text-sm text-neutral-700">
            <RichText texto={`Si ves un error de [[credencial]], no la cambies: avísale a ${NOMBRE_CONTACTO}.`} />
          </p>
        </section>
      </aside>
    </div>
    </GlosarioProvider>
    </AvisoContext.Provider>
  );
}

/** «Cómo lo aplicas»: ejemplos por área; los de la persona primero y destacados, el resto plegado. */
function Aplicaciones({
  aplicaciones,
  areaPersona,
}: {
  aplicaciones: RetoMeta["aplicaciones"];
  areaPersona: Area | null;
}) {
  const suyos = areaPersona ? aplicaciones.filter((a) => a.area === areaPersona) : [];
  const otros = areaPersona ? aplicaciones.filter((a) => a.area !== areaPersona) : aplicaciones;
  return (
    <section aria-labelledby="aplica-titulo" className="rounded-card border border-neutral-200 bg-neutral-0 p-5 sm:p-6">
      <h2 id="aplica-titulo" className="flex items-center gap-2 text-xl font-bold">
        <Icon as={Lightbulb} />
        Cómo lo aplicas
      </h2>
      {suyos.length > 0 && (
        <ul className="mt-3 space-y-2">
          {suyos.map((a) => (
            <li key={a.ejemplo} className="rounded-input bg-neutral-100 p-3 text-neutral-900">
              <span className="block text-sm font-semibold">En tu área · {AREA_LABEL[a.area]}</span>
              {a.ejemplo}
            </li>
          ))}
        </ul>
      )}
      {otros.length > 0 &&
        (suyos.length > 0 ? (
          <details className="mt-3">
            <summary className="inline-flex min-h-11 cursor-pointer items-center font-medium text-neutral-900 underline underline-offset-2">
              Ver otras áreas
            </summary>
            <ListaOtras aplicaciones={otros} />
          </details>
        ) : (
          <ListaOtras aplicaciones={otros} />
        ))}
    </section>
  );
}

function ListaOtras({ aplicaciones }: { aplicaciones: RetoMeta["aplicaciones"] }) {
  return (
    <ul className="mt-3 space-y-2">
      {aplicaciones.map((a) => (
        <li key={`${a.area}-${a.ejemplo}`} className="text-neutral-900">
          <span className="font-semibold">{AREA_LABEL[a.area]}:</span> {a.ejemplo}
        </li>
      ))}
    </ul>
  );
}
