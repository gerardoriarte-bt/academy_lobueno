import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RetoDetalle } from "@/components/retos/reto-detalle";
import { buttonVariants } from "@/components/ui/button";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { ErrorMessage } from "@/components/ui/error-message";
import {
  CONTACTO_GER,
  PARTICIPANTE_EJEMPLO,
  estadoDeReto,
  retoQueFalta,
} from "@/lib/fixtures/participante";
import { RETOS, getReto } from "@/lib/fixtures/retos";
import { cn } from "@/lib/utils";

export function generateStaticParams() {
  return RETOS.map((r) => ({ slug: r.slug }));
}

export async function generateMetadata({ params }: PageProps<"/reto/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  return { title: getReto(slug)?.titulo ?? "Reto" };
}

export default async function RetoPage({ params }: PageProps<"/reto/[slug]">) {
  const { slug } = await params;
  const reto = getReto(slug);
  if (!reto) notFound();

  const migas = [
    { etiqueta: "Inicio", href: "/" },
    { etiqueta: "Catálogo", href: "/catalogo" },
    { etiqueta: reto.titulo },
  ];

  // TODO(S3): gate server-side (I4). Hoy el estado sale de datos de ejemplo y solo
  // refleja el bloqueo; el servidor tiene que negar el acceso, no la interfaz.
  if (estadoDeReto(reto) === "bloqueado") {
    const previo = retoQueFalta(reto);
    return (
      <div>
        <Breadcrumbs migas={migas} />
        <h1 className="mb-6 text-3xl font-bold sm:text-4xl">{reto.titulo}</h1>
        <ErrorMessage
          titulo="Este reto todavía está bloqueado"
          quePaso="Los retos se abren de a uno, en orden."
          queHacer={`Termina el reto ${previo?.orden ?? reto.orden - 1} para abrirlo.`}
          aQuien={
            <>
              Si crees que es un error, escríbele a {CONTACTO_GER.nombre}:{" "}
              <a href={`mailto:${CONTACTO_GER.correo}`} className="font-medium underline underline-offset-2">
                {CONTACTO_GER.correo}
              </a>
              .
            </>
          }
          accion={
            previo && (
              <Link href={`/reto/${previo.slug}`} className={cn(buttonVariants({ variant: "primary" }))}>
                Ir al reto {previo.orden}
              </Link>
            )
          }
        />
      </div>
    );
  }

  return (
    <div>
      <Breadcrumbs migas={migas} />
      <RetoDetalle
        reto={reto}
        pasosHechosIniciales={PARTICIPANTE_EJEMPLO.pasosHechos[reto.id] ?? []}
      />
    </div>
  );
}
