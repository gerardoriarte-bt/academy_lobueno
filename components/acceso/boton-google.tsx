"use client";

import { signIn } from "next-auth/react";
import { Button } from "@/components/ui/button";

/** Botón real (Tab + Enter). `signIn` pide el token CSRF y hace POST a /api/auth/signin/google. */
export function BotonGoogle() {
  return (
    <Button type="button" variant="primary" className="w-full sm:w-auto" onClick={() => signIn("google", { callbackUrl: "/" })}>
      Ingresar con Google
    </Button>
  );
}
