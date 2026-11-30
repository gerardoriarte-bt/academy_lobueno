import type { Metadata } from "next";
import { NivelacionClient } from "@/components/encuesta/nivelacion-client";

export const metadata: Metadata = { title: "Nivelación" };

export default function NivelacionPage() {
  return (
    <div className="space-y-6">
      <header className="mx-auto max-w-[640px]">
        <h1 className="text-3xl font-bold sm:text-4xl">Nivelación</h1>
        <p className="mt-2 text-lg text-neutral-700">
          Son 10 preguntas y toma menos de 4 minutos. Con tus respuestas te decimos por dónde empezar.
          No hay respuestas buenas ni malas.
        </p>
      </header>
      <NivelacionClient />
    </div>
  );
}
