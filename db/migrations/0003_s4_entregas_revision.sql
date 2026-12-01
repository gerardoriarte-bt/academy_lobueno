ALTER TABLE "entregas" ADD COLUMN "comentario" text;--> statement-breakpoint
ALTER TABLE "entregas" ADD COLUMN "revisada_en" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "entregas" ADD COLUMN "revisada_por" text;--> statement-breakpoint
ALTER TABLE "entregas" ADD CONSTRAINT "entregas_revisada_por_users_id_fk" FOREIGN KEY ("revisada_por") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "entregas_estado_creada_idx" ON "entregas" USING btree ("estado","creada_en");--> statement-breakpoint
ALTER TABLE "entregas" ADD CONSTRAINT "entregas_ajuste_con_comentario" CHECK ("entregas"."estado" <> 'ajuste_pedido' or ("entregas"."comentario" is not null and btrim("entregas"."comentario") <> ''));--> statement-breakpoint
ALTER TABLE "entregas" ADD CONSTRAINT "entregas_revision_coherente" CHECK (("entregas"."estado" = 'enviada') = ("entregas"."revisada_en" is null));