import postgres from "postgres";
import { opcionesDeConexion, urlDeBase } from "../db/conexion.ts";
import {
  DEMO_PARTICIPANTES,
  DEMO_SUPERADMIN,
  ENTREGAS_DEMO,
  ME_TRABE_DEMO,
  PROGRESO_DEMO,
  RETOS_DEMO,
} from "../db/demo-datos.ts";

/**
 * Datos FICTICIOS para la demo (`pnpm db:seed:demo`, o `node scripts/seed-demo.ts` en la imagen).
 * SOLO con MODO_DEMO=1 (se niega si no). Idempotente: correrlo dos veces deja lo mismo. Escribe SQL
 * directo (sin importar `lib/`) para poder correr en la imagen mínima; los eventos llevan las mismas
 * claves de idempotencia estables (`demo:...`), así el panel se recalcula igual que con datos reales.
 * Las versiones del cuestionario y del scoring van fijas aquí: un test (tests/unit/demo.test.ts) falla
 * si cambian o si las respuestas dejan de ser válidas.
 */
if (process.env.MODO_DEMO !== "1") {
  console.error("seed:demo solo corre con MODO_DEMO=1: son datos ficticios y no van en producción.");
  process.exit(1);
}
const url = urlDeBase();
if (!url) {
  console.error("Falta DATABASE_URL (o DB_HOST, DB_USER, DB_PASSWORD y DB_NAME).");
  process.exit(1);
}

const CUESTIONARIO_VERSION = "3";
const SCORING_VERSION = "2";

const sql = postgres(url, { max: 1, ...opcionesDeConexion(url) });
const ahora = Date.now();
const haceDias = (d: number, h = 0) => new Date(ahora - d * 86_400_000 - h * 3_600_000);

try {
  await sql.begin(async (tx) => {
    // Allowlist + usuarios (el rol de `users` es un reflejo de la allowlist).
    const personas = [
      { ...DEMO_SUPERADMIN, rol: "superadmin", area: null as string | null },
      ...DEMO_PARTICIPANTES.map((p) => ({ email: p.email, nombre: p.nombre, rol: "participante", area: p.area })),
    ];
    const ids = new Map<string, string>();
    for (const p of personas) {
      await tx`insert into allowlist (email, rol, activo) values (${p.email}, ${p.rol}::rol, true)
               on conflict (email) do update set rol = excluded.rol, activo = true, actualizado_en = now()`;
      const [u] = await tx<{ id: string }[]>`
        insert into users (id, name, email, email_verified, rol, area)
        values (${crypto.randomUUID()}, ${p.nombre}, ${p.email}, now(), ${p.rol}::rol, ${p.area})
        on conflict (email) do update set name = excluded.name, rol = excluded.rol
        returning id`;
      ids.set(p.email, u.id);
    }
    const admin = ids.get(DEMO_SUPERADMIN.email)!;
    const uid = (email: string) => ids.get(email)!;
    const evento = async (
      tipo: string,
      userId: string,
      clave: string,
      cuando: Date,
      extra: { retoId?: string; retoVersion?: number; pasoId?: string; props?: Record<string, unknown> } = {},
    ) => {
      await tx`insert into events (tipo, user_id, reto_id, reto_version, paso_id, props, created_at, idempotency_key)
               values (${tipo}, ${userId}, ${extra.retoId ?? null}, ${extra.retoVersion ?? null}, ${extra.pasoId ?? null},
                       ${tx.json((extra.props ?? {}) as never)}, ${cuando}, ${`demo:${clave}`})
               on conflict (idempotency_key) do nothing`;
    };

    // Evaluación inicial (toma 1, inmutable: si ya existe no se toca).
    let i = 0;
    for (const p of DEMO_PARTICIPANTES) {
      const userId = uid(p.email);
      const cuando = haceDias(14 - i++);
      await tx`insert into nivelacion_tomas (user_id, toma, respuestas, cuestionario_version, scoring_version, nivel, uso, criterio, area, creada_en)
               values (${userId}, 1, ${tx.json(p.respuestas as never)}, ${CUESTIONARIO_VERSION}, ${SCORING_VERSION}, ${p.nivel}, ${p.uso}, ${p.criterio}, ${p.area}, ${cuando})
               on conflict (user_id, toma) do nothing`;
      await evento("login", userId, `login:${userId}`, cuando);
      await evento("nivelacion_completada", userId, `nivelacion:${userId}`, cuando, {
        props: { toma: 1, nivel: p.nivel, uso: p.uso, criterio: p.criterio },
      });
    }

    // Progreso por paso.
    let n = 0;
    for (const { persona, reto, pasos } of PROGRESO_DEMO) {
      const userId = uid(persona);
      const r = RETOS_DEMO[reto];
      for (const pasoId of pasos) {
        const cuando = haceDias(10 - (n % 8), n % 5);
        n++;
        await tx`insert into progreso_pasos (user_id, reto_slug, paso_id, completado_en) values (${userId}, ${r.slug}, ${pasoId}, ${cuando})
                 on conflict (user_id, reto_slug, paso_id) do nothing`;
        await evento("paso_completado", userId, `paso:${userId}:${r.slug}:${pasoId}`, cuando, {
          retoId: r.id,
          retoVersion: r.version,
          pasoId,
        });
      }
    }

    // Entregas y revisiones (texto o link; sin imágenes).
    let k = 0;
    for (const e of ENTREGAS_DEMO) {
      const userId = uid(e.persona);
      const r = RETOS_DEMO[e.reto];
      const intento = `00000000-0000-4000-8000-${String(100 + k++).padStart(12, "0")}`;
      const creada = haceDias(6 - (k % 4), 2);
      const revisada = e.estado === "enviada" ? null : haceDias(3 - (k % 3));
      const [fila] = await tx<{ id: string }[]>`
        insert into entregas (user_id, reto_slug, reto_version, tipo, contenido, estado, comentario, revisada_en, revisada_por, intento, creada_en)
        values (${userId}, ${r.slug}, ${r.version}, ${e.tipo}::tipo_entrega, ${e.contenido}, ${e.estado}::estado_entrega, ${e.comentario ?? null},
                ${revisada}, ${revisada ? admin : null}, ${intento}, ${creada})
        on conflict (intento) do nothing
        returning id`;
      await evento("entrega_enviada", userId, `entrega:${intento}`, creada, {
        retoId: r.id,
        retoVersion: r.version,
        props: { tipo: e.tipo },
      });
      if (fila && revisada) {
        await evento("entrega_revisada", userId, `revision:${intento}`, revisada, {
          retoId: r.id,
          retoVersion: r.version,
          props: { resultado: e.estado, admin_id: admin, entrega_id: fila.id },
        });
      }
    }

    // «Me trabé».
    let m = 0;
    for (const t of ME_TRABE_DEMO) {
      const userId = uid(t.persona);
      const r = RETOS_DEMO[t.reto];
      const intento = `00000000-0000-4000-8000-${String(200 + m++).padStart(12, "0")}`;
      const cuando = haceDias(2, m);
      await tx`insert into me_trabe (user_id, reto_slug, paso_id, motivo, texto, intento, creado_en)
               values (${userId}, ${r.slug}, ${t.pasoId}, ${t.motivo}, ${t.texto}, ${intento}, ${cuando})
               on conflict (intento) do nothing`;
      await evento("me_trabe", userId, `me_trabe:${intento}`, cuando, {
        retoId: r.id,
        retoVersion: r.version,
        pasoId: t.pasoId,
        props: { motivo: t.motivo, texto: t.texto },
      });
    }
  });
  console.log(`Demo lista: ${DEMO_PARTICIPANTES.length} participantes ficticios + ${DEMO_SUPERADMIN.email}.`);
} catch (e) {
  console.error("El seed demo falló:", e instanceof Error ? e.message : e);
  process.exitCode = 1;
} finally {
  await sql.end({ timeout: 5 });
}
