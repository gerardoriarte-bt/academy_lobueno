import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import Link from "next/link";
import { PantallaSimple } from "@/components/shell/pantalla-simple";
import { buttonVariants } from "@/components/ui/button";
import { ErrorMessage } from "@/components/ui/error-message";

export const metadata: Metadata = { title: "Pide acceso a Ger" };

export default function PideAccesoPage() {
  return (
    <PantallaSimple titulo="Pide acceso a Ger">
      <ErrorMessage
        titulo="Todavía no puedes entrar"
        quePaso="Tu correo no está en la lista de personas con acceso a Academy LoBueno, o tu acceso está desactivado."
        queHacer="Escríbele a Ger y pídele que agregue tu correo. Cuando te avise, vuelve a ingresar."
        aQuien={
          <Suspense fallback="Ger">
            <ContactoGer />
          </Suspense>
        }
        accion={
          <Link href="/ingresar" className={buttonVariants({ variant: "secondary" })}>
            Volver a ingresar
          </Link>
        }
      />
    </PantallaSimple>
  );
}

async function ContactoGer() {
  await connection();
  const correo = process.env.CONTACTO_ACCESO_EMAIL?.trim();
  if (!correo) return <>Ger</>;
  return (
    <a href={`mailto:${correo}`} className="underline underline-offset-2">
      Ger ({correo})
    </a>
  );
}
