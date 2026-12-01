# Hilo: academia-v1
actualizado: 2026-11-30

## Dónde quedó
- Spec v1 en borrador (`_specs/academia-ia.md`) con 7 slices y 16 invariantes. Guías de UX/UI,
  contenido, nivelación y panel admin escritas. No hay código todavía.
- D1 y D2 resueltas: desbloqueo al enviar la entrega; login con Google Workspace + allowlist
  por email, preparado para sumar email y contraseña después.
- Tronco común nivel 1 escrito en MDX: Prompts que sirven (Gemini), Tu cuaderno de consulta
  (NotebookLM) y Tu primer asistente (Gem). Cada persona construye con su propio material,
  revisado con el semáforo de datos. Faltan videos y la prueba con una persona no técnica.
- Esquema de contenido: retos (construir) + atajos (usar lo nativo). Regla "lo nativo primero".
  Cuenta: Workspace Enterprise. Nivel 2 = Workspace Studio; n8n solo en nivel 3.
- Escrito el primer reto de nivel 2: Tu primer agente (Forms → Gem → Sheets + correo + Chat).
- Estructura de reto fijada: aplicación por área → antes de empezar → materiales → pasos con <Ojo> → si algo falla → entrega → para aprender más. Ger ya está desarrollando en Claude Code.
- Escrita la ruta opcional "Arquitectura de agentes" (nivel 3, 5 retos) con caminos Google, n8n (Gemini/Claude/GPT), Claude Code y ChatGPT. Falta preparar n8n (docs/preparar-ruta-agentes.md).
- Regla de documentación oficial: español primero y marca `requiere_codigo` (prohibida en nivel 1 y 2).

## Decisión pendiente
- Correr `challenger` sobre el spec y cerrar sus BLOQUEANTES antes de S1.
- Validar el semáforo de datos con el plan de gobierno de IA (qué entra en amarillo).
- Confirmar en la consola de admin de Workspace que Gemini, Gems y NotebookLM están activos para todos.
- Preparar n8n y relevar quién tiene Claude o ChatGPT (docs/preparar-ruta-agentes.md).
- Confirmar que profundización y ramas por área se abren en paralelo al terminar el tronco.
- Verificar en la cuenta los nombres en español de Studio y la disponibilidad/idioma de los 3 atajos.
- D3 (feedback anónimo) antes de S7 y D4 (almacenamiento de capturas) antes de S4.

## Por qué frené
- Falta el ataque del challenger.

## Descartado y por qué
- **OpenAI Agent Builder para el camino ChatGPT:** se da de baja el 30 de noviembre de 2026; se usan los agentes de workspace.
- **Asistente de correo y actas con n8n:** Gmail y Meet ya lo hacen de forma nativa; pasan a atajos.
- **Documento de práctica inventado (manual Brújula):** distraía; los retos son para construir
  algo que la persona aplica en su trabajo, así que usan material real con semáforo.
- **n8n en nivel 1:** suma configuración para 15 personas y mete a n8n en el camino crítico del
  lanzamiento; con Gems y NotebookLM se aprende el mismo patrón sin instalar nada.
- **Desbloquear al aprobar Ger:** convierte al superadmin en cuello de botella de 15 personas.
- **Email y contraseña en v1:** todo el grupo usa Workspace; queda como deuda en spec 1.b.
- **Rankings, puntos y medallas:** desmotivan a perfiles no técnicos y exponen a quien va más lento.
- **Editor web de retos:** Ger escribe MDX; un CMS es otro proyecto.
- **Ejecutar IA dentro de la plataforma:** los retos se hacen en Gemini, NotebookLM y n8n; evita
  costos y manejo de datos sensibles en la plataforma.
- **Voseo en la interfaz:** el equipo está en Colombia; se usa español neutro con tú.
