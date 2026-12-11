import { existsSync, statSync } from "node:fs";
import path from "node:path";
import { TriangleAlert, VideoOff } from "lucide-react";
import { MDXRemote } from "next-mdx-remote/rsc";
import type { ComponentProps } from "react";
import { DeberiasVer } from "@/components/ui/callout-deberias-ver";
import { Glosario } from "@/components/ui/glosario";
import { Icon } from "@/components/ui/icon";
import { dirPublic } from "@/lib/content/cargar";
import { remarkRetos } from "@/lib/content/remark-retos";
import type { Idioma, TipoRecurso } from "@/lib/content/taxonomia";
import { RecursoApoyo } from "./recurso-apoyo";

/**
 * Renderiza un trozo de MDX de un reto (el contenido de un <Paso>, <SiAlgoFalla>, etc.).
 * Solo existen los componentes del contrato de docs/retos-contenido.md §3: la validación
 * (lib/content/validar.ts) rechaza cualquier otro antes de llegar aquí.
 */

/** ¿Existe el archivo en public/? Rutas raras (`..`) nunca cuentan. */
function existeMedia(src: string): boolean {
  const base = dirPublic();
  const abs = path.join(/*turbopackIgnore: true*/ base, src.split(/[?#]/)[0]);
  if (!abs.startsWith(base + path.sep)) return false;
  return existsSync(/*turbopackIgnore: true*/ abs) && statSync(/*turbopackIgnore: true*/ abs).isFile();
}

/**
 * Video o imagen de un paso. Si el archivo todavía no existe (los videos se graban después), se
 * muestra la descripción en texto en lugar de un reproductor roto. `content:check` lo reporta como
 * aviso en retos pendientes y como error en retos publicados.
 */
function Media({ src, descripcion }: { src: string; descripcion: string }) {
  const esVideo = /\.(mp4|webm)$/i.test(src);
  if (!existeMedia(src)) {
    return (
      <figure className="flex gap-3 rounded-block border border-dashed border-neutral-300 bg-neutral-50 p-4">
        <Icon as={VideoOff} className="mt-0.5 shrink-0 text-neutral-700" />
        <figcaption className="text-neutral-900">
          <span className="block text-sm font-semibold text-neutral-700">
            {esVideo ? "Video en preparación" : "Imagen en preparación"}
          </span>
          {descripcion}
        </figcaption>
      </figure>
    );
  }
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

/** «Ojo»: aviso corto antes de «Deberías ver», donde la gente suele equivocarse. Fondo accent-50, texto accent-800. */
function Ojo({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex gap-3 rounded-card bg-accent-50 p-4 text-accent-800">
      <Icon as={TriangleAlert} className="mt-0.5 shrink-0" />
      <div>
        <p className="font-semibold">Ojo</p>
        <div>{children}</div>
      </div>
    </div>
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
  Ojo,
  Media,
  Recurso: RecursoMdx,
  Termino: ({ id }: { id: string }) => <Glosario termino={id} />,
  p: (props) => <p className="max-w-[70ch] text-neutral-700" {...props} />,
  ul: (props) => <ul className="space-y-3 text-neutral-700" {...props} />,
  ol: (props) => <ol className="list-decimal space-y-1 pl-5 text-neutral-700" {...props} />,
  strong: (props) => <strong className="font-semibold text-neutral-900" {...props} />,
  // Prompts y scripts para copiar: las líneas se parten al ancho de la caja (sin scroll lateral a 375 px).
  // Copiar sigue dando el texto original: el corte es solo visual.
  pre: (props) => (
    <pre
      className="max-w-full rounded-card bg-neutral-100 p-4 font-mono text-sm leading-relaxed whitespace-pre-wrap text-neutral-900 [overflow-wrap:anywhere]"
      {...props}
    />
  ),
  code: (props) => <code className="font-mono text-[0.9em] [overflow-wrap:anywhere]" {...props} />,
  a: ({ href = "", ...props }) => (
    <a
      href={href}
      className="font-medium text-neutral-900 underline underline-offset-2 [overflow-wrap:anywhere]"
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
