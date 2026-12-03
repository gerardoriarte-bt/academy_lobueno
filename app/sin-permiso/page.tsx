import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import Link from "next/link";
import { PantallaSimple } from "@/components/shell/pantalla-simple";
import { buttonVariants } from "@/components/ui/button";
import { ContactosSoporte } from "@/components/ui/contactos-soporte";
import { ErrorMessage } from "@/components/ui/error-message";
import { NOMBRE_CONTACTO, contactosSoporte } from "@/lib/contacto";

export const metadata: Metadata = { title: "Sin permiso" };

export default function SinPermisoPage() {
  return (
    <PantallaSimple titulo="Esta sección es solo para administración">
      <ErrorMessage
        titulo="No tienes permiso para entrar aquí"
        quePaso="Esta pantalla es del panel de administración y tu cuenta es de participante."
        queHacer="Vuelve a la academia y sigue con tus retos."
        aQuien={
          <>
            <Suspense fallback={NOMBRE_CONTACTO}>
              <Contactos />
            </Suspense>
            , si crees que deberías tener este acceso.
          </>
        }
        accion={
          <Link href="/" className={buttonVariants({ variant: "primary" })}>
            Ir a mis retos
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
