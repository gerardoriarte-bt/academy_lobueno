import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Icon } from "./icon";

export type Miga = { etiqueta: string; href?: string };

export function Breadcrumbs({ migas }: { migas: Miga[] }) {
  return (
    <nav aria-label="Migas de pan" className="mb-4">
      <ol className="flex flex-wrap items-center gap-1 text-sm text-neutral-700">
        {migas.map((m, i) => {
          const ultima = i === migas.length - 1;
          return (
            <li key={m.etiqueta} className="flex items-center gap-1">
              {m.href && !ultima ? (
                <Link
                  href={m.href}
                  className="inline-flex min-h-6 items-center text-neutral-900 underline underline-offset-2 hover:text-accent-800"
                >
                  {m.etiqueta}
                </Link>
              ) : (
                <span aria-current={ultima ? "page" : undefined} className="font-medium text-neutral-900">
                  {m.etiqueta}
                </span>
              )}
              {!ultima && <Icon as={ChevronRight} size={16} className="text-neutral-400" />}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
