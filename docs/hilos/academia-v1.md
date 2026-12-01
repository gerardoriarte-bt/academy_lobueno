# Hilo: academia-v1
actualizado: 2026-12-01

## Dónde quedó
- **Rama `claude/feature/academia-ia-v1`**: S1, S3 y S4 cerrados por checker. **S5-mín (nivelación toma 1)
  y S2b (modelo de contenido v2 + contenido del dueño) mergeados SIN cierre de checker**: el dueño
  canceló las corridas por exceso de rigor (2026-12-01). Verificado tras integrar: lint, typecheck,
  421 tests, e2e 5 prod + 66 app, `content:check` 0 errores (3 avisos: reto de 90 min y 2 videos).
  - Checker S5 1.ª corrida: I10, I11, I18 cerrados; los 3 huecos que dejó se arreglaron con tests
    (I3 encuesta ajena, D7/I22 rol degradado, trigger solo cascada real). 2.ª corrida cancelada.
  - Checker S2b cancelado al 15 %. I26 (caminos) e I27 (no re-bloquear) solo con las mutaciones del maker.
- **Contenido:** 17 retos (tronco 4, agentes 6, creativa 4, proyectos 3), todos `verificado: pendiente`.
  Tronco 02, 03, glosario faltante y plantilla de diseño de agentes son **borradores de Claude** para
  revisión del dueño (`VERIFICAR` en el MDX). Demo local con `CONTENIDO_PENDIENTE_ABIERTO=1` en `.env.local`.
- **UI:** inicio rediseñado (portada, camino, cómo funciona, rutas) y catálogo compacto agrupado por ruta.
- **Migraciones:** 0005 = trigger S5, 0006 = S2b (renumerada al integrar).

## Decisión pendiente
1. **S5b · Evaluación inicial** (entrega g): **construido, falta checker**. Cuestionario v2 (E1–E17), puntaje v2,
   perfiles, indicadores y reporte en `/admin/evaluacion` (umbral de 3 personas con supresión complementaria).
   Sin migración. Pendiente del dueño: confirmar que la regla «cuenta personal + E10 ≤ 1» gana también sobre
   «Avanzado»; medir el tiempo con 3 a 5 personas (si pasa de 7 min, sacar E5); tomas 2 y 3 y Δ agregado (TODO).
2. Del dueño: revisar borradores de Claude (tronco 02/03, glosario, plantilla) y marcar `verificado`.
3. Deploy en AWS (D16): confirmar servicios y quién administra la cuenta.
4. Deudas: catálogo del superadmin muestra «Bloqueado» aunque D7 le abre todo; atajos sin UI;
   pregunta de impacto no visible en Admin · Entregas; orientación EXIF; `/eventos` sin límite.

## Por qué frené
- Pedido del dueño ("documenta, seguimos luego") después de dejar la demo andando con la marca nueva.

## Descartado y por qué
- **Desbloquear al aprobar Ger:** convierte al superadmin en cuello de botella de 15 personas.
- **Email y contraseña en v1:** todo el grupo usa Workspace; queda como deuda en spec 1.b.
- **Rankings, puntos y medallas:** desmotivan a perfiles no técnicos y exponen a quien va más lento.
- **Editor web de retos:** Ger escribe MDX; un CMS es otro proyecto.
- **Ejecutar IA dentro de la plataforma:** evita costos y datos sensibles; los retos van en Gemini y n8n.
- **Voseo en la interfaz:** el equipo está en Colombia; español neutro con tú.
- **Los 7 slices completos para el 9-dic:** no entran con cierre por mutation; se recorta por
  "¿perderlo es irreversible?".
- **Recortar gates de seguridad para llegar al 9-dic:** si S4 no cierra el lun 7, el piloto pasa al lun 14.
- **next-auth v5 beta:** el dueño pidió la versión estable; v4.24.15 declara soporte de Next 16.
- **`@auth/drizzle-adapter`:** reemplazado por un adapter propio (control de I1/I24 y sin acoplarse a v5).
- **Perseguir cada variante de cookie para I24:** se eligió una defensa estructural en la base
  (una cuenta por proveedor) que no depende de cómo lleguen las cookies.
- **Contenedor al 100 % del ancho:** en monitores ≥ 1920 px estira tarjetas y texto; se usa 1440 px
  con texto en 70 caracteres.
- **Checker antes de mergear S2:** se postergó por la prioridad del dueño de mostrar la demo.
- **Evaluación v3 (2026-12-01):** se quitó el área «Arquitectura»; «Otra» con texto en E1 y EMPRESA
  (`E1_otra`, `EMPRESA_otra`); pregunta `EMPRESA` segunda sin renumerar E2–E17 (Lo Bueno, Buentipo, 3///Remos,
  Antpack, Percival, Hermano, Otra); reporte por empresa con el mismo umbral de 3; resultado tipo póster
  (`lib/nivelacion/resultado.ts`). `cuestionario_version` 3, `scoring_version` 2. El reporte solo cuenta tomas
  de la versión vigente: las tomas v2 de prueba salen del reporte (nadie real las había respondido).
