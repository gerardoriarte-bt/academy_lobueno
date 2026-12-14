import { getUsuario } from "@/lib/auth/dal";
import { avisosDe, sincronizarAvisosAutomaticos } from "@/lib/avisos";
import { CampanaAvisos } from "./campana-avisos";

/**
 * Campana de la barra superior (D19). Todo se calcula aquí, en el servidor (I32, I35): primero se ponen
 * al día los avisos automáticos (barato e idempotente, I34; cubre retos publicados por MDX tras un
 * despliegue) y luego se leen la lista y el contador de ESTA persona. Si algo falla, la barra sigue.
 */
export async function Campana() {
  const usuario = await getUsuario();
  if (!usuario) return null;
  let datos: Awaited<ReturnType<typeof avisosDe>>;
  try {
    await sincronizarAvisosAutomaticos();
    datos = await avisosDe({ id: usuario.id, rol: usuario.rol });
  } catch (e) {
    console.error("No se pudo cargar la campana de avisos", e);
    return null;
  }
  const { lista, sinLeer } = datos;
  return (
    <CampanaAvisos
      key={`${sinLeer}:${lista[0]?.id ?? ""}`}
      sinLeer={sinLeer}
      avisos={lista.map((a) => ({
        id: a.id,
        titulo: a.titulo,
        texto: a.texto,
        enlace: a.enlace,
        fecha: a.creadoEn.toISOString(),
        leido: a.leido,
      }))}
    />
  );
}
