# Actualización: documentación oficial (español primero y aviso de código)

Reemplazá estos archivos con los del zip (misma ruta):

- content/retos/tronco-comun-01-prompts-que-sirven.mdx      (guía de prompts de Google en español)
- content/retos/profundizacion-02-cadena-de-especialistas.mdx (+ guía "Ventanas de contexto")
- content/retos/profundizacion-03-tu-primer-bucle-agentico.mdx (subagentes en español + tutorial con código)
- content/retos/profundizacion-04-un-agente-que-delega.mdx   (subagentes en español)
- content/retos/profundizacion-06-disena-tu-sistema.mdx      (subagentes en español)
- docs/retos-contenido.md, docs/ux-ui.md, _specs/academia-ia.md, docs/hilos/academia-v1.md

Cambios en el código (S2; si todavía no llegaste, dejá los archivos y el maker los toma):

1. **Schema Zod**: campo opcional `requiere_codigo: boolean` (por defecto `false`) en los
   ítems de `materiales` y `para_aprender_mas`.
2. **`content:check`**: falla si un reto de `nivel` 1 o 2 tiene algún material o lectura con
   `requiere_codigo: true` (invariante I8).
3. **Componente de recurso**: etiqueta "Requiere código" cuando `requiere_codigo` es true, junto
   a la etiqueta "En inglés" que ya existe (docs/ux-ui.md).
4. **Test de I8 con mutation**: poné `requiere_codigo: true` en un recurso de un reto de nivel 1
   y mostrame que `content:check` falla; sacalo y mostrame que pasa.
5. Corré `pnpm content:check` y los tests, y mostrame el output crudo.
6. Al terminar, `/checkpoint academia-v1`.
