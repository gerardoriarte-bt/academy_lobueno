CREATE TABLE "avisos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tipo" text NOT NULL,
	"titulo" text NOT NULL,
	"texto" text NOT NULL,
	"reto_slug" text,
	"area" text,
	"clave_auto" text,
	"creado_por" text,
	"creado_en" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	"archivado_en" timestamp with time zone,
	CONSTRAINT "avisos_clave_auto_unique" UNIQUE("clave_auto"),
	CONSTRAINT "avisos_tipo_valido" CHECK ("avisos"."tipo" in ('manual', 'reto_nuevo', 'reto_actualizado')),
	CONSTRAINT "avisos_auto_con_clave" CHECK (("avisos"."tipo" = 'manual') = ("avisos"."clave_auto" is null))
);
--> statement-breakpoint
CREATE TABLE "avisos_lecturas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"aviso_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"leido_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "avisos_lecturas_aviso_user_unique" UNIQUE("aviso_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "avisos" ADD CONSTRAINT "avisos_creado_por_users_id_fk" FOREIGN KEY ("creado_por") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "avisos_lecturas" ADD CONSTRAINT "avisos_lecturas_aviso_id_avisos_id_fk" FOREIGN KEY ("aviso_id") REFERENCES "public"."avisos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "avisos_lecturas" ADD CONSTRAINT "avisos_lecturas_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "avisos_creado_idx" ON "avisos" USING btree ("creado_en");