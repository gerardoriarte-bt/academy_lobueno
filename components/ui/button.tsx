import { cva, type VariantProps } from "class-variance-authority";
import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

/** Alto mínimo 44 px (min-h-11). Primario: accent-500 + texto neutral-950. */
export const buttonVariants = cva(
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-input px-5 text-base font-semibold transition-colors duration-150 ease-out disabled:cursor-not-allowed disabled:bg-neutral-100 disabled:text-neutral-600 disabled:border-neutral-200",
  {
    variants: {
      variant: {
        primary: "bg-accent-500 text-neutral-950 hover:bg-accent-600",
        secondary:
          "border border-neutral-300 bg-neutral-0 text-neutral-900 hover:bg-neutral-100",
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
