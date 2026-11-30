import type { Metadata } from "next";
import Link from "next/link";
import { PantallaSimple } from "@/components/shell/pantalla-simple";
import { buttonVariants } from "@/components/ui/button";
import { ErrorMessage } from "@/components/ui/error-message";

export const metadata: Metadata = { title: "Sin permiso" };

export default function SinPermisoPage() {
  return (
    <PantallaSimple titulo="Esta sección es solo para Ger">
      <ErrorMessage
        titulo="No tienes permiso para entrar aquí"
        quePaso="Esta pantalla es del panel de administración y tu cuenta es de participante."
        queHacer="Vuelve a la academia y sigue con tus retos."
        aQuien="Ger, si crees que deberías tener este acceso."
        accion={
          <Link href="/" className={buttonVariants({ variant: "primary" })}>
            Ir a mis retos
          </Link>
        }
      />
    </PantallaSimple>
  );
}
