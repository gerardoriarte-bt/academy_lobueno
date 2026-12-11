/**
 * pnpm content:check
 *
 * 1. Valida frontmatter, cuerpo MDX, glosario, rutas, atajos y `plan.yml` (I8). Avisa si una idea del plan ya es reto.
 * 2. Verifica que los enlaces internos existan (I9).
 * 3. Verifica los enlaces externos con lychee (Docker, versión fija).
 *
 * Flags: `--solo-internos` o `CONTENT_CHECK_EXTERNAL=0` saltan el paso 3 (build y sin red).
 * El build corre solo 1 y 2 (E5): los externos se revisan en una corrida aparte, programada.
 * Sale con código 1 si algo falla.
 */
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { cargarContenido, formatearAvisos, formatearErrores } from "../lib/content/cargar.ts";

const LYCHEE_IMAGE = "lycheeverse/lychee:0.24.2";
/** Sitios que existen pero lychee no puede verificar (falso positivo conocido). */
const EXCLUIR = [
  // gemini.google.com responde con «HTTP/2 protocol error» a lychee 0.24.2 aunque la página abre bien.
  "^https://gemini\\.google\\.com",
  // funcionpublica.gov.co abre bien (HTTP 200), pero lychee no confía en la autoridad que firmó su certificado (UnknownIssuer).
  "^https://www\\.funcionpublica\\.gov\\.co",
];

const soloInternos =
  process.argv.includes("--solo-internos") || process.env.CONTENT_CHECK_EXTERNAL === "0";

const r = cargarContenido();
const pendientes = r.retos.filter((x) => x.verificado === "pendiente").length;
console.log(
  `Contenido: ${r.retos.length} retos válidos (${pendientes} pendientes de verificar), ${r.atajos.length} atajos, ` +
    `${r.rutas.length} rutas, ${Object.keys(r.glosario).length} términos de glosario. ` +
    `Plan: ${r.plan.ideas.length} ideas, ${r.plan.rutasPlaneadas.length} rutas planeadas.`,
);
// Los avisos no frenan: media que falta en un reto pendiente, `verificado` de hace más de 120 días, duración larga.
if (r.avisos.length > 0) {
  console.warn(`\n${r.avisos.length} aviso(s) (no frenan):\n${formatearAvisos(r.avisos)}\n`);
}

if (r.errores.length > 0) {
  console.error(`\n${r.errores.length} error(es) en el contenido:\n${formatearErrores(r.errores)}`);
  process.exit(1);
}

if (soloInternos) {
  console.log("Enlaces externos: omitidos (--solo-internos / CONTENT_CHECK_EXTERNAL=0).");
  console.log("OK");
  process.exit(0);
}

const urls = [...new Set(r.enlacesExternos.map((e) => e.url))].sort();
if (urls.length === 0) {
  console.log("Enlaces externos: ninguno.");
  console.log("OK");
  process.exit(0);
}

console.log(`Enlaces externos: ${urls.length} con lychee (${LYCHEE_IMAGE})…`);
const tmp = mkdtempSync(path.join(tmpdir(), "content-check-"));
try {
  writeFileSync(path.join(tmp, "urls.txt"), urls.join("\n") + "\n");
  const lychee = spawnSync(
    "docker",
    [
      "run", "--rm", "-v", `${tmp}:/in:ro`, LYCHEE_IMAGE,
      "--no-progress", "--max-retries", "2", "--timeout", "20",
      ...EXCLUIR.flatMap((e) => ["--exclude", e]),
      "/in/urls.txt",
    ],
    { stdio: "inherit" },
  );
  if (lychee.error) {
    console.error(
      `\nNo se pudo correr Docker (${lychee.error.message}). Sin red o sin Docker usa CONTENT_CHECK_EXTERNAL=0.`,
    );
    process.exit(1);
  }
  if (lychee.status !== 0) {
    console.error("\nHay enlaces externos rotos (I9). Archivos que los usan:");
    for (const e of r.enlacesExternos) console.error(`  - ${e.archivo}: ${e.url}`);
    process.exit(1);
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
console.log("OK");
