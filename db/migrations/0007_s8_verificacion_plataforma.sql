CREATE TABLE "revision_items_reto" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reto_slug" text NOT NULL,
	"clave" text NOT NULL,
	"estado" text NOT NULL,
	"nota" text,
	"admin_id" text,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "revision_items_reto_clave_unique" UNIQUE("reto_slug","clave"),
	CONSTRAINT "revision_items_reto_estado" CHECK ("revision_items_reto"."estado" in ('funciona', 'problema'))
);
--> statement-breakpoint
CREATE TABLE "verificaciones_retos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reto_slug" text NOT NULL,
	"reto_version" integer NOT NULL,
	"accion" text NOT NULL,
	"admin_id" text,
	"nota" text,
	"creado_en" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	CONSTRAINT "verificaciones_retos_accion" CHECK ("verificaciones_retos"."accion" in ('verificar', 'retirar'))
);
--> statement-breakpoint
ALTER TABLE "revision_items_reto" ADD CONSTRAINT "revision_items_reto_admin_id_users_id_fk" FOREIGN KEY ("admin_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verificaciones_retos" ADD CONSTRAINT "verificaciones_retos_admin_id_users_id_fk" FOREIGN KEY ("admin_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "verificaciones_retos_slug_idx" ON "verificaciones_retos" USING btree ("reto_slug","creado_en");
