CREATE TABLE "nivelacion_tomas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"toma" integer NOT NULL,
	"respuestas" jsonb NOT NULL,
	"cuestionario_version" text NOT NULL,
	"scoring_version" text NOT NULL,
	"nivel" integer NOT NULL,
	"uso" integer NOT NULL,
	"criterio" integer NOT NULL,
	"area" text,
	"creada_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "nivelacion_tomas_user_toma_unique" UNIQUE("user_id","toma"),
	CONSTRAINT "nivelacion_tomas_toma_valida" CHECK ("nivelacion_tomas"."toma" between 1 and 3),
	CONSTRAINT "nivelacion_tomas_nivel_valido" CHECK ("nivelacion_tomas"."nivel" between 1 and 3)
);
--> statement-breakpoint
ALTER TABLE "nivelacion_tomas" ADD CONSTRAINT "nivelacion_tomas_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
-- I11: la toma 1 es inmutable. La defensa vive en la base: ni la app ni un script pueden pisar el «antes».
-- Un DELETE en cascada (al borrar la persona) sí pasa: pg_trigger_depth() > 1 lo distingue del DELETE directo.
CREATE FUNCTION "nivelacion_tomas_inmutable"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' AND pg_trigger_depth() > 1 THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'Las tomas de nivelación no se modifican ni se borran (I11)' USING ERRCODE = 'restrict_violation';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "nivelacion_tomas_inmutable" BEFORE UPDATE OR DELETE ON "nivelacion_tomas" FOR EACH ROW EXECUTE FUNCTION "nivelacion_tomas_inmutable"();
