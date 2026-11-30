"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export type NavItem = { href: string; etiqueta: string };

export function NavLinks({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  return (
    <ul className="flex flex-wrap items-center gap-1">
      {items.map((item) => {
        const activo =
          item.href === "/" ? pathname === "/" : pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={activo ? "page" : undefined}
              className={cn(
                "inline-flex min-h-11 items-center rounded-input px-3 text-sm font-medium transition-colors duration-150 ease-out",
                activo
                  ? "bg-neutral-900 text-neutral-0"
                  : "text-neutral-300 hover:bg-neutral-900 hover:text-neutral-0",
              )}
            >
              {item.etiqueta}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
