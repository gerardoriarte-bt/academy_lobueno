import { MDXRemote } from "next-mdx-remote/rsc";
import type { ComponentProps } from "react";
import { DeberiasVer } from "@/components/ui/callout-deberias-ver";
import { Glosario } from "@/components/ui/glosario";
import { remarkRetos } from "@/lib/content/remark-retos";
import type { Idioma, TipoRecurso } from "@/lib/content/taxonomia";
import { RecursoApoyo } from "./recurso-apoyo";

/**
 * Renderiza un trozo de MDX de un reto (el contenido de un <Paso>, <SiAlgoFalla>, etc.).
 * Solo existen los componentes del contrato de docs/retos-contenido.md §3: la validación
 * (lib/content/validar.ts) rechaza cualquier otro antes de llegar aquí.
 */

function Media({ src, descripcion }: { src: string; descripcion: string }) {
  const esVideo = /\.(mp4|webm)$/i.test(src);
  return (
    <figure className="overflow-hidden rounded-block border border-neutral-200">
      {esVideo ? (
        // Sin audio, en bucle; con controles para poder pausarlo (WCAG 2.2.2).
        <video src={src} autoPlay loop muted playsInline controls aria-label={descripcion} className="w-full" />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={descripcion} className="w-full" />
      )}
      <figcaption className="bg-neutral-0 px-4 py-3 text-sm text-neutral-700">
        {esVideo ? "Video sin audio: " : ""}
        {descripcion}
      </figcaption>
    </figure>
  );
}

function RecursoMdx(p: {
  titulo: string;
  tipo: TipoRecurso;
  url: string;
  idioma?: Idioma;
  duracion_min?: string;
}) {
  return (
    <div>
      <RecursoApoyo
        recurso={{
          titulo: p.titulo,
          tipo: p.tipo,
          url: p.url,
          idioma: p.idioma,
          duracionMin: p.duracion_min ? Number(p.duracion_min) : undefined,
        }}
      />
    </div>
  );
}

const componentes: ComponentProps<typeof MDXRemote>["components"] = {
  DeberiasVer,
  Media,
  Recurso: RecursoMdx,
  Termino: ({ id }: { id: string }) => <Glosario termino={id} />,
  p: (props) => <p className="max-w-[70ch] text-neutral-700" {...props} />,
  ul: (props) => <ul className="space-y-3 text-neutral-700" {...props} />,
  ol: (props) => <ol className="list-decimal space-y-1 pl-5 text-neutral-700" {...props} />,
  strong: (props) => <strong className="font-semibold text-neutral-900" {...props} />,
  a: ({ href = "", ...props }) => (
    <a
      href={href}
      className="font-medium text-neutral-900 underline underline-offset-2"
      {...(/^https?:/.test(href) ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      {...props}
    />
  ),
};

export function Mdx({ fuente }: { fuente: string }) {
  return (
    <MDXRemote
      source={fuente}
      components={componentes}
      options={{ mdxOptions: { remarkPlugins: [remarkRetos] } }}
    />
  );
}
