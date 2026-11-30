import { Eye } from "lucide-react";
import { Icon } from "./icon";

/** Fondo neutral-100, ícono ojo, texto neutral-900. */
export function DeberiasVer({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex gap-3 rounded-card bg-neutral-100 p-4 text-neutral-900">
      <Icon as={Eye} className="mt-0.5" />
      <div>
        <p className="font-semibold">Deberías ver</p>
        <div>{children}</div>
      </div>
    </div>
  );
}
