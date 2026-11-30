import { CircleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { Icon } from "./icon";

/** Qué pasó + qué hacer + a quién escribir. Nunca un código de error solo. */
export function ErrorMessage({
  titulo,
  quePaso,
  queHacer,
  aQuien,
  accion,
}: {
  titulo: string;
  quePaso: string;
  queHacer: string;
  aQuien: ReactNode;
  accion?: ReactNode;
}) {
  return (
    <div role="alert" className="rounded-card border border-error bg-neutral-0 p-6">
      <h2 className="flex items-center gap-2 text-xl font-bold text-error">
        <Icon as={CircleAlert} />
        {titulo}
      </h2>
      <dl className="mt-3 space-y-2 text-neutral-900">
        <div>
          <dt className="inline font-semibold">Qué pasó: </dt>
          <dd className="inline">{quePaso}</dd>
        </div>
        <div>
          <dt className="inline font-semibold">Qué hacer: </dt>
          <dd className="inline">{queHacer}</dd>
        </div>
        <div>
          <dt className="inline font-semibold">A quién escribir: </dt>
          <dd className="inline">{aQuien}</dd>
        </div>
      </dl>
      {accion && <div className="mt-4">{accion}</div>}
    </div>
  );
}
