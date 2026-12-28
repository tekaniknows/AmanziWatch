


SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;


CREATE SCHEMA IF NOT EXISTS "private";


ALTER SCHEMA "private" OWNER TO "postgres";


CREATE SCHEMA IF NOT EXISTS "public";


ALTER SCHEMA "public" OWNER TO "pg_database_owner";


COMMENT ON SCHEMA "public" IS 'standard public schema';



CREATE OR REPLACE FUNCTION "private"."is_community_member"("p_community_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.community_members cm
        WHERE cm.community_id = p_community_id
          AND cm.user_id = (SELECT auth.uid())
    );
$$;


ALTER FUNCTION "private"."is_community_member"("p_community_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."acknowledge_alert"("p_alert_id" "uuid") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE
    v_user_id uuid := auth.uid();
    v_alert public.alerts%ROWTYPE;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required'
            USING ERRCODE = '42501';
    END IF;

    SELECT a.*
    INTO v_alert
    FROM public.alerts a
    JOIN public.tanks t
        ON t.id = a.tank_id
    WHERE a.id = p_alert_id
    AND EXISTS (
        SELECT 1
        FROM public.community_members cm
        WHERE cm.community_id = t.community_id
        AND cm.user_id = v_user_id
        AND cm.role IN ('admin', 'operator')
    )
    FOR UPDATE OF a;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Alert not found or access denied'
            USING ERRCODE = '42501';
    END IF;

    IF v_alert.status = 'resolved' THEN
        RAISE EXCEPTION 'Resolved alerts cannot be acknowledged'
            USING ERRCODE = '22023';
    END IF;

    IF v_alert.status = 'acknowledged' THEN
        RETURN jsonb_build_object(
            'success', true,
            'already_acknowledged', true,
            'alert_id', v_alert.id,
            'status', v_alert.status,
            'acknowledged_by', v_alert.acknowledged_by,
            'acknowledged_at', v_alert.acknowledged_at
        );
    END IF;

    UPDATE public.alerts
    SET
        status = 'acknowledged',
        acknowledged_by = v_user_id,
        acknowledged_at = now()
    WHERE id = p_alert_id
    RETURNING * INTO v_alert;

    RETURN jsonb_build_object(
        'success', true,
        'already_acknowledged', false,
        'alert_id', v_alert.id,
        'status', v_alert.status,
        'acknowledged_by', v_alert.acknowledged_by,
        'acknowledged_at', v_alert.acknowledged_at
    );
END;
$$;


ALTER FUNCTION "public"."acknowledge_alert"("p_alert_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."authenticate_sensor"("p_token_hash" "text") RETURNS "uuid"
    LANGUAGE "sql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
    SELECT s.id
    FROM private.sensor_credentials sc
    JOIN public.sensors s
        ON s.id = sc.sensor_id
    WHERE sc.token_hash = p_token_hash
      AND sc.is_enabled = TRUE
      AND s.is_active = TRUE;
$$;


ALTER FUNCTION "public"."authenticate_sensor"("p_token_hash" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."handle_new_user"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
BEGIN
    INSERT INTO public.profiles (id, full_name)
    VALUES (
        NEW.id,
        COALESCE(
            NULLIF(TRIM(NEW.raw_user_meta_data ->> 'full_name'), ''),
            'AmanziWatch User'
        )
    )
    ON CONFLICT (id) DO NOTHING;

    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."handle_new_user"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."ingest_sensor_reading"("p_token_hash" "text", "p_water_level_percent" numeric) RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE
    v_sensor_id UUID;
    v_recorded_at TIMESTAMPTZ := NOW();
BEGIN
    -- Authenticate the sensor
    v_sensor_id := public.authenticate_sensor(p_token_hash);

    IF v_sensor_id IS NULL THEN
        RAISE EXCEPTION 'Invalid sensor credentials'
            USING ERRCODE = '28000';
    END IF;

    -- Validate the water level
    IF p_water_level_percent IS NULL
       OR p_water_level_percent < 0
       OR p_water_level_percent > 100 THEN
        RAISE EXCEPTION 'Water level must be between 0 and 100'
            USING ERRCODE = '22023';
    END IF;

    -- Store the reading
    INSERT INTO public.sensor_readings (
        sensor_id,
        water_level_percent,
        recorded_at,
        received_at
    )
    VALUES (
        v_sensor_id,
        p_water_level_percent,
        v_recorded_at,
        v_recorded_at
    );

    -- Update sensor activity
    UPDATE public.sensors
    SET last_seen_at = v_recorded_at
    WHERE id = v_sensor_id;

    RETURN jsonb_build_object(
        'success', true,
        'sensor_id', v_sensor_id,
        'water_level_percent', p_water_level_percent,
        'recorded_at', v_recorded_at
    );
END;
$$;


ALTER FUNCTION "public"."ingest_sensor_reading"("p_token_hash" "text", "p_water_level_percent" numeric) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."record_refill"("p_tank_id" "uuid", "p_previous_level_percent" numeric, "p_new_level_percent" numeric, "p_notes" "text" DEFAULT NULL::"text") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE
    v_user_id uuid := auth.uid();
    v_tank public.tanks%ROWTYPE;
    v_refill public.refill_events%ROWTYPE;
    v_litres numeric;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required'
            USING ERRCODE = '42501';
    END IF;

    SELECT t.*
    INTO v_tank
    FROM public.tanks t
    WHERE t.id = p_tank_id
    AND EXISTS (
        SELECT 1
        FROM public.community_members cm
        WHERE cm.community_id = t.community_id
        AND cm.user_id = v_user_id
        AND cm.role IN ('admin', 'operator')
    );

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Tank not found or access denied'
            USING ERRCODE = '42501';
    END IF;

    IF p_previous_level_percent IS NULL
       OR p_new_level_percent IS NULL
       OR p_previous_level_percent < 0
       OR p_previous_level_percent > 100
       OR p_new_level_percent < 0
       OR p_new_level_percent > 100
    THEN
        RAISE EXCEPTION 'Water levels must be between 0 and 100'
            USING ERRCODE = '22023';
    END IF;

    IF p_new_level_percent <= p_previous_level_percent THEN
        RAISE EXCEPTION 'New water level must exceed previous level'
            USING ERRCODE = '22023';
    END IF;

    IF char_length(p_notes) > 500 THEN
        RAISE EXCEPTION 'Notes cannot exceed 500 characters'
            USING ERRCODE = '22023';
    END IF;

    v_litres := round(
        v_tank.capacity_litres *
        (
            p_new_level_percent -
            p_previous_level_percent
        ) / 100,
        2
    );

    IF v_litres IS NULL OR v_litres <= 0 THEN
        RAISE EXCEPTION 'Invalid refill quantity'
            USING ERRCODE = '22023';
    END IF;

    INSERT INTO public.refill_events (
        tank_id,
        previous_level_percent,
        new_level_percent,
        estimated_litres_added,
        detection_method,
        recorded_by,
        refilled_at,
        notes
    )
    VALUES (
        p_tank_id,
        p_previous_level_percent,
        p_new_level_percent,
        v_litres,
        'manual',
        v_user_id,
        now(),
        NULLIF(btrim(p_notes), '')
    )
    RETURNING * INTO v_refill;

    RETURN jsonb_build_object(
        'success', true,
        'id', v_refill.id,
        'tank_id', v_refill.tank_id,
        'tank_name', v_tank.name,
        'previous_level_percent',
            v_refill.previous_level_percent,
        'new_level_percent',
            v_refill.new_level_percent,
        'estimated_litres_added',
            v_refill.estimated_litres_added,
        'detection_method',
            v_refill.detection_method,
        'recorded_by', v_refill.recorded_by,
        'refilled_at', v_refill.refilled_at,
        'created_at', v_refill.created_at,
        'notes', v_refill.notes
    );
END;
$$;


ALTER FUNCTION "public"."record_refill"("p_tank_id" "uuid", "p_previous_level_percent" numeric, "p_new_level_percent" numeric, "p_notes" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."rls_auto_enable"() RETURNS "event_trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog', 'pg_temp'
    AS $$
DECLARE
  cmd record;
BEGIN
  FOR cmd IN
    SELECT *
    FROM pg_event_trigger_ddl_commands()
    WHERE command_tag IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      AND object_type IN ('table','partitioned table')
  LOOP
     IF cmd.schema_name IS NOT NULL AND cmd.schema_name IN ('public') AND cmd.schema_name NOT IN ('pg_catalog','information_schema') AND cmd.schema_name NOT LIKE 'pg_toast%' AND cmd.schema_name NOT LIKE 'pg_temp%' THEN
      BEGIN
        EXECUTE format('alter table if exists %s enable row level security', cmd.object_identity);
        RAISE LOG 'rls_auto_enable: enabled RLS on %', cmd.object_identity;
      EXCEPTION
        WHEN OTHERS THEN
          RAISE LOG 'rls_auto_enable: failed to enable RLS on %', cmd.object_identity;
          RAISE;
      END;
     ELSE
        RAISE LOG 'rls_auto_enable: skip % (either system schema or not in enforced list: %.)', cmd.object_identity, cmd.schema_name;
     END IF;
  END LOOP;
END;
$$;


ALTER FUNCTION "public"."rls_auto_enable"() OWNER TO "postgres";

SET default_tablespace = '';

SET default_table_access_method = "heap";


CREATE TABLE IF NOT EXISTS "private"."sensor_credentials" (
    "sensor_id" "uuid" NOT NULL,
    "token_hash" "text" NOT NULL,
    "is_enabled" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "sensor_credentials_token_hash_check" CHECK (("length"("token_hash") = 64))
);


ALTER TABLE "private"."sensor_credentials" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."alerts" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "tank_id" "uuid" NOT NULL,
    "alert_type" "text" NOT NULL,
    "severity" "text" NOT NULL,
    "message" "text" NOT NULL,
    "status" "text" DEFAULT 'active'::"text" NOT NULL,
    "acknowledged_by" "uuid",
    "acknowledged_at" timestamp with time zone,
    "resolved_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "alerts_alert_type_check" CHECK (("alert_type" = ANY (ARRAY['low_water'::"text", 'predicted_shortage'::"text", 'critical_water'::"text", 'sensor_offline'::"text", 'potential_leak'::"text"]))),
    CONSTRAINT "alerts_severity_check" CHECK (("severity" = ANY (ARRAY['warning'::"text", 'critical'::"text"]))),
    CONSTRAINT "alerts_status_check" CHECK (("status" = ANY (ARRAY['active'::"text", 'acknowledged'::"text", 'resolved'::"text"])))
);


ALTER TABLE "public"."alerts" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."communities" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "province" "text",
    "location" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."communities" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."community_members" (
    "community_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "role" "text" DEFAULT 'viewer'::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "community_members_role_check" CHECK (("role" = ANY (ARRAY['admin'::"text", 'operator'::"text", 'viewer'::"text"])))
);


ALTER TABLE "public"."community_members" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."predictions" (
    "id" bigint NOT NULL,
    "tank_id" "uuid" NOT NULL,
    "water_level_percent" numeric NOT NULL,
    "remaining_litres" numeric NOT NULL,
    "consumption_litres_per_hour" numeric,
    "estimated_hours_remaining" numeric,
    "predicted_empty_at" timestamp with time zone,
    "model_version" "text" DEFAULT 'baseline-v1'::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "predictions_consumption_litres_per_hour_check" CHECK (("consumption_litres_per_hour" >= (0)::numeric)),
    CONSTRAINT "predictions_estimated_hours_remaining_check" CHECK (("estimated_hours_remaining" >= (0)::numeric)),
    CONSTRAINT "predictions_remaining_litres_check" CHECK (("remaining_litres" >= (0)::numeric)),
    CONSTRAINT "predictions_water_level_percent_check" CHECK ((("water_level_percent" >= (0)::numeric) AND ("water_level_percent" <= (100)::numeric)))
);


ALTER TABLE "public"."predictions" OWNER TO "postgres";


ALTER TABLE "public"."predictions" ALTER COLUMN "id" ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME "public"."predictions_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



CREATE TABLE IF NOT EXISTS "public"."profiles" (
    "id" "uuid" NOT NULL,
    "full_name" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."profiles" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."refill_events" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "tank_id" "uuid" NOT NULL,
    "previous_level_percent" numeric NOT NULL,
    "new_level_percent" numeric NOT NULL,
    "estimated_litres_added" numeric NOT NULL,
    "detection_method" "text" DEFAULT 'automatic'::"text" NOT NULL,
    "recorded_by" "uuid",
    "refilled_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "notes" "text",
    CONSTRAINT "refill_events_check" CHECK (("new_level_percent" > "previous_level_percent")),
    CONSTRAINT "refill_events_detection_method_check" CHECK (("detection_method" = ANY (ARRAY['automatic'::"text", 'manual'::"text"]))),
    CONSTRAINT "refill_events_estimated_litres_added_check" CHECK (("estimated_litres_added" > (0)::numeric)),
    CONSTRAINT "refill_events_new_level_percent_check" CHECK ((("new_level_percent" >= (0)::numeric) AND ("new_level_percent" <= (100)::numeric))),
    CONSTRAINT "refill_events_previous_level_percent_check" CHECK ((("previous_level_percent" >= (0)::numeric) AND ("previous_level_percent" <= (100)::numeric)))
);


ALTER TABLE "public"."refill_events" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."sensor_readings" (
    "id" bigint NOT NULL,
    "sensor_id" "uuid" NOT NULL,
    "water_level_percent" numeric NOT NULL,
    "recorded_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "received_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "sensor_readings_water_level_percent_check" CHECK ((("water_level_percent" >= (0)::numeric) AND ("water_level_percent" <= (100)::numeric)))
);


ALTER TABLE "public"."sensor_readings" OWNER TO "postgres";


ALTER TABLE "public"."sensor_readings" ALTER COLUMN "id" ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME "public"."sensor_readings_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



CREATE TABLE IF NOT EXISTS "public"."sensors" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "tank_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "sensor_type" "text" NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "last_seen_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "sensors_sensor_type_check" CHECK (("sensor_type" = ANY (ARRAY['simulated'::"text", 'ultrasonic'::"text"])))
);


ALTER TABLE "public"."sensors" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."tanks" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "community_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "capacity_litres" numeric NOT NULL,
    "location" "text",
    "low_level_threshold" numeric DEFAULT 20 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "tanks_capacity_litres_check" CHECK (("capacity_litres" > (0)::numeric)),
    CONSTRAINT "tanks_low_level_threshold_check" CHECK ((("low_level_threshold" >= (0)::numeric) AND ("low_level_threshold" <= (100)::numeric)))
);


ALTER TABLE "public"."tanks" OWNER TO "postgres";


ALTER TABLE ONLY "private"."sensor_credentials"
    ADD CONSTRAINT "sensor_credentials_pkey" PRIMARY KEY ("sensor_id");



ALTER TABLE ONLY "private"."sensor_credentials"
    ADD CONSTRAINT "sensor_credentials_token_hash_key" UNIQUE ("token_hash");



ALTER TABLE ONLY "public"."alerts"
    ADD CONSTRAINT "alerts_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."communities"
    ADD CONSTRAINT "communities_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."community_members"
    ADD CONSTRAINT "community_members_pkey" PRIMARY KEY ("community_id", "user_id");



ALTER TABLE ONLY "public"."predictions"
    ADD CONSTRAINT "predictions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."refill_events"
    ADD CONSTRAINT "refill_events_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."sensor_readings"
    ADD CONSTRAINT "sensor_readings_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."sensors"
    ADD CONSTRAINT "sensors_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."tanks"
    ADD CONSTRAINT "tanks_pkey" PRIMARY KEY ("id");



CREATE UNIQUE INDEX "alerts_unique_open_type" ON "public"."alerts" USING "btree" ("tank_id", "alert_type") WHERE ("status" = ANY (ARRAY['active'::"text", 'acknowledged'::"text"]));



CREATE INDEX "idx_alerts_tank_history" ON "public"."alerts" USING "btree" ("tank_id", "created_at" DESC);



CREATE INDEX "idx_members_user" ON "public"."community_members" USING "btree" ("user_id");



CREATE INDEX "idx_predictions_tank_history" ON "public"."predictions" USING "btree" ("tank_id", "created_at" DESC);



CREATE INDEX "idx_refills_tank_history" ON "public"."refill_events" USING "btree" ("tank_id", "refilled_at" DESC);



CREATE INDEX "idx_sensor_readings_history" ON "public"."sensor_readings" USING "btree" ("sensor_id", "recorded_at" DESC);



CREATE INDEX "idx_sensors_tank" ON "public"."sensors" USING "btree" ("tank_id");



CREATE INDEX "idx_tanks_community" ON "public"."tanks" USING "btree" ("community_id");



CREATE UNIQUE INDEX "idx_unique_unresolved_alert" ON "public"."alerts" USING "btree" ("tank_id", "alert_type") WHERE ("status" = ANY (ARRAY['active'::"text", 'acknowledged'::"text"]));



CREATE INDEX "refill_events_tank_history_idx" ON "public"."refill_events" USING "btree" ("tank_id", "refilled_at" DESC);



ALTER TABLE ONLY "private"."sensor_credentials"
    ADD CONSTRAINT "sensor_credentials_sensor_id_fkey" FOREIGN KEY ("sensor_id") REFERENCES "public"."sensors"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."alerts"
    ADD CONSTRAINT "alerts_acknowledged_by_fkey" FOREIGN KEY ("acknowledged_by") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."alerts"
    ADD CONSTRAINT "alerts_tank_id_fkey" FOREIGN KEY ("tank_id") REFERENCES "public"."tanks"("id");



ALTER TABLE ONLY "public"."community_members"
    ADD CONSTRAINT "community_members_community_id_fkey" FOREIGN KEY ("community_id") REFERENCES "public"."communities"("id");



ALTER TABLE ONLY "public"."community_members"
    ADD CONSTRAINT "community_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."predictions"
    ADD CONSTRAINT "predictions_tank_id_fkey" FOREIGN KEY ("tank_id") REFERENCES "public"."tanks"("id");



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_id_fkey" FOREIGN KEY ("id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."refill_events"
    ADD CONSTRAINT "refill_events_recorded_by_fkey" FOREIGN KEY ("recorded_by") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."refill_events"
    ADD CONSTRAINT "refill_events_tank_id_fkey" FOREIGN KEY ("tank_id") REFERENCES "public"."tanks"("id");



ALTER TABLE ONLY "public"."sensor_readings"
    ADD CONSTRAINT "sensor_readings_sensor_id_fkey" FOREIGN KEY ("sensor_id") REFERENCES "public"."sensors"("id");



ALTER TABLE ONLY "public"."sensors"
    ADD CONSTRAINT "sensors_tank_id_fkey" FOREIGN KEY ("tank_id") REFERENCES "public"."tanks"("id");



ALTER TABLE ONLY "public"."tanks"
    ADD CONSTRAINT "tanks_community_id_fkey" FOREIGN KEY ("community_id") REFERENCES "public"."communities"("id");



ALTER TABLE "private"."sensor_credentials" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "Members can view community alerts" ON "public"."alerts" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."tanks" "t"
  WHERE (("t"."id" = "alerts"."tank_id") AND "private"."is_community_member"("t"."community_id")))));



CREATE POLICY "Members can view community predictions" ON "public"."predictions" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."tanks" "t"
  WHERE (("t"."id" = "predictions"."tank_id") AND "private"."is_community_member"("t"."community_id")))));



CREATE POLICY "Members can view community readings" ON "public"."sensor_readings" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM ("public"."sensors" "s"
     JOIN "public"."tanks" "t" ON (("t"."id" = "s"."tank_id")))
  WHERE (("s"."id" = "sensor_readings"."sensor_id") AND "private"."is_community_member"("t"."community_id")))));



CREATE POLICY "Members can view community refills" ON "public"."refill_events" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."tanks" "t"
  WHERE (("t"."id" = "refill_events"."tank_id") AND "private"."is_community_member"("t"."community_id")))));



CREATE POLICY "Members can view community sensors" ON "public"."sensors" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."tanks" "t"
  WHERE (("t"."id" = "sensors"."tank_id") AND "private"."is_community_member"("t"."community_id")))));



CREATE POLICY "Members can view community tanks" ON "public"."tanks" FOR SELECT TO "authenticated" USING ("private"."is_community_member"("community_id"));



CREATE POLICY "Members can view their communities" ON "public"."communities" FOR SELECT TO "authenticated" USING ("private"."is_community_member"("id"));



CREATE POLICY "Users can read their own profile" ON "public"."profiles" FOR SELECT TO "authenticated" USING (("id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "Users can update their own profile" ON "public"."profiles" FOR UPDATE TO "authenticated" USING (("id" = ( SELECT "auth"."uid"() AS "uid"))) WITH CHECK (("id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "Users can view their own memberships" ON "public"."community_members" FOR SELECT TO "authenticated" USING (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



ALTER TABLE "public"."alerts" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."communities" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."community_members" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."predictions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."profiles" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."refill_events" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."sensor_readings" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."sensors" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."tanks" ENABLE ROW LEVEL SECURITY;


GRANT USAGE ON SCHEMA "private" TO "authenticated";



GRANT USAGE ON SCHEMA "public" TO "postgres";
GRANT USAGE ON SCHEMA "public" TO "anon";
GRANT USAGE ON SCHEMA "public" TO "authenticated";
GRANT USAGE ON SCHEMA "public" TO "service_role";



REVOKE ALL ON FUNCTION "private"."is_community_member"("p_community_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "private"."is_community_member"("p_community_id" "uuid") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."acknowledge_alert"("p_alert_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."acknowledge_alert"("p_alert_id" "uuid") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."authenticate_sensor"("p_token_hash" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."authenticate_sensor"("p_token_hash" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."handle_new_user"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."ingest_sensor_reading"("p_token_hash" "text", "p_water_level_percent" numeric) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."ingest_sensor_reading"("p_token_hash" "text", "p_water_level_percent" numeric) TO "service_role";



REVOKE ALL ON FUNCTION "public"."record_refill"("p_tank_id" "uuid", "p_previous_level_percent" numeric, "p_new_level_percent" numeric, "p_notes" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."record_refill"("p_tank_id" "uuid", "p_previous_level_percent" numeric, "p_new_level_percent" numeric, "p_notes" "text") TO "authenticated";



GRANT SELECT,INSERT,REFERENCES,TRIGGER,TRUNCATE,MAINTAIN,UPDATE ON TABLE "public"."alerts" TO "service_role";
GRANT SELECT ON TABLE "public"."alerts" TO "authenticated";



GRANT SELECT,REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE "public"."communities" TO "service_role";
GRANT SELECT ON TABLE "public"."communities" TO "authenticated";



GRANT REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE "public"."community_members" TO "service_role";
GRANT SELECT ON TABLE "public"."community_members" TO "authenticated";



GRANT SELECT,INSERT,REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE "public"."predictions" TO "service_role";
GRANT SELECT ON TABLE "public"."predictions" TO "authenticated";



GRANT REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE "public"."profiles" TO "service_role";
GRANT SELECT ON TABLE "public"."profiles" TO "authenticated";



GRANT UPDATE("full_name") ON TABLE "public"."profiles" TO "authenticated";



GRANT REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE "public"."refill_events" TO "service_role";
GRANT SELECT ON TABLE "public"."refill_events" TO "authenticated";



GRANT SELECT,REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE "public"."sensor_readings" TO "service_role";
GRANT SELECT ON TABLE "public"."sensor_readings" TO "authenticated";



GRANT SELECT,REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE "public"."sensors" TO "service_role";
GRANT SELECT ON TABLE "public"."sensors" TO "authenticated";



GRANT SELECT,REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE "public"."tanks" TO "service_role";
GRANT SELECT ON TABLE "public"."tanks" TO "authenticated";



ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "postgres";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "postgres";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLES TO "service_role";







