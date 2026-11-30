import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** Íconos de Lucide con trazo 1.75 y 20 px (docs/ux-ui.md §6). Siempre decorativos. */
export function Icon({
  as: Component,
  className,
  size = 20,
}: {
  as: LucideIcon;
  className?: string;
  size?: number;
}) {
  return (
    <Component
      aria-hidden="true"
      focusable="false"
      size={size}
      strokeWidth={1.75}
      className={cn("shrink-0", className)}
    />
  );
}
