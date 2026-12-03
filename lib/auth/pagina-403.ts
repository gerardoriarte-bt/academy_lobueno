import { contactosSoporte, textoContactos } from "../contacto.ts";

const escapar = (t: string) =>
  t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * Respuesta 403 para páginas de /admin pedidas por un participante. Next ignora el `status` de
 * un rewrite desde el proxy, así que se responde el HTML directo (colores de docs/ux-ui.md).
 */
export function respuestaSinPermiso(): Response {
  const contactos = escapar(textoContactos(contactosSoporte()));
  const html = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Sin permiso · Academy LoBueno</title></head>
<body style="margin:0;background:#fafafa;color:#18181b;font-family:system-ui,sans-serif">
<main style="max-width:32rem;margin:0 auto;padding:2.5rem 1rem">
<p style="font-weight:700;font-size:1.125rem">Academy LoBueno</p>
<h1 style="font-size:1.875rem">Esta sección es solo para administración</h1>
<p><strong>Qué pasó:</strong> esta pantalla es del panel de administración y tu cuenta es de participante.</p>
<p><strong>Qué hacer:</strong> vuelve a la academia y sigue con tus retos.</p>
<p><strong>A quién escribir:</strong> a ${contactos}, si crees que deberías tener este acceso.</p>
<p><a href="/" style="display:inline-block;min-height:44px;line-height:44px;padding:0 1.25rem;background:#18181b;color:#ffffff;border-radius:8px;text-decoration:none;font-weight:600">Ir a mis retos</a></p>
</main></body></html>`;
  return new Response(html, { status: 403, headers: { "content-type": "text/html; charset=utf-8" } });
}
