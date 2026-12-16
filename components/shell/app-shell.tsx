import Link from "next/link";
import { MessageSquare } from "lucide-react";
import type { ReactNode } from "react";
import { NavLinks, type NavItem } from "@/components/ui/app-nav";
import { Icon } from "@/components/ui/icon";
import { Marca } from "@/components/shell/marca";
import { NOMBRE_PLATAFORMA } from "@/lib/marca";
import { NOMBRE_CONTACTO, contactosSoporte } from "@/lib/contacto";

/** Barra en neutral-950 + contenido + pie con "Comentario". */
export function AppShell({
  items,
  etiqueta,
  acciones,
  children,
}: {
  items: NavItem[];
  /** Texto pequeño junto a la marca (p. ej. "Admin"). */
  etiqueta?: string;
  /** Acciones al final de la barra (p. ej. "Salir"). */
  acciones?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#contenido"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-input focus:bg-neutral-0 focus:px-4 focus:py-3 focus:text-neutral-900"
      >
        Saltar al contenido
      </a>
      <header className="bg-neutral-950">
        <nav
          aria-label="Principal"
          className="mx-auto flex w-full max-w-page flex-wrap items-center justify-between gap-x-6 gap-y-1 px-4 py-2 sm:px-6 lg:px-10"
        >
          <Link
            href="/"
            aria-label={etiqueta ? `${NOMBRE_PLATAFORMA} · ${etiqueta}` : NOMBRE_PLATAFORMA}
            className="inline-flex min-h-11 items-center"
          >
            <Marca sobreOscuro />
            {etiqueta && <span className="ml-3 text-sm font-medium text-neutral-300">{etiqueta}</span>}
          </Link>
          <div className="flex flex-wrap items-center gap-1">
            <NavLinks items={items} />
            {acciones}
          </div>
        </nav>
      </header>
      <main id="contenido" className="mx-auto w-full max-w-page flex-1 px-4 py-8 sm:px-6 lg:px-10 sm:py-10">
        {children}
      </main>
      <footer className="border-t border-neutral-200 bg-neutral-0">
        <div className="mx-auto flex w-full max-w-page flex-wrap items-center justify-between gap-3 px-4 py-4 text-sm text-neutral-700 sm:px-6 lg:px-10">
          <p>{NOMBRE_PLATAFORMA}</p>
          <EnlaceComentario />
        </div>
      </footer>
    </div>
  );
}

/**
 * «Comentario» abre un correo a soporte (Gerardo y Mauricio). El formulario propio con bandeja en Admin
 * sigue pendiente para S7. Los correos salen de `CONTACTOS_SOPORTE` en el servidor (nunca en el código);
 * sin la variable se muestran solo los nombres.
 */
function EnlaceComentario() {
  const correos = contactosSoporte()
    .map((c) => c.correo)
    .filter((c): c is string => c !== null);
  if (correos.length === 0) {
    return <p>¿Un comentario? Escríbele a {NOMBRE_CONTACTO}.</p>;
  }
  const asunto = encodeURIComponent(`Comentario sobre ${NOMBRE_PLATAFORMA}`);
  return (
    <a
      href={`mailto:${correos.join(",")}?subject=${asunto}`}
      className="inline-flex min-h-11 items-center gap-2 text-neutral-900 underline underline-offset-2 hover:text-accent-800"
    >
      <Icon as={MessageSquare} size={16} />
      Comentario
      <span className="sr-only"> (abre tu correo para escribirle a soporte)</span>
    </a>
  );
}
