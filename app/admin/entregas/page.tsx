import type { Metadata } from "next";
import { requireSuperadmin } from "@/lib/auth/dal";
import { ColaEntregas } from "@/components/retos/cola-entregas";

export const metadata: Metadata = { title: "Entregas · Admin" };

// Datos de ejemplo (V0; los reales llegan en S3/S4). Ya detrás del guard de /admin (I2).
export default async function EntregasPage() {
  await requireSuperadmin();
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
