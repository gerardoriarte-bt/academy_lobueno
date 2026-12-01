import { cuerpoInvalido, exigirRetoAbierto, leerJson, respuesta } from "@/lib/api/reto";
import { enviarEntrega, type MotivoEntregaRechazada } from "@/lib/entregas";
import { MAX_BYTES_IMAGEN } from "@/lib/entregas/imagen";

const MENSAJES: Record<MotivoEntregaRechazada, string> = {
  intento_invalido: "No pudimos leer lo que enviaste. Recarga la página e inténtalo de nuevo.",
  vacia: "Escribe tu entrega antes de enviarla.",
  muy_larga: "Tu entrega es demasiado larga. Acórtala e inténtalo de nuevo.",
  link_invalido: "El enlace tiene que empezar con https://. Revísalo y vuelve a intentarlo.",
  archivo_requerido: "Elige la captura que quieres entregar.",
  archivo_muy_grande: "La captura pesa más de 5 MB. Toma una más pequeña o reduce su tamaño e inténtalo de nuevo.",
  formato_no_permitido: "Solo podemos recibir capturas en formato PNG, JPG o WebP. Guarda la imagen en uno de esos formatos.",
  archivo_danado: "No pudimos leer esa imagen. Toma la captura de nuevo e inténtalo otra vez.",
  storage_no_disponible: "No pudimos guardar tu captura en este momento. Inténtalo de nuevo en unos minutos; si sigue igual, avísale a Ger.",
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
    });
    if (!r.ok) return respuesta({ error: MENSAJES[r.motivo], motivo: r.motivo }, ESTADOS[r.motivo]);
    return respuesta({ ok: true, creada: r.creada }, r.creada ? 201 : 200);
  }

  const cuerpo = await leerJson(request);
  if (!cuerpo || typeof cuerpo.contenido !== "string" || typeof cuerpo.intento !== "string") return cuerpoInvalido();

  const r = await enviarEntrega({
    userId: acceso.usuario.id,
    reto: acceso.reto,
    contenido: cuerpo.contenido,
    intento: cuerpo.intento,
  });
  if (!r.ok) return respuesta({ error: MENSAJES[r.motivo], motivo: r.motivo }, ESTADOS[r.motivo]);
  return respuesta({ ok: true, creada: r.creada }, r.creada ? 201 : 200);
}
