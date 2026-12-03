import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import Link from "next/link";
import { PantallaSimple } from "@/components/shell/pantalla-simple";
import { buttonVariants } from "@/components/ui/button";
import { ContactosSoporte } from "@/components/ui/contactos-soporte";
import { ErrorMessage } from "@/components/ui/error-message";
import { NOMBRE_CONTACTO, contactosSoporte } from "@/lib/contacto";

export const metadata: Metadata = { title: "Pide acceso" };

export default function PideAccesoPage() {
  return (
    <PantallaSimple titulo="Pide acceso">
      <ErrorMessage
        titulo="Todavía no puedes entrar"
        quePaso="Tu correo no está en la lista de personas con acceso a Academy LoBueno, o tu acceso está desactivado."
        queHacer="Escríbele a soporte y pide que agreguen tu correo. Cuando te avisen, vuelve a ingresar."
        aQuien={
          <Suspense fallback={NOMBRE_CONTACTO}>
            <Contactos />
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

async function Contactos() {
  await connection();
  return <ContactosSoporte contactos={contactosSoporte()} />;
}
