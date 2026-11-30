import { salir } from "@/app/actions-sesion";

export function BotonSalir() {
  return (
    <form action={salir}>
      <button
        type="submit"
        className="inline-flex min-h-11 items-center rounded-input px-3 text-sm font-medium text-neutral-300 transition-colors duration-150 ease-out hover:bg-neutral-900 hover:text-neutral-0"
      >
        Salir
      </button>
    </form>
  );
}
