import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Mdx } from "@/components/retos/mdx";
import { RetoDetalle } from "@/components/retos/reto-detalle";
import { buttonVariants } from "@/components/ui/button";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { ErrorMessage } from "@/components/ui/error-message";
import { getGlosario, getReto, getRetos } from "@/lib/content/retos";
import { aMeta } from "@/lib/content/tipos";
import { requireNivelado } from "@/lib/auth/dal";
import { areaDe } from "@/lib/nivelacion/toma";
import { NOMBRE_CONTACTO, correoContacto } from "@/lib/contacto";
import { entregaVigente } from "@/lib/entregas";
import { pasosHechos } from "@/lib/progress";
import { caminoElegido } from "@/lib/progress/caminos";
import { ordenarAplicaciones } from "@/lib/content/rutas";
import { puedeAbrirPara, siguienteDe, textoQueFalta } from "@/lib/unlock";
import { cn } from "@/lib/utils";

export function generateStaticParams() {
  return getRetos().map((r) => ({ slug: r.slug }));
}

export async function generateMetadata({ params }: PageProps<"/reto/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  return { title: getReto(slug)?.titulo ?? "Reto" };
}

export default async function RetoPage({ params }: PageProps<"/reto/[slug]">) {
  const { slug } = await params;
  const completo = getReto(slug);
  if (!completo) notFound();

  // I18: sin la toma 1 de la nivelación no se ve ningún reto (servidor + base).
  const usuario = await requireNivelado();
  const correo = correoContacto();
  // D12: el área recomienda, no limita: todos ven todos los retos.
  const retos = getRetos().map(aMeta);
  const reto = aMeta(completo);
  // I4: el gate se decide AQUÍ, en el servidor, con la base. El candado del catálogo solo lo refleja.
  const acceso = await puedeAbrirPara(usuario, slug, retos);

  const migas = [
    { etiqueta: "Inicio", href: "/" },
    { etiqueta: "Catálogo", href: "/catalogo" },
    { etiqueta: reto.titulo },
  ];

  if (!acceso.ok && acceso.motivo === "proximamente") {
    return (
      <div>
        <Breadcrumbs migas={migas} />
        <h1 className="mb-6 text-3xl font-bold sm:text-4xl">{reto.titulo}</h1>
        <ErrorMessage
          titulo="Este reto todavía no está listo"
          quePaso="Lo estamos preparando y todavía no se puede hacer."
          queHacer="Sigue con el reto que tienes en curso. Cuando este se abra, lo verás en el catálogo."
          aQuien={
            <>
              Si tienes dudas, avísale a {NOMBRE_CONTACTO}
              {correo && (
                <>
                  :{" "}
                  <a href={`mailto:${correo}`} className="font-medium underline underline-offset-2">
                    {correo}
                  </a>
                </>
              )}
              .
            </>
          }
          accion={
            <Link href="/catalogo" className={cn(buttonVariants({ variant: "primary" }))}>
              Volver al catálogo
            </Link>
          }
        />
      </div>
    );
  }

  if (!acceso.ok) {
    const previo = acceso.motivo === "bloqueado" ? acceso.previo : undefined;
    return (
      <div>
        <Breadcrumbs migas={migas} />
        <h1 className="mb-6 text-3xl font-bold sm:text-4xl">{reto.titulo}</h1>
        <ErrorMessage
          titulo="Este reto todavía está bloqueado"
          quePaso="Los retos se abren de a uno, en orden."
          queHacer={textoQueFalta(reto, previo)}
          aQuien={
            <>
              Si crees que es un error, avísale a {NOMBRE_CONTACTO}
              {correo && (
                <>
                  :{" "}
                  <a href={`mailto:${correo}`} className="font-medium underline underline-offset-2">
                    {correo}
                  </a>
                </>
              )}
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

  const [hechos, vigente, camino, area] = await Promise.all([
    pasosHechos(usuario.id, reto),
    entregaVigente(usuario.id, reto.slug),
    caminoElegido(usuario.id, reto.slug),
    areaDe(usuario.id),
  ]);
  const siguiente = siguienteDe(retos, reto);

  return (
    <div>
      <Breadcrumbs migas={migas} />
      <RetoDetalle
        reto={reto}
        areaPersona={area}
        aplicaciones={ordenarAplicaciones(reto.aplicaciones, area)}
        caminoInicial={camino}
        pasos={completo.pasos.map((p) => ({
          id: p.id,
          titulo: p.titulo,
          camino: p.camino,
          contenido: <Mdx fuente={p.fuente} />,
        }))}
        siAlgoFalla={completo.siAlgoFallaFuente && <Mdx fuente={completo.siAlgoFallaFuente} />}
        paraIrMasAlla={completo.paraIrMasAllaFuente && <Mdx fuente={completo.paraIrMasAllaFuente} />}
        glosario={getGlosario()}
        correoContacto={correo}
        pasosHechosIniciales={hechos}
        entrega={
          vigente && {
            id: vigente.id,
            tipo: vigente.tipo,
            estado: vigente.estado,
            contenido: vigente.contenido,
            comentario: vigente.comentario,
          }
        }
        siguiente={siguiente ? { slug: siguiente.slug, orden: siguiente.orden, titulo: siguiente.titulo } : null}
      />
    </div>
  );
}
