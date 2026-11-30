import type { Metadata } from "next";
import { ColaEntregas } from "@/components/retos/cola-entregas";

export const metadata: Metadata = { title: "Entregas · Admin" };

// Datos de ejemplo (V0). El guard server-side de /admin llega en S1-backend.
export default function EntregasPage() {
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-3xl font-bold sm:text-4xl">Entregas</h1>
        <p className="mt-2 text-lg text-neutral-700">Revisa cada entrega y apruébala o pide un ajuste.</p>
      </header>
      <ColaEntregas />
    </div>
  );
}
