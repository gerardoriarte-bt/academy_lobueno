-- I11 (checker S5): el trigger de inmutabilidad dejaba pasar CUALQUIER DELETE disparado desde otro
-- trigger (pg_trigger_depth() > 1). Ahora el DELETE solo pasa si la persona YA NO existe en `users`
-- (cascada real de un DELETE sobre users); en cualquier otro caso, y siempre en UPDATE, se rechaza.
CREATE OR REPLACE FUNCTION "nivelacion_tomas_inmutable"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' AND NOT EXISTS (SELECT 1 FROM users WHERE id = OLD.user_id) THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'Las tomas de nivelación no se modifican ni se borran (I11)' USING ERRCODE = 'restrict_violation';
END;
$$;
