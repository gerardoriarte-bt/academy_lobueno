"use client";

import { createContext, useContext } from "react";

export type TipoAviso = "reto_abierto" | "paso_abierto" | "ayuda_abierta" | "recurso_abierto";
export type Aviso = (tipo: TipoAviso, extra?: { pasoId?: string; recursoUrl?: string; recursoTipo?: string }) => void;

/** Avisos de uso al servidor (I17). Sin proveedor (p. ej. en el catálogo) no hace nada. */
export const AvisoContext = createContext<Aviso>(() => {});

export const useAviso = () => useContext(AvisoContext);

export type RespuestaApi<T> = { ok: true; datos: T } | { ok: false; status: number; mensaje: string };

/** POST/PUT JSON a /api/retos/*. Devuelve siempre un mensaje legible si falla (nunca un código solo). */
export async function enviarJson<T = Record<string, unknown>>(
  url: string,
  metodo: "POST" | "PUT",
  cuerpo: Record<string, unknown>,
): Promise<RespuestaApi<T>> {
  try {
    const r = await fetch(url, {
      method: metodo,
      headers: { "content-type": "application/json" },
      body: JSON.stringify(cuerpo),
      credentials: "same-origin",
    });
    const datos = (await r.json().catch(() => ({}))) as T & { error?: string };
    if (r.ok) return { ok: true, datos };
    return { ok: false, status: r.status, mensaje: datos.error ?? "Algo salió mal. Inténtalo de nuevo." };
  } catch {
    return { ok: false, status: 0, mensaje: "No pudimos conectarnos. Revisa tu conexión e inténtalo de nuevo." };
  }
}

/** POST multipart a /api/retos/* (subida de capturas). Mismo contrato de errores que `enviarJson`. */
export async function enviarFormulario<T = Record<string, unknown>>(url: string, cuerpo: FormData): Promise<RespuestaApi<T>> {
  try {
    const r = await fetch(url, { method: "POST", body: cuerpo, credentials: "same-origin" });
    const datos = (await r.json().catch(() => ({}))) as T & { error?: string };
    if (r.ok) return { ok: true, datos };
    return { ok: false, status: r.status, mensaje: datos.error ?? "Algo salió mal. Inténtalo de nuevo." };
  } catch {
    return { ok: false, status: 0, mensaje: "No pudimos conectarnos. Revisa tu conexión e inténtalo de nuevo." };
  }
}
