import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

/** Chip de filtro. Activo: fondo neutral-950 + texto blanco. Siempre con aria-pressed. */
export function Chip({
  activo,
  className,
  children,
  ...props
}: { activo: boolean } & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "aria-pressed">) {
  return (
    <button
      type="button"
      aria-pressed={activo}
      className={cn(
        "inline-flex min-h-10 items-center rounded-pill border px-4 text-sm font-medium transition-colors duration-150 ease-out",
        activo
          ? "border-neutral-950 bg-neutral-950 text-neutral-0"
          : "border-neutral-300 bg-neutral-100 text-neutral-900 hover:bg-neutral-200",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}
