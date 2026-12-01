# UX/UI · Academia IA

Dirección: **sistema de diseño Lo Bueno** (https://claude.ai/artifact/5EvFwJPrC6Ga4PspcB5Lni, desde el
brandbook 11.06.24): prensa tradicional, monocromo con **un único acento rojo**, esquinas rectas, filetes
de periódico. En la academia el rojo dice "esto es lo siguiente que tienes que hacer". Quien entra no es técnico y está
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

Paleta Lo Bueno mapeada a los tokens de la app (`app/globals.css`). Se conservan los nombres
`neutral-*` y `accent-*`; los valores son los de la marca. Contrastes WCAG 2.1 medidos.

| Token app | Token Lo Bueno | Hex | Uso | Contraste |
|---|---|---|---|---|
| `neutral-0` | `blanco-bright` | `#F4F5F0` | Papel: tarjetas y paneles | — |
| `neutral-50` / `neutral-100` | `surface-alt` | `#E9E8E6` | Fondo de la app; chips de datos (gris ~90 %), hover | — |
| `neutral-200` / `300` / `400` | `gris-northern-droplet` (`line`) | `#BABEBF` | Filetes y bordes; íconos decorativos. **Nunca texto** sobre claro | — |
| `neutral-500` / `600` | `gris-oliva` | `#60635A` | Texto secundario | 5.59 papel · 5.0 surface-alt ✓ |
| `neutral-700` | derivado ink/oliva | `#3D3E3B` | Texto de cuerpo largo | 9.83 ✓ |
| `neutral-900` / `950` | `negro-neutro` (`ink`) | `#222223` | Texto principal, titulares, barra, bloques invertidos | 14.51 ✓ |
| `accent-500` / `600` | `rojo-lobueno` | `#EF4323` | Acento gráfico: foco, borde «en curso», progreso, sello. **Texto solo ≥ 24 px** | 3.49 papel (no-texto ✓) |
| `accent-700` | rojo profundo (derivado) | `#B8321A` | **Botón principal** (texto papel) y texto en rojo | 5.46 ✓ |
| `accent-800` | rojo profundo hover | `#9A2A15` | Hover del principal; texto sobre tintes | 7.06 ✓ |
| `accent-50` / `100` | tintes del rojo | `#FCE9E5` / `#F9D3CB` | Solo el callout «Ojo» | — |

Reglas:
- **Un solo rojo por pantalla:** el botón principal («lo próximo»). El resto es negro, gris y papel.
- El `rojo-lobueno` puro no lleva texto chico (3.5:1); para texto y botones se usa `accent-700`.
- Fotografía, si la hay: blanco y negro. El rojo nunca va en la foto.

### Estados (sin sumar colores)

| Estado | Cómo se ve |
|---|---|
| Completado | Ícono check en círculo `neutral-900` + texto "Completado" |
| En curso | Borde `accent-600` 2px + etiqueta "En curso" en `accent-700` |
| Disponible | Borde `neutral-200` + botón "Empezar" |
| Bloqueado | Fondo `neutral-50`, borde punteado `neutral-300`, ícono candado + texto "Se abre al terminar…" |
| Error de formulario | `error` = `#B8321A` (5.46:1), siempre con ícono de alerta y texto |

## 4. Tipografía

| Rol | Fuente Lo Bueno | Fallback web en uso | Dónde |
|---|---|---|---|
| Display | Review Condensed Bold / Poster Heavy | Barlow Condensed 600–800 | h1, h2, h3; portada en MAYÚSCULAS, interlineado 0.95 |
| Texto | Messina Sans Book | Inter 400–600 | Interfaz y cuerpo |
| Editorial | RT Rondelle | Libre Caslon Text | Citas (disponible como `font-editorial`) |

- Las fuentes oficiales son comerciales: si llegan las licencias, se agregan como archivos locales y
  las pilas de `globals.css` las toman primero.
- Antetítulos y folios: MAYÚSCULAS con tracking 0.08em, 11–13 px.
- Escala (px): 12 · 14 · 16 · 18 · 20 · 24 · 30 · 36 · 48 · 60. Cuerpo mínimo 16. Largo de línea máximo 70 caracteres.
- Voz de marca en titulares: **«Lo bueno de [X] es que [Y].»** (portada del inicio).

## 5. Espacio, forma y profundidad

- Base 4 px, grilla de 8. Padding de tarjeta 20 a 28 px.
- Radios: **esquinas rectas** (`radius-none`) en tarjetas y bloques; 2 px (`radius-sm`) en botones, inputs y chips. Círculos solo para el sello y los números de paso.
- Filetes de periódico: bordes de 1 px en `line`; filete grueso de 3 px en `ink` para encabezar bloques.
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

Nombre de la plataforma: **Academy LoBueno** (constante en `lib/marca.ts`). Vectores oficiales del sistema
de diseño en `public/marca/`: logotipo (`lobueno-logotipo.svg`, `-claro.svg` sobre `negro-neutro`) y sello
(`lobueno-sello.svg`, `-claro.svg`). Componente `components/shell/marca.tsx`. Aire mínimo alrededor del
logotipo: 64 px en piezas de marca; en la barra de la app se respeta el alto de 44 px.
