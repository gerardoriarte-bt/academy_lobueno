# UX/UI · Academia IA

Dirección: **sobria, editorial y tranquila.** Escala de grises para todo, un único naranja
para decir "esto es lo siguiente que tienes que hacer". Quien entra no es técnico y está
ocupado: la interfaz tiene que bajarle la ansiedad, no impresionarlo.

## 1. Principios de UX

1. **Una acción principal por pantalla.** El botón naranja es siempre "lo próximo". Si hay
   dos naranjas en la misma vista, uno sobra.
2. **Siempre sabes dónde estás.** Progreso visible ("Paso 3 de 6", "1 de 4 retos"), migas de
   pan y estado de cada reto con texto + ícono.
3. **Mostrar antes que explicar.** Cada paso clave tiene un video corto y un bloque
   "Deberías ver" para que la persona confirme que va bien.
4. **Ninguna jerga sin red.** Todo término técnico (workflow, prompt, credencial, nodo) va
   subrayado con punteado y abre una explicación de una línea desde `content/glosario.yml`.
5. **La ayuda está a un clic.** "Me trabé" en cada paso y "Si algo falla" en cada reto.
6. **Errores que ayudan.** Qué pasó + qué hacer + a quién escribir. Nunca un código de error solo.
7. **Celebrar sin infantilizar.** Al terminar un reto: confirmación sobria y el siguiente paso.
   Nada de confeti, puntos ni medallas.
8. **El progreso es privado.** Nadie ve el avance de otra persona (solo el superadmin).

## 2. Voz y copy

- Español neutro con **tú**. Nada de voseo ni modismos locales.
- Frases cortas. Verbos al inicio en botones: "Empezar reto", "Marcar como hecho", "Subir captura".
- Cuando el texto menciona un botón de otra herramienta, lo escribe exacto y entre comillas
  angulares, tal como aparece en pantalla: "Toca «Duplicate»".
- Sin signos de exclamación, salvo al completar un reto.

| Mal | Bien |
|---|---|
| "Error 403" | "Este reto todavía está bloqueado. Termina el reto 2 para abrirlo." |
| "Submit" | "Enviar entrega" |
| "Configura el nodo del agente" | "Abre la caja que dice «AI Agent»" |
| "¡Genial! ¡Lo lograste!" | "Listo. Ya puedes seguir con el reto 3." |

## 3. Color

Contrastes calculados con la fórmula WCAG 2.1. **Ningún color fuera de esta tabla.**

### Neutros (escala zinc)

| Token | Hex | Uso | Contraste |
|---|---|---|---|
| `neutral-0` | `#FFFFFF` | Superficie de tarjetas y paneles | — |
| `neutral-50` | `#FAFAFA` | Fondo de la app | — |
| `neutral-100` | `#F4F4F5` | Chips, fondo de bloques secundarios, pista de la barra de progreso | — |
| `neutral-200` | `#E4E4E7` | Bordes por defecto | — |
| `neutral-300` | `#D4D4D8` | Bordes fuertes, bordes de inputs, bordes punteados de bloqueado | — |
| `neutral-400` | `#A1A1AA` | Íconos decorativos. **Nunca texto** sobre fondo claro | 2.56:1 sobre blanco ✗ |
| `neutral-500` | `#71717A` | Texto secundario **solo** sobre `0` o `50` | 4.83 / 4.63 ✓ |
| `neutral-600` | `#52525B` | Texto secundario sobre `neutral-100` | 7.03 ✓ |
| `neutral-700` | `#3F3F46` | Texto de cuerpo largo | 10.44 ✓ |
| `neutral-900` | `#18181B` | Texto principal, títulos | 17.72 ✓ |
| `neutral-950` | `#09090B` | Barra de navegación, texto sobre naranja | 19.9 ✓ |

### Acento naranja

| Token | Hex | Uso | Contraste |
|---|---|---|---|
| `accent-50` | `#FFF7ED` | Fondo de resaltado ("estás aquí", callout de ayuda) | — |
| `accent-100` | `#FFEDD5` | Fondo de chip activo | — |
| `accent-500` | `#F97316` | **Relleno del botón primario**, con texto `neutral-950` | 7.1:1 ✓ |
| `accent-600` | `#EA580C` | Barra de progreso (sobre pista `neutral-100`), anillo de foco, borde de tarjeta activa | 3.24:1 sobre `neutral-100` ✓ (no-texto) |
| `accent-700` | `#C2410C` | **Texto y links en naranja** | 5.18:1 sobre blanco ✓ |
| `accent-800` | `#9A3412` | Hover de links; texto sobre `accent-50` | 6.88:1 ✓ |

**Reglas del naranja**
- `accent-500` nunca como color de texto ni de ícono informativo (2.8:1 sobre blanco).
- Máximo 2 apariciones del naranja por vista: el CTA principal + el progreso o el foco.
- Barra de progreso: relleno `accent-600` sobre pista `neutral-100`, siempre con el número en texto.

### Estados (sin sumar colores)

| Estado | Cómo se ve |
|---|---|
| Completado | Ícono check en círculo `neutral-900` + texto "Completado" |
| En curso | Borde `accent-600` 2px + etiqueta "En curso" en `accent-700` |
| Disponible | Borde `neutral-200` + botón "Empezar" |
| Bloqueado | Fondo `neutral-50`, borde punteado `neutral-300`, ícono candado + texto "Se abre al terminar…" |
| Error de formulario | Único rojo permitido: `#B91C1C` (6.47:1), con ícono de alerta y texto |

## 4. Tipografía

- **Titulares:** Space Grotesk 500/700. **Interfaz y cuerpo:** Inter 400/500/600.
- Escala (px): 12 · 14 · 16 · 18 · 20 · 24 · 30 · 36 · 48. Cuerpo mínimo 16.
- Interlineado: 1.5 en cuerpo, 1.15 en titulares. Largo de línea máximo: 70 caracteres.
- Números de progreso con `font-variant-numeric: tabular-nums`.

## 5. Espacio, forma y profundidad

- Base 4 px, grilla de 8. Padding de tarjeta 20 a 28 px.
- Radios: 8 inputs y botones · 12 pasos y tarjetas · 16 bloques grandes · píldora en chips.
- **Bordes en lugar de sombras.** Sombra solo en popovers, menús y modales.
- Contenedor máximo 1440 px (padding 16 · 24 · 40 px), para aprovechar pantallas anchas; el
  texto corrido sigue limitado a 70 caracteres. Catálogo: 1, 2 o 3 columnas según el ancho.
  Página de reto: columna principal + aside de 360 px (avance, entrega,
  ayuda). En mobile, el aside va debajo del contenido.

## 6. Componentes clave

| Componente | Notas |
|---|---|
| Botón | Primario (`accent-500` + texto `neutral-950`), secundario (borde `neutral-300`), ghost. Alto mínimo 44 px. |
| Tarjeta de reto | Número, título, una línea de qué construyes, duración, nivel, categoría y estado. Completa la tarjeta es clicable si está disponible. |
| Paso desplegable | `<button aria-expanded>` real. Cerrado: número o check + título. Abierto: texto, video, "Deberías ver", recursos del paso, "Marcar como hecho", "Me trabé". Al marcar hecho se abre el siguiente. |
| Callout "Deberías ver" | Fondo `neutral-100`, ícono ojo, texto `neutral-900`. |
| Callout "Si algo falla" | Desplegable al final del reto, fondo `accent-50`, los 3 errores más comunes. |
| Bloque "Cómo lo aplicas" | Arriba del reto. Ejemplos por área como lista; los del área de la persona (según la nivelación) primero y destacados, el resto plegados en "Ver otras áreas". |
| Bloque "Materiales" | Arriba del reto, después de "Antes de empezar". Cada material con ícono por tipo, título, "para qué" en una línea y botón de descarga o apertura. |
| Selector de camino | En retos con caminos, después de "Materiales": tarjetas por camino con nombre, requisitos y un botón "Elegir". Cambiar de camino se puede siempre, con aviso de que el progreso común se conserva. |
| Callout "Ojo" | Dentro del paso, antes de "Deberías ver". Fondo `accent-50`, ícono de alerta, texto `accent-800` (6.88:1). Una línea o dos, nunca un párrafo. |
| Recurso de apoyo | Ícono por tipo (guía, video, plantilla, documento, herramienta), título, duración, etiqueta "En inglés" si aplica y etiqueta "Requiere código" si `requiere_codigo` es true. Abre en pestaña nueva. |
| Chip de filtro | `aria-pressed`. Activo: fondo `neutral-950` + texto blanco. |
| Glosario | Término con subrayado punteado → popover de una línea + "Ver más". |
| Encuesta | Una pregunta por pantalla, barra de progreso, "Atrás" siempre disponible. |
| Estado vacío | Qué es esta sección + la acción para llenarla. Nunca una pantalla en blanco. |

Íconos: Lucide, trazo 1.75, 20 px. Movimiento: 150 a 200 ms ease-out, nada que rebote;
respetar `prefers-reduced-motion`.

## 7. Accesibilidad (checklist del "done")

- [ ] axe-core sin violaciones serias en la vista.
- [ ] Todo se opera con teclado; foco visible con anillo `accent-600` de 2 px.
- [ ] Elementos interactivos reales (`button`, `a`, `input` + `label`), nunca `div` clicable.
- [ ] Videos sin audio, con descripción en texto debajo.
- [ ] Funciona a 375 px sin scroll horizontal.

## 8. Antipatrones

Gradientes, glassmorphism, sombras pesadas, emojis como íconos, dos CTA naranjas en la misma
vista, texto `neutral-400`, rankings o puntos, confeti, modales para cosas que caben en la página.

## Marca

Nombre de la plataforma: **Academy LoBueno** (constante en `lib/marca.ts`). Logo: `public/LobuenoLogo.png`
(gris oscuro sobre transparente; sobre la barra `neutral-950` se invierte a blanco). Componente `components/shell/marca.tsx`.
