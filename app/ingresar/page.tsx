import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { PantallaSimple } from "@/components/shell/pantalla-simple";
import { Button } from "@/components/ui/button";
import { BotonGoogle } from "@/components/acceso/boton-google";
import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { allowlist } from "@/db/schema";
import { DEMO_EMAILS, DEMO_PARTICIPANTES, DEMO_SUPERADMIN } from "@/db/demo-datos";
import { modoDemoActivo, proveedorDePruebaActivo } from "@/lib/auth/entorno";
import { AREA_LABEL, type Area } from "@/lib/content/taxonomia";
import { contactosSoporte } from "@/lib/contacto";
import { ContactosSoporte } from "@/components/ui/contactos-soporte";

export const metadata: Metadata = { title: "Ingresar" };

export default function IngresarPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  return (
    <PantallaSimple
      titulo="Ingresa a Academy LoBueno"
      descripcion="Usa la cuenta de Google de tu trabajo. Si es tu primera vez, tienen que haberte invitado antes."
    >
      <Suspense fallback={null}>
        <AvisoDeError searchParams={searchParams} />
      </Suspense>
      <Suspense fallback={null}>
        <GoogleSiHay />
      </Suspense>
      <Suspense fallback={null}>
        <FormularioDePrueba />
      </Suspense>
    </PantallaSimple>
  );
}

async function AvisoDeError({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  if (!error) return null;
  const soporte = <ContactosSoporte contactos={contactosSoporte()} />;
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
        la misma cuenta de Google con la que ingresaste antes. Si necesitas cambiarla, escríbele a {soporte}.
      </p>
    );
  }
  if (error === "Callback") {
    // next-auth envuelve cualquier error del adapter (p. ej. `linkAccount` rechazado por I24) en `Callback`.
    return (
      <p role="alert" className="rounded-card border border-error bg-neutral-0 p-4 text-neutral-900">
        <span className="font-semibold text-error">No pudimos ingresar con esa cuenta de Google.</span> Usa la
        misma cuenta de Google con la que entraste antes. Si necesitas cambiarla, escríbele a {soporte}.
      </p>
    );
  }
  return (
    <p role="alert" className="rounded-card border border-error bg-neutral-0 p-4 text-neutral-900">
      <span className="font-semibold text-error">No pudimos iniciar tu sesión.</span> Inténtalo de nuevo. Si
      sigue igual, escríbele a {soporte}.
    </p>
  );
}

/** En la demo todavía no existe el cliente de Google: sin credenciales no se ofrece el botón. */
async function GoogleSiHay() {
  await connection();
  if (modoDemoActivo() && !process.env.AUTH_GOOGLE_ID?.trim()) return null;
  return <BotonGoogle />;
}

async function FormularioDePrueba() {
  await connection();
  if (!proveedorDePruebaActivo()) return null;
  if (modoDemoActivo()) return <BotonesDeDemo />;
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

/** Demo: entrar con un clic como el superadmin o como una persona ficticia (solo emails de la allowlist). */
async function BotonesDeDemo() {
  const filas = await getDb()
    .select({ email: allowlist.email })
    .from(allowlist)
    .where(and(inArray(allowlist.email, DEMO_EMAILS), eq(allowlist.activo, true)));
  const enLista = new Set(filas.map((f) => f.email));
  const personas = [
    { email: DEMO_SUPERADMIN.email, texto: "Superadmin (demo)" },
    ...DEMO_PARTICIPANTES.map((p) => ({ email: p.email, texto: `${p.nombre} · ${AREA_LABEL[p.area as Area]}` })),
  ].filter((p) => enLista.has(p.email));
  if (personas.length === 0) {
    return <p className="text-neutral-700">La demo todavía no tiene personas cargadas. Corre el seed de la demo.</p>;
  }
  return (
    <form method="post" action="/api/test-login" className="space-y-3 rounded-card border border-dashed border-neutral-300 bg-neutral-0 p-4">
      <h2 className="text-lg font-bold">Entra a la demo como…</h2>
      <p className="text-neutral-700">Son personas ficticias. El superadmin ve el panel de Ger; los demás hacen retos.</p>
      <ul className="space-y-2">
        {personas.map((p) => (
          <li key={p.email}>
            <Button type="submit" name="email" value={p.email} variant="secondary" className="w-full justify-start">
              {p.texto}
            </Button>
          </li>
        ))}
      </ul>
    </form>
  );
}
