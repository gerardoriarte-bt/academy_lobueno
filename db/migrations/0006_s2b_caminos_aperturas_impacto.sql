CREATE TABLE "aperturas_retos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"reto_slug" text NOT NULL,
	"abierto_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "aperturas_retos_user_reto_unique" UNIQUE("user_id","reto_slug")
);
--> statement-breakpoint
CREATE TABLE "caminos_elegidos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"reto_slug" text NOT NULL,
	"camino" text NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "caminos_elegidos_user_reto_unique" UNIQUE("user_id","reto_slug")
);
--> statement-breakpoint
ALTER TABLE "entregas" ADD COLUMN "impacto_pregunta" text;--> statement-breakpoint
ALTER TABLE "entregas" ADD COLUMN "impacto_respuesta" text;--> statement-breakpoint
ALTER TABLE "aperturas_retos" ADD CONSTRAINT "aperturas_retos_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "caminos_elegidos" ADD CONSTRAINT "caminos_elegidos_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;