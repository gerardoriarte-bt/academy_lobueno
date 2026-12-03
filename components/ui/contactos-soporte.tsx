import { Fragment } from "react";
import type { ContactoSoporte } from "@/lib/contacto";

/** «Gerardo Riarte (correo) o Mauricio Pardo (correo)», con cada correo como enlace mailto. */
export function ContactosSoporte({ contactos }: { contactos: ContactoSoporte[] }) {
  return (
    <>
      {contactos.map((c, i) => (
        <Fragment key={c.nombre}>
          {i > 0 && " o "}
          {c.nombre}
          {c.correo && (
            <>
              {" ("}
              <a href={`mailto:${c.correo}`} className="font-medium underline underline-offset-2">
                {c.correo}
              </a>
              {")"}
            </>
          )}
        </Fragment>
      ))}
    </>
  );
}
