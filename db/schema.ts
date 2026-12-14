import {
  type AnyPgColumn,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { MOTIVOS_ME_TRABE } from "../lib/ayuda/motivos.ts";

export const rolEnum = pgEnum("rol", ["participante", "superadmin"]);

/**
 * Usuarios (tabla de Auth.js + campos de la academia).
 * Solo existe una fila cuando la persona YA estaba en la allowlist al iniciar sesión (I1).
 * El rol y el estado que mandan en cada request salen de `allowlist` (I22); `rol` aquí es un
 * reflejo que se actualiza en la misma transacción.
 */
export const users = pgTable("users", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  name: text("name"),
  email: text("email").notNull().unique(),
  emailVerified: timestamp("email_verified", { mode: "date", withTimezone: true }),
  image: text("image"),
  rol: rolEnum("rol").notNull().default("participante"),
  area: text("area"),
  // B9: lugar para la autorización de tratamiento de datos (Ley 1581), hoy sin usar.
  autorizacionVersion: text("autorizacion_version"),
  autorizacionFecha: timestamp("autorizacion_fecha", { mode: "date", withTimezone: true }),
  creadoEn: timestamp("creado_en", { mode: "date", withTimezone: true }).notNull().defaultNow(),
});

export const accounts = pgTable(
  "accounts",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    provider: text("provider").notNull(),
    providerAccountId: text("provider_account_id").notNull(),
    refresh_token: text("refresh_token"),
    access_token: text("access_token"),
    expires_at: integer("expires_at"),
    token_type: text("token_type"),
    scope: text("scope"),
    id_token: text("id_token"),
    session_state: text("session_state"),
  },
  (t) => [
    primaryKey({ columns: [t.provider, t.providerAccountId] }),
    // I24: como máximo una cuenta por proveedor para cada usuario.
    unique("accounts_user_id_provider_unique").on(t.userId, t.provider),
  ],
);

export const sessions = pgTable("sessions", {
  sessionToken: text("session_token").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expires: timestamp("expires", { mode: "date", withTimezone: true }).notNull(),
});

export const verificationTokens = pgTable(
  "verification_tokens",
  {
    identifier: text("identifier").notNull(),
    token: text("token").notNull(),
    expires: timestamp("expires", { mode: "date", withTimezone: true }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.identifier, t.token] })],
);

/** Allowlist por email, independiente del proveedor de login (D2). */
export const allowlist = pgTable(
  "allowlist",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // Siempre normalizado (trim + minúsculas): lo garantiza el CHECK.
    email: text("email").notNull().unique(),
    rol: rolEnum("rol").notNull().default("participante"),
    activo: boolean("activo").notNull().default(true),
    invitadoPor: text("invitado_por").references(() => users.id, { onDelete: "set null" }),
    creadoEn: timestamp("creado_en", { mode: "date", withTimezone: true }).notNull().defaultNow(),
    actualizadoEn: timestamp("actualizado_en", { mode: "date", withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [check("allowlist_email_normalizado", sql`${t.email} = lower(btrim(${t.email}))`)],
);

/** Eventos (I13, I17). `created_at` lo pone SIEMPRE el servidor de base de datos. */
export const events = pgTable(
  "events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tipo: text("tipo").notNull(),
    // Nulo solo en feedback anónimo.
    userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
    retoId: text("reto_id"),
    retoVersion: integer("reto_version"),
    pasoId: text("paso_id"),
    props: jsonb("props").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true })
      .notNull()
      .defaultNow(),
    idempotencyKey: text("idempotency_key").notNull().unique(),
  },
  (t) => [
    index("events_user_created_idx").on(t.userId, t.createdAt),
    index("events_tipo_created_idx").on(t.tipo, t.createdAt),
  ],
);

/**
 * Progreso por paso (S3). Anclado al id ESTABLE del paso, nunca a su posición (I6). El unique
 * `(user, reto, paso)` es lo que hace idempotente marcar (I5): dos requests dejan una fila.
 */
export const progresoPasos = pgTable(
  "progreso_pasos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    retoSlug: text("reto_slug").notNull(),
    pasoId: text("paso_id").notNull(),
    completadoEn: timestamp("completado_en", { mode: "date", withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [unique("progreso_pasos_user_reto_paso_unique").on(t.userId, t.retoSlug, t.pasoId)],
);

export const tipoEntregaEnum = pgEnum("tipo_entrega", ["imagen", "link", "texto"]);
export const estadoEntregaEnum = pgEnum("estado_entrega", ["enviada", "aprobada", "ajuste_pedido"]);

/**
 * Entregas (S3 + S4). Ciclo (I20): `enviada → aprobada | ajuste_pedido`, una sola vez por fila.
 * Un reenvío es una fila NUEVA con `entrega_anterior_id`; la original, su estado y el comentario
 * de Ger no se tocan. `imagen` guarda en `contenido` la CLAVE del objeto en el bucket privado
 * (nunca una URL: las URLs se firman al leer, I19).
 */
export const entregas = pgTable(
  "entregas",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    retoSlug: text("reto_slug").notNull(),
    retoVersion: integer("reto_version"),
    tipo: tipoEntregaEnum("tipo").notNull(),
    /** texto o link; para `imagen`, la clave del objeto en el bucket. */
    contenido: text("contenido").notNull(),
    estado: estadoEntregaEnum("estado").notNull().default("enviada"),
    /** Comentario de Ger al revisar (obligatorio al pedir un ajuste). Solo se escribe en la revisión. */
    comentario: text("comentario"),
    revisadaEn: timestamp("revisada_en", { mode: "date", withTimezone: true }),
    revisadaPor: text("revisada_por").references(() => users.id, { onDelete: "set null" }),
    /** Pregunta de impacto del reto (`entrega.pregunta`) y la respuesta de la persona, si la dio. */
    impactoPregunta: text("impacto_pregunta"),
    impactoRespuesta: text("impacto_respuesta"),
    entregaAnteriorId: uuid("entrega_anterior_id").references((): AnyPgColumn => entregas.id, {
      onDelete: "set null",
    }),
    /** UUID del intento del cliente: un reintento del mismo intento no crea otra fila (I5). */
    intento: uuid("intento").notNull().unique(),
    creadaEn: timestamp("creada_en", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("entregas_user_reto_idx").on(t.userId, t.retoSlug),
    index("entregas_estado_creada_idx").on(t.estado, t.creadaEn),
    // Pedir un ajuste sin decir qué ajustar no sirve: lo exige la base, no solo la interfaz.
    check(
      "entregas_ajuste_con_comentario",
      sql`${t.estado} <> 'ajuste_pedido' or (${t.comentario} is not null and btrim(${t.comentario}) <> '')`,
    ),
    // Una entrega sin revisar no tiene comentario ni revisor.
    check(
      "entregas_revision_coherente",
      sql`(${t.estado} = 'enviada') = (${t.revisadaEn} is null)`,
    ),
    // Una sola entrega pendiente por persona y reto: dos pestañas no duplican (I5).
    // No es un unique (user, reto): tras un ajuste se puede reenviar (I20).
    uniqueIndex("entregas_una_enviada_por_reto").on(t.userId, t.retoSlug).where(sql`${t.estado} = 'enviada'`),
  ],
);

/** Desbloqueo manual del superadmin (I7). Siempre acompañado del evento `desbloqueo_manual`. */
export const desbloqueosManuales = pgTable(
  "desbloqueos_manuales",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    retoSlug: text("reto_slug").notNull(),
    adminId: text("admin_id").references(() => users.id, { onDelete: "set null" }),
    creadoEn: timestamp("creado_en", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("desbloqueos_user_reto_unique").on(t.userId, t.retoSlug)],
);

/**
 * Verificaciones de retos hechas en la plataforma (D18, I28–I30). SOLO se insertan filas: nunca se edita
 * ni se borra una (I29). La vigente de un reto es la última acción; si es `verificar`, el reto se abre.
 */
export const verificacionesRetos = pgTable(
  "verificaciones_retos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    retoSlug: text("reto_slug").notNull(),
    /** Versión del reto en el MDX en el momento de la acción (I31). */
    retoVersion: integer("reto_version").notNull(),
    accion: text("accion").notNull(),
    adminId: text("admin_id").references(() => users.id, { onDelete: "set null" }),
    nota: text("nota"),
    // clock_timestamp (no now): dos acciones seguidas siempre quedan en orden, aunque sea en el mismo milisegundo.
    creadoEn: timestamp("creado_en", { mode: "date", withTimezone: true }).notNull().default(sql`clock_timestamp()`),
  },
  (t) => [
    check("verificaciones_retos_accion", sql`${t.accion} in ('verificar', 'retirar')`),
    index("verificaciones_retos_slug_idx").on(t.retoSlug, t.creadoEn),
  ],
);

/** Revisión de cada punto de «Qué verificar» (D18, I31). La clave sale del texto del punto: si cambia, queda sin revisar. */
export const revisionItemsReto = pgTable(
  "revision_items_reto",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    retoSlug: text("reto_slug").notNull(),
    clave: text("clave").notNull(),
    estado: text("estado").notNull(),
    nota: text("nota"),
    adminId: text("admin_id").references(() => users.id, { onDelete: "set null" }),
    actualizadoEn: timestamp("actualizado_en", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("revision_items_reto_clave_unique").on(t.retoSlug, t.clave),
    check("revision_items_reto_estado", sql`${t.estado} in ('funciona', 'problema')`),
  ],
);

/**
 * "Me trabé" (I21). Nunca anónimo: persona, reto y paso son NOT NULL en la base. Ger lo ve en
 * Admin · Personas.
 */
export const meTrabe = pgTable(
  "me_trabe",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    retoSlug: text("reto_slug").notNull(),
    pasoId: text("paso_id").notNull(),
    motivo: text("motivo").notNull(),
    texto: text("texto"),
    intento: uuid("intento").notNull().unique(),
    creadoEn: timestamp("creado_en", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check(
      "me_trabe_motivo_valido",
      sql`${t.motivo} in (${sql.raw(MOTIVOS_ME_TRABE.map((m) => `'${m}'`).join(", "))})`,
    ),
    index("me_trabe_creado_idx").on(t.creadoEn),
  ],
);

/**
 * Tomas de la nivelación (S5, I11, I18). Una fila por `(persona, toma)`; hoy solo existe la toma 1
 * (línea base). INMUTABLE: la base rechaza UPDATE y DELETE directos (trigger en la migración 0004),
 * así que ni un bug en la app puede pisar el «antes». Guarda las respuestas CRUDAS y las versiones
 * del cuestionario y del scoring: el nivel se puede recalcular y el Δ entre tomas se compara con
 * el mismo `scoring_version`. `nivel`, `uso` y `criterio` son una copia de comodidad.
 * Un borrador a medias NO es una toma: no se guarda nada hasta que se envía completa.
 */
export const nivelacionTomas = pgTable(
  "nivelacion_tomas",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    toma: integer("toma").notNull(),
    respuestas: jsonb("respuestas").$type<Record<string, string | string[] | Record<string, string>>>().notNull(),
    cuestionarioVersion: text("cuestionario_version").notNull(),
    scoringVersion: text("scoring_version").notNull(),
    nivel: integer("nivel").notNull(),
    uso: integer("uso").notNull(),
    criterio: integer("criterio").notNull(),
    /** Área de E1 (clave de `lib/content/taxonomia.ts`); nulo si respondió «Otra» (D8). */
    area: text("area"),
    creadaEn: timestamp("creada_en", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // Una sola fila por (persona, toma): dos pestañas o un doble clic dejan UNA toma (I11).
    unique("nivelacion_tomas_user_toma_unique").on(t.userId, t.toma),
    check("nivelacion_tomas_toma_valida", sql`${t.toma} between 1 and 3`),
    check("nivelacion_tomas_nivel_valido", sql`${t.nivel} between 1 and 3`),
  ],
);

/**
 * Camino elegido por persona y reto (D13, I26). Una fila por `(persona, reto)`: cambiar de camino
 * actualiza esta fila y NO toca `progreso_pasos`, así el progreso de los pasos comunes (y el de los
 * otros caminos) se conserva.
 */
export const caminosElegidos = pgTable(
  "caminos_elegidos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    retoSlug: text("reto_slug").notNull(),
    camino: text("camino").notNull(),
    actualizadoEn: timestamp("actualizado_en", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("caminos_elegidos_user_reto_unique").on(t.userId, t.retoSlug)],
);

/**
 * Retos que una persona YA tenía abiertos (D15, I27). Se guarda la primera vez que la regla de
 * desbloqueo lo abre; después, agregar o reordenar retos no lo vuelve a bloquear. Va con el evento
 * `reto_desbloqueado`.
 */
export const aperturasRetos = pgTable(
  "aperturas_retos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    retoSlug: text("reto_slug").notNull(),
    abiertoEn: timestamp("abierto_en", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("aperturas_retos_user_reto_unique").on(t.userId, t.retoSlug)],
);

/**
 * Avisos de la campana (D19, I32–I34). `manual` los escribe el superadmin; `reto_nuevo` y
 * `reto_actualizado` los genera la plataforma. `area` nulo = para todos. Archivado = deja de verse.
 * `clave_auto` (solo en los automáticos) es ÚNICA: es lo que garantiza un solo aviso por reto (y por
 * versión) aunque la detección corra muchas veces o en paralelo (I34).
 */
export const avisos = pgTable(
  "avisos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tipo: text("tipo").notNull(),
    titulo: text("titulo").notNull(),
    texto: text("texto").notNull(),
    retoSlug: text("reto_slug"),
    /** Clave de `lib/content/taxonomia.ts`; nulo = todos. */
    area: text("area"),
    claveAuto: text("clave_auto"),
    creadoPor: text("creado_por").references(() => users.id, { onDelete: "set null" }),
    creadoEn: timestamp("creado_en", { mode: "date", withTimezone: true }).notNull().default(sql`clock_timestamp()`),
    archivadoEn: timestamp("archivado_en", { mode: "date", withTimezone: true }),
  },
  (t) => [
    unique("avisos_clave_auto_unique").on(t.claveAuto),
    check("avisos_tipo_valido", sql`${t.tipo} in ('manual', 'reto_nuevo', 'reto_actualizado')`),
    check("avisos_auto_con_clave", sql`(${t.tipo} = 'manual') = (${t.claveAuto} is null)`),
    index("avisos_creado_idx").on(t.creadoEn),
  ],
);

/** Qué avisos leyó cada persona (I32): una fila por (aviso, persona); leer nunca afecta a las demás. */
export const avisosLecturas = pgTable(
  "avisos_lecturas",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    avisoId: uuid("aviso_id")
      .notNull()
      .references(() => avisos.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    leidoEn: timestamp("leido_en", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("avisos_lecturas_aviso_user_unique").on(t.avisoId, t.userId)],
);
