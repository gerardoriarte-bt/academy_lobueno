import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { PantallaSimple } from "@/components/shell/pantalla-simple";
import { Button } from "@/components/ui/button";
import { BotonGoogle } from "@/components/acceso/boton-google";
import { proveedorDePruebaActivo } from "@/lib/auth/entorno";

export const metadata: Metadata = { title: "Ingresar" };

export default function IngresarPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  return (
    <PantallaSimple
      titulo="Ingresa a Academy LoBueno"
      descripcion="Usa la cuenta de Google de tu trabajo. Si es tu primera vez, Ger tiene que haberte invitado antes."
    >
      <Suspense fallback={null}>
        <AvisoDeError searchParams={searchParams} />
      </Suspense>
      <BotonGoogle />
      <Suspense fallback={null}>
        <FormularioDePrueba />
      </Suspense>
    </PantallaSimple>
  );
}

async function AvisoDeError({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  if (!error) return null;
  if (error === "SesionAbierta") {
    return (
      <p role="alert" className="rounded-card border border-error bg-neutral-0 p-4 text-neutral-900">
        <span className="font-semibold text-error">Ya hay otra sesión abierta en este navegador.</span> Cierra
        esa sesión con «Salir» y vuelve a ingresar con tu cuenta.
      </p>
    );
  }
  if (error === "OAuthAccountNotLinked") {
    return (
      <p role="alert" className="rounded-card border border-error bg-neutral-0 p-4 text-neutral-900">
        <span className="font-semibold text-error">Esa cuenta de Google no se puede usar aquí.</span> Entra con
        la misma cuenta de Google con la que ingresaste antes. Si necesitas cambiarla, escríbele a Ger.
      </p>
    );
  }
  if (error === "Callback") {
    // next-auth envuelve cualquier error del adapter (p. ej. `linkAccount` rechazado por I24) en `Callback`.
    return (
      <p role="alert" className="rounded-card border border-error bg-neutral-0 p-4 text-neutral-900">
        <span className="font-semibold text-error">No pudimos ingresar con esa cuenta de Google.</span> Usa la
        misma cuenta de Google con la que entraste antes. Si necesitas cambiarla, escríbele a Ger.
      </p>
    );
  }
  return (
    <p role="alert" className="rounded-card border border-error bg-neutral-0 p-4 text-neutral-900">
      <span className="font-semibold text-error">No pudimos iniciar tu sesión.</span> Inténtalo de nuevo. Si
      sigue igual, escríbele a Ger.
    </p>
  );
}

async function FormularioDePrueba() {
  await connection();
  if (!proveedorDePruebaActivo()) return null;
  return (
    <form
      method="post"
      action="/api/test-login"
      className="space-y-3 rounded-card border border-dashed border-neutral-300 bg-neutral-0 p-4"
    >
      <h2 className="text-lg font-bold">Ingreso de prueba (solo desarrollo)</h2>
      <div>
        <label htmlFor="email-prueba" className="block font-semibold text-neutral-900">
          Email de prueba
        </label>
        <input
          id="email-prueba"
          name="email"
          type="email"
          required
          autoComplete="off"
          className="mt-1 min-h-11 w-full rounded-input border border-neutral-300 bg-neutral-0 px-3 text-neutral-900"
        />
      </div>
      <Button type="submit" variant="secondary">
        Ingresar como prueba
      </Button>
    </form>
  );
}
