import { ExternalLink } from "lucide-react";
import { Icon } from "@/components/ui/icon";
import { linkHttpsValido } from "@/lib/entregas/link";

/**
 * Muestra lo que entregó una persona. Lo usan la persona (en su reto) y Ger (en la cola), así
 * que la regla de I19 vive en un solo lugar:
 * - texto: siempre como texto (React lo escapa; nunca HTML);
 * - link: solo se vuelve enlace si es `https://`, y con `rel="noopener noreferrer"`;
 * - imagen: se pide a `/api/entregas/:id/archivo`, que valida dueño o superadmin y firma la URL.
 */
export function ContenidoEntrega({
  entregaId,
  tipo,
  contenido,
}: {
  entregaId: string;
  tipo: "imagen" | "link" | "texto";
  contenido: string;
}) {
  if (tipo === "imagen") {
    const src = `/api/entregas/${entregaId}/archivo`;
    return (
      <a
        href={src}
        target="_blank"
        rel="noopener noreferrer"
        className="block rounded-input border border-neutral-200 bg-neutral-100 p-2"
      >
        {/* Una URL firmada de 60 s no se puede optimizar ni cachear: <img> a propósito. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt="Captura entregada (se abre en una pestaña nueva)" className="mx-auto max-h-80 w-auto max-w-full" />
      </a>
    );
  }
  if (tipo === "link") {
    const https = linkHttpsValido(contenido);
    if (!https) return <p className="break-words text-neutral-900">{contenido}</p>;
    return (
      <a
        href={https}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 break-all font-medium text-accent-700 underline underline-offset-2 hover:text-accent-800"
      >
        {https}
        <Icon as={ExternalLink} size={16} />
        <span className="sr-only">(se abre en una pestaña nueva)</span>
      </a>
    );
  }
  return <p className="whitespace-pre-wrap break-words text-neutral-900">{contenido}</p>;
}
