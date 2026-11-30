import {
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
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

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
