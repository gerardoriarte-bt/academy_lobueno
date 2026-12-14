# Panel del superadmin: métricas, uso y feedback

## 1. Preguntas que el panel tiene que responder

Si una vista no ayuda a responder una de estas preguntas, no va en v1.

1. **¿Quién no arrancó?** Invitados sin ingreso o sin nivelación.
2. **¿Quién está trabado y en qué paso?** Sin actividad hace más de 7 días con un reto en curso.
3. **¿Qué reto está mal hecho?** Tiempo real contra el estimado, abandono por paso, "Me trabé", rating.
4. **¿Qué tengo que revisar hoy?** Entregas pendientes.
5. **¿Se está usando?** Personas activas por semana y retos completados por semana.
6. **¿Hay impacto?** Nivelación antes/después y uso real de lo construido.

## 2. Vistas

| Vista | Contenido |
|---|---|
| **Resumen** | KPIs de la sección 3, alertas y evolución semanal |
| **Personas** | Tabla: nombre, área, nivel, reto actual, paso actual, última actividad, retos completados. Clic → detalle con línea de tiempo de eventos, entregas y nivelaciones |
| **Retos** | Por reto: cuántos lo abrieron, cuántos entregaron, tiempo real, rating, y embudo **por paso** con los "Me trabé" de cada uno |
| **Entregas** | Cola de revisión: aprobar o pedir ajuste con comentario |
| **Feedback** | Bandeja con filtros por reto y tipo; estados nuevo · visto · resuelto |
| **Nivelación** | Distribución por nivel y área, comparación entre tomas, respuestas a P9 y P10 |
| **Acceso** | Allowlist: invitar, desactivar, cambiar rol |
| **Exportar** | CSV de personas, progreso, eventos y feedback (sin anónimos vinculados) |

## 3. KPIs (cada uno se recalcula desde eventos + tablas de dominio — invariante I12)

| KPI | Fórmula |
|---|---|
| Activación | personas con ≥ 1 `login` / personas en la allowlist |
| Nivelación completada | personas con toma 1 / personas activadas |
| Activos semanales | personas con ≥ 1 evento de aprendizaje (`reto_abierto`, `paso_completado`, `entrega_enviada`) en los últimos 7 días |
| Avance del tronco común | retos del tronco con entrega / 4, por persona y promedio |
| Finalización por reto | personas con entrega / personas que abrieron el reto |
| Tiempo calendario por reto | mediana de (`entrega_enviada` − primer `reto_abierto`) |
| Tiempo activo estimado | suma de los intervalos entre eventos de un reto menores a 15 minutos |
| Paso crítico | paso con más abandono (abrieron y no completaron) + más `me_trabe` + más `ayuda_abierta` |
| Satisfacción | promedio del rating 1–5 por reto |
| Uso real | % de "Sí" en `uso_real_respondido` |
| Caminos elegidos | Personas por camino (`google` frente a `claude`, no herramienta por herramienta) a partir de `camino_elegido` |
| Impacto declarado | Respuesta a la pregunta de impacto de la entrega (`entregas.impacto_respuesta`), por reto |
| Impacto de nivelación | Δ nivel y Δ criterio entre toma 1 y toma 2, por persona y por área |

## 4. Catálogo de eventos (`lib/events`)

Todos llevan: `id`, `tipo`, `user_id` (nulo solo en feedback anónimo), `reto_id`, `reto_version`,
`paso_id` (si aplica), `props` (jsonb), `created_at` **del servidor**, `idempotency_key` único.

| Evento | Cuándo | Props |
|---|---|---|
| `login` | Inicio de sesión exitoso | — |
| `nivelacion_completada` | Fin de una toma | `toma`, `nivel`, `uso`, `criterio` |
| `catalogo_filtrado` | Cambio de filtro | `categoria`, `nivel`, `area` |
| `reto_abierto` | Primera vista del reto por sesión | — |
| `paso_abierto` | Se despliega un paso | — |
| `paso_completado` / `paso_desmarcado` | Marcar o desmarcar | — |
| `recurso_abierto` | Clic en un recurso de apoyo | `recurso_url`, `tipo` |
| `ayuda_abierta` | Se abre "Si algo falla" | — |
| `me_trabe` | Clic en "Me trabé" | `motivo`, `texto` |
| `entrega_enviada` | Envío de entrega | `tipo` |
| `entrega_revisada` | Ger aprueba o pide ajuste | `resultado` |
| `desbloqueo_manual` | Ger desbloquea un reto | `admin_id` |
| `reto_desbloqueado` | La regla abre un reto para la persona por primera vez (se guarda y ya no se re-bloquea, D15) | — |
| `camino_elegido` | La persona elige o cambia el camino de un reto (D13) | `camino`, `anterior` |
| `feedback_enviado` | Rating, comentario o comentario global | `canal`, `rating`; **sin `user_id` si es anónimo** |
| `uso_real_respondido` | Respuesta al seguimiento a 7 días | `respuesta` |
| `reto_verificado` | El superadmin marca un reto como verificado en la plataforma (D18, I29); se abre al instante | `admin_id` |
| `reto_verificacion_retirada` | El superadmin quita una verificación hecha en la plataforma (D18, I29/I30) | `admin_id` |
| `aviso_creado` | El superadmin crea un aviso para la campana (D19, I33) | `aviso_id`, `destino` (`todos` o área), `con_reto` |
| `aviso_archivado` | El superadmin archiva un aviso (D19) | `aviso_id`, `tipo` |
| `aviso_leido` | Una persona abre la campana y el aviso se marca como leído para ella (D19, I32); uno por aviso y persona | `aviso_id`, `tipo` (sin texto ni datos personales) |

No se registra el texto que la persona pega en Gemini o n8n: la plataforma no lo ve y no
debe verlo.

## 5. Feedback: cuatro canales

| Canal | Dónde | Qué pide | Anónimo |
|---|---|---|---|
| **Cierre de reto** | Después de enviar la entrega | Rating 1–5 + "¿Qué mejorarías de este reto?" (opcional) | Opcional (D3) |
| **Me trabé** | Botón en cada paso | Motivo rápido: No encuentro el botón · Me aparece un error · No entiendo qué hacer · Otro + texto opcional | No: Ger tiene que saber a quién ayudar |
| **Comentario global** | Enlace fijo en el pie | Texto libre | Opcional |
| **Uso real** | Al ingresar, 7 días después de terminar un reto | "¿Usaste lo que construiste en «Reto» en tu trabajo esta semana?" Sí · Todavía no · No aplica | No |

"Me trabé" muestra al instante "Si algo falla" del reto y el contacto de Ger, y le llega al
panel con contexto: persona, reto, paso y motivo.

## 6. Alertas (en el panel, sin emails en v1)

- Persona con un reto en curso y sin actividad hace más de 7 días.
- Entrega sin revisar hace más de 48 horas.
- Paso con 3 o más "Me trabé" en los últimos 7 días → probablemente el paso está mal escrito.
- Reto cuyo tiempo activo mediano supera en más de 50% el estimado.

## 7. Privacidad

- Un participante solo ve sus propios datos (invariante I3).
- El export CSV es solo para el superadmin y nunca vincula feedback anónimo.
- Para mostrarle a la dirección: vistas agregadas por área y solo con 3 personas o más.
