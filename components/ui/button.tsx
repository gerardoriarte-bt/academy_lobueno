import { cva, type VariantProps } from "class-variance-authority";
import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

/**
 * Alto mínimo 44 px (min-h-11). Primario: rojo profundo (accent-700) con texto papel, 5.5:1;
 * es el único rojo de la pantalla y siempre dice «lo próximo». Secundario: filete en tinta.
 */
export const buttonVariants = cva(
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-input px-5 text-base font-semibold transition-colors duration-150 ease-out disabled:cursor-not-allowed disabled:bg-neutral-100 disabled:text-neutral-600 disabled:border-neutral-200",
  {
    variants: {
      variant: {
        primary: "bg-accent-700 text-neutral-0 hover:bg-accent-800",
        secondary:
          "border border-neutral-900 bg-transparent text-neutral-900 hover:bg-neutral-900 hover:text-neutral-0",
        ghost: "text-neutral-900 hover:bg-neutral-100",
      },
    },
    defaultVariants: { variant: "secondary" },
  },
);

export type ButtonVariants = VariantProps<typeof buttonVariants>;

export function Button({
  className,
  variant,
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & ButtonVariants) {
  return (
    <button type={type} className={cn(buttonVariants({ variant }), className)} {...props} />
  );
}
