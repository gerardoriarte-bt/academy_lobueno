CREATE TYPE "public"."estado_entrega" AS ENUM('enviada', 'aprobada', 'ajuste_pedido');--> statement-breakpoint
CREATE TYPE "public"."tipo_entrega" AS ENUM('imagen', 'link', 'texto');--> statement-breakpoint
CREATE TABLE "desbloqueos_manuales" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"reto_slug" text NOT NULL,
	"admin_id" text,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "desbloqueos_user_reto_unique" UNIQUE("user_id","reto_slug")
);
--> statement-breakpoint
CREATE TABLE "entregas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"reto_slug" text NOT NULL,
	"reto_version" integer,
	"tipo" "tipo_entrega" NOT NULL,
	"contenido" text NOT NULL,
	"estado" "estado_entrega" DEFAULT 'enviada' NOT NULL,
	"entrega_anterior_id" uuid,
	"intento" uuid NOT NULL,
	"creada_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "entregas_intento_unique" UNIQUE("intento")
);
--> statement-breakpoint
CREATE TABLE "me_trabe" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"reto_slug" text NOT NULL,
	"paso_id" text NOT NULL,
	"motivo" text NOT NULL,
	"texto" text,
	"intento" uuid NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "me_trabe_intento_unique" UNIQUE("intento"),
	CONSTRAINT "me_trabe_motivo_valido" CHECK ("me_trabe"."motivo" in ('no-encuentro-boton', 'aparece-error', 'no-entiendo', 'otro'))
);
--> statement-breakpoint
CREATE TABLE "progreso_pasos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"reto_slug" text NOT NULL,
	"paso_id" text NOT NULL,
	"completado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "progreso_pasos_user_reto_paso_unique" UNIQUE("user_id","reto_slug","paso_id")
);
--> statement-breakpoint
ALTER TABLE "desbloqueos_manuales" ADD CONSTRAINT "desbloqueos_manuales_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "desbloqueos_manuales" ADD CONSTRAINT "desbloqueos_manuales_admin_id_users_id_fk" FOREIGN KEY ("admin_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entregas" ADD CONSTRAINT "entregas_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entregas" ADD CONSTRAINT "entregas_entrega_anterior_id_entregas_id_fk" FOREIGN KEY ("entrega_anterior_id") REFERENCES "public"."entregas"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "me_trabe" ADD CONSTRAINT "me_trabe_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "progreso_pasos" ADD CONSTRAINT "progreso_pasos_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "entregas_user_reto_idx" ON "entregas" USING btree ("user_id","reto_slug");--> statement-breakpoint
CREATE UNIQUE INDEX "entregas_una_enviada_por_reto" ON "entregas" USING btree ("user_id","reto_slug") WHERE "entregas"."estado" = 'enviada';--> statement-breakpoint
CREATE INDEX "me_trabe_creado_idx" ON "me_trabe" USING btree ("creado_en");