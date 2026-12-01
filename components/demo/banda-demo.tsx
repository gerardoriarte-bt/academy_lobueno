import { connection } from "next/server";
import { modoDemoActivo } from "@/lib/auth/entorno";

/** Banda fija de la demo en todas las pantallas. Se decide en runtime (la imagen es la misma). */
export async function BandaDemo() {
  await connection();
  if (!modoDemoActivo()) return null;
  return (
    <div role="note" className="sticky top-0 z-50 bg-neutral-950 px-4 py-2 text-center text-sm font-semibold text-neutral-0">
      Demo · los datos son ficticios y se pueden borrar
    </div>
  );
}
