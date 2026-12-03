import { NOMBRE_CONTACTO } from "@/lib/contacto";
import { cuerpoInvalido, exigirRetoAbierto, leerJson, respuesta } from "@/lib/api/reto";
import { enviarEntrega, type MotivoEntregaRechazada } from "@/lib/entregas";
import { MAX_BYTES_IMAGEN } from "@/lib/entregas/imagen";
import { demoPublica } from "@/lib/auth/entorno";
import { estadosDe, retosDelCatalogo } from "@/lib/unlock";

const MENSAJES: Record<MotivoEntregaRechazada, string> = {
  intento_invalido: "No pudimos leer lo que enviaste. Recarga la página e inténtalo de nuevo.",
  vacia: "Escribe tu entrega antes de enviarla.",
  muy_larga: "Tu entrega es demasiado larga. Acórtala e inténtalo de nuevo.",
  link_invalido: "El enlace tiene que empezar con https://. Revísalo y vuelve a intentarlo.",
  archivo_requerido: "Elige la captura que quieres entregar.",
  archivo_muy_grande: "La captura pesa más de 5 MB. Toma una más pequeña o reduce su tamaño e inténtalo de nuevo.",
  formato_no_permitido: "Solo podemos recibir capturas en formato PNG, JPG o WebP. Guarda la imagen en uno de esos formatos.",
  archivo_danado: "No pudimos leer esa imagen. Toma la captura de nuevo e inténtalo otra vez.",
  impacto_invalido: "Revisa tu respuesta a la pregunta final: si pide un número, escribe solo el número (por ejemplo, 45).",
  storage_no_disponible: `No pudimos guardar tu captura en este momento. Inténtalo de nuevo en unos minutos; si sigue igual, avísale a ${NOMBRE_CONTACTO}.`,
};

const ESTADOS: Record<MotivoEntregaRechazada, number> = {
  intento_invalido: 400,
  vacia: 422,
  muy_larga: 422,
  link_invalido: 422,
  archivo_requerido: 422,
  archivo_muy_grande: 413,
  formato_no_permitido: 415,
  archivo_danado: 422,
  impacto_invalido: 422,
  storage_no_disponible: 503,
};

/**
 * POST /api/retos/:slug/entrega
 * - reto de tipo texto o link: JSON `{ contenido, intento }`
 * - reto de tipo imagen: multipart `archivo` (png/jpg/webp ≤ 5 MB) + `intento` (I19)
 * El tipo lo decide el reto, no la petición. Gate de desbloqueo en el servidor (I4).
 */
export async function POST(request: Request, ctx: RouteContext<"/api/retos/[slug]/entrega">) {
  const { slug } = await ctx.params;
  const acceso = await exigirRetoAbierto(request, slug);
  if (acceso instanceof Response) return acceso;

  if (acceso.reto.entrega.tipo === "imagen") {
    if (demoPublica()) {
      return respuesta(
        { error: "En la demo pública no se suben archivos. Así se ve la entrega; en la plataforma real funciona.", motivo: "demo_publica" },
        403,
      );
    }
    // Corta antes de leer el cuerpo si el tamaño declarado ya se pasa (con margen para el multipart).
    const declarado = Number(request.headers.get("content-length") ?? "0");
    if (declarado > MAX_BYTES_IMAGEN + 64 * 1024) {
      return respuesta({ error: MENSAJES.archivo_muy_grande, motivo: "archivo_muy_grande" }, 413);
    }
    if (!(request.headers.get("content-type") ?? "").includes("multipart/form-data")) return cuerpoInvalido();
    let datos: FormData;
    try {
      datos = await request.formData();
    } catch {
      return cuerpoInvalido();
    }
    const archivo = datos.get("archivo");
    const intento = datos.get("intento");
    const impacto = datos.get("impacto");
    if (typeof intento !== "string") return cuerpoInvalido();
    if (!(archivo instanceof Blob)) {
      return respuesta({ error: MENSAJES.archivo_requerido, motivo: "archivo_requerido" }, 422);
    }
    // El tamaño se comprueba sobre los bytes reales, no sobre lo que declara el cliente.
    if (archivo.size > MAX_BYTES_IMAGEN) {
      return respuesta({ error: MENSAJES.archivo_muy_grande, motivo: "archivo_muy_grande" }, 413);
    }
    const r = await enviarEntrega({
      userId: acceso.usuario.id,
      reto: acceso.reto,
      archivo: new Uint8Array(await archivo.arrayBuffer()),
      intento,
      impacto: typeof impacto === "string" ? impacto : undefined,
    });
    if (!r.ok) return respuesta({ error: MENSAJES[r.motivo], motivo: r.motivo }, ESTADOS[r.motivo]);
    await guardarAperturas(acceso.usuario.id);
    return respuesta({ ok: true, creada: r.creada }, r.creada ? 201 : 200);
  }

  const cuerpo = await leerJson(request);
  if (!cuerpo || typeof cuerpo.contenido !== "string" || typeof cuerpo.intento !== "string") return cuerpoInvalido();

  const r = await enviarEntrega({
    userId: acceso.usuario.id,
    reto: acceso.reto,
    contenido: cuerpo.contenido,
    intento: cuerpo.intento,
    impacto: typeof cuerpo.impacto === "string" ? cuerpo.impacto : undefined,
  });
  if (!r.ok) return respuesta({ error: MENSAJES[r.motivo], motivo: r.motivo }, ESTADOS[r.motivo]);
  await guardarAperturas(acceso.usuario.id);
  return respuesta({ ok: true, creada: r.creada }, r.creada ? 201 : 200);
}

/**
 * D15 / I27: al entregar se abre el reto siguiente. Se guarda YA, con el contenido de hoy, para que
 * un reto que se inserte después no lo vuelva a bloquear.
 */
async function guardarAperturas(userId: string) {
  try {
    await estadosDe(userId, retosDelCatalogo());
  } catch (e) {
    console.error("No se pudieron guardar las aperturas:", e instanceof Error ? e.message : e);
  }
}
