CREATE TABLE "excursion_alarms" (
	"id" text PRIMARY KEY,
	"reference_code" text NOT NULL,
	"reporter_name" text NOT NULL,
	"reporter_email" text NOT NULL,
	"reporter_phone" text,
	"unit_code" text NOT NULL,
	"resolved_unit_id" text,
	"bay_location" text,
	"severity" text NOT NULL,
	"summary" text NOT NULL,
	"status" text DEFAULT 'new' NOT NULL,
	"triaged_by_user_id" text,
	"triaged_at" timestamp,
	"dismiss_reason" text,
	"converted_ticket_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "excursion_alarms_severity_check" CHECK ("severity" in ('advisory', 'critical')),
	CONSTRAINT "excursion_alarms_status_check" CHECK ("status" in ('new', 'converted', 'dismissed')),
	CONSTRAINT "excursion_alarms_critical_contact_check" CHECK ("severity" <> 'critical' OR ("reporter_phone" IS NOT NULL AND length(trim("reporter_phone")) > 0 AND "bay_location" IS NOT NULL AND length(trim("bay_location")) > 0))
);
--> statement-breakpoint
CREATE TABLE "inspections" (
	"id" text PRIMARY KEY,
	"unit_id" text NOT NULL,
	"inspector_user_id" text NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"checklist_notes" text,
	"status" text DEFAULT 'scheduled' NOT NULL,
	"created_by_user_id" text,
	"updated_by_user_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "inspections_status_check" CHECK ("status" in ('scheduled', 'completed', 'cancelled')),
	CONSTRAINT "inspections_window_order_check" CHECK ("ends_at" > "starts_at")
);
--> statement-breakpoint
CREATE TABLE "maintenance_ticket_lines" (
	"id" text PRIMARY KEY,
	"ticket_id" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"description" text NOT NULL,
	"quantity" integer NOT NULL,
	"unit_price_cents" integer NOT NULL,
	"line_total_cents" bigint NOT NULL,
	"created_by_user_id" text,
	"updated_by_user_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "maintenance_ticket_lines_quantity_check" CHECK ("quantity" > 0),
	CONSTRAINT "maintenance_ticket_lines_unit_price_cents_check" CHECK ("unit_price_cents" >= 0),
	CONSTRAINT "maintenance_ticket_lines_line_total_cents_check" CHECK ("line_total_cents" = "quantity"::bigint * "unit_price_cents"::bigint)
);
--> statement-breakpoint
CREATE TABLE "maintenance_tickets" (
	"id" text PRIMARY KEY,
	"ticket_number" text NOT NULL,
	"unit_id" text NOT NULL,
	"title" text NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"notes" text,
	"total_cost_cents" bigint DEFAULT 0 NOT NULL,
	"source_alarm_id" text,
	"closed_at" timestamp,
	"created_by_user_id" text,
	"updated_by_user_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "maintenance_tickets_status_check" CHECK ("status" in ('draft', 'open', 'completed', 'cancelled')),
	CONSTRAINT "maintenance_tickets_total_cost_cents_check" CHECK ("total_cost_cents" >= 0)
);
--> statement-breakpoint
CREATE TABLE "refrigeration_units" (
	"id" text PRIMARY KEY,
	"code" text NOT NULL,
	"model_name" text NOT NULL,
	"storage_zone_id" text,
	"next_calibration_due_date" date NOT NULL,
	"sensor_tags" text[] DEFAULT '{}'::text[] NOT NULL,
	"spec_summary" text,
	"status" text DEFAULT 'online' NOT NULL,
	"created_by_user_id" text,
	"updated_by_user_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "refrigeration_units_status_check" CHECK ("status" in ('online', 'in_service', 'retired'))
);
--> statement-breakpoint
CREATE TABLE "storage_zones" (
	"id" text PRIMARY KEY,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"parent_zone_id" text,
	"pallet_capacity" integer NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_by_user_id" text,
	"updated_by_user_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "storage_zones_pallet_capacity_check" CHECK ("pallet_capacity" >= 0),
	CONSTRAINT "storage_zones_not_self_parent_check" CHECK ("parent_zone_id" IS NULL OR "parent_zone_id" <> "id")
);
--> statement-breakpoint
CREATE TABLE "temperature_readings" (
	"id" text PRIMARY KEY,
	"unit_id" text NOT NULL,
	"sequence_number" integer NOT NULL,
	"temperature_c" numeric(6,2) NOT NULL,
	"is_excursion" boolean NOT NULL,
	"notes" text,
	"recorded_at" timestamp DEFAULT now() NOT NULL,
	"voided_at" timestamp,
	"voided_by_user_id" text,
	"void_reason" text,
	"created_by_user_id" text,
	"updated_by_user_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "temperature_readings_sequence_number_check" CHECK ("sequence_number" >= 1),
	CONSTRAINT "temperature_readings_void_consistency_check" CHECK (("voided_at" IS NULL AND "voided_by_user_id" IS NULL AND "void_reason" IS NULL) OR ("voided_at" IS NOT NULL AND "void_reason" IS NOT NULL AND length(trim("void_reason")) > 0))
);
--> statement-breakpoint
CREATE UNIQUE INDEX "excursion_alarms_reference_code_unique" ON "excursion_alarms" ("reference_code");--> statement-breakpoint
CREATE INDEX "excursion_alarms_resolved_unit_id_idx" ON "excursion_alarms" ("resolved_unit_id");--> statement-breakpoint
CREATE INDEX "excursion_alarms_severity_idx" ON "excursion_alarms" ("severity");--> statement-breakpoint
CREATE INDEX "excursion_alarms_status_idx" ON "excursion_alarms" ("status");--> statement-breakpoint
CREATE INDEX "inspections_unit_id_idx" ON "inspections" ("unit_id");--> statement-breakpoint
CREATE INDEX "inspections_inspector_user_id_idx" ON "inspections" ("inspector_user_id");--> statement-breakpoint
CREATE INDEX "inspections_starts_at_idx" ON "inspections" ("starts_at");--> statement-breakpoint
CREATE INDEX "inspections_status_idx" ON "inspections" ("status");--> statement-breakpoint
CREATE INDEX "inspections_unit_window_scheduled_idx" ON "inspections" ("unit_id","starts_at","ends_at") WHERE "status" = 'scheduled';--> statement-breakpoint
CREATE INDEX "inspections_inspector_window_scheduled_idx" ON "inspections" ("inspector_user_id","starts_at","ends_at") WHERE "status" = 'scheduled';--> statement-breakpoint
CREATE INDEX "maintenance_ticket_lines_ticket_id_idx" ON "maintenance_ticket_lines" ("ticket_id");--> statement-breakpoint
CREATE UNIQUE INDEX "maintenance_tickets_ticket_number_unique" ON "maintenance_tickets" ("ticket_number");--> statement-breakpoint
CREATE INDEX "maintenance_tickets_unit_id_idx" ON "maintenance_tickets" ("unit_id");--> statement-breakpoint
CREATE INDEX "maintenance_tickets_status_idx" ON "maintenance_tickets" ("status");--> statement-breakpoint
CREATE INDEX "maintenance_tickets_unit_status_idx" ON "maintenance_tickets" ("unit_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "maintenance_tickets_source_alarm_id_unique" ON "maintenance_tickets" ("source_alarm_id") WHERE "source_alarm_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "refrigeration_units_code_unique" ON "refrigeration_units" ("code");--> statement-breakpoint
CREATE INDEX "refrigeration_units_storage_zone_id_idx" ON "refrigeration_units" ("storage_zone_id");--> statement-breakpoint
CREATE INDEX "refrigeration_units_next_calibration_due_date_idx" ON "refrigeration_units" ("next_calibration_due_date");--> statement-breakpoint
CREATE INDEX "refrigeration_units_status_idx" ON "refrigeration_units" ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "storage_zones_code_unique" ON "storage_zones" ("code");--> statement-breakpoint
CREATE INDEX "storage_zones_parent_zone_id_idx" ON "storage_zones" ("parent_zone_id");--> statement-breakpoint
CREATE INDEX "temperature_readings_unit_id_idx" ON "temperature_readings" ("unit_id");--> statement-breakpoint
CREATE UNIQUE INDEX "temperature_readings_unit_sequence_unique" ON "temperature_readings" ("unit_id","sequence_number");--> statement-breakpoint
ALTER TABLE "excursion_alarms" ADD CONSTRAINT "excursion_alarms_resolved_unit_id_refrigeration_units_id_fkey" FOREIGN KEY ("resolved_unit_id") REFERENCES "refrigeration_units"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "excursion_alarms" ADD CONSTRAINT "excursion_alarms_triaged_by_user_id_users_id_fkey" FOREIGN KEY ("triaged_by_user_id") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "excursion_alarms" ADD CONSTRAINT "excursion_alarms_URxW4Tt0Ilrb_fkey" FOREIGN KEY ("converted_ticket_id") REFERENCES "maintenance_tickets"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "inspections" ADD CONSTRAINT "inspections_unit_id_refrigeration_units_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "refrigeration_units"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "inspections" ADD CONSTRAINT "inspections_inspector_user_id_users_id_fkey" FOREIGN KEY ("inspector_user_id") REFERENCES "users"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "inspections" ADD CONSTRAINT "inspections_created_by_user_id_users_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "inspections" ADD CONSTRAINT "inspections_updated_by_user_id_users_id_fkey" FOREIGN KEY ("updated_by_user_id") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "maintenance_ticket_lines" ADD CONSTRAINT "maintenance_ticket_lines_ticket_id_maintenance_tickets_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "maintenance_tickets"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "maintenance_ticket_lines" ADD CONSTRAINT "maintenance_ticket_lines_created_by_user_id_users_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "maintenance_ticket_lines" ADD CONSTRAINT "maintenance_ticket_lines_updated_by_user_id_users_id_fkey" FOREIGN KEY ("updated_by_user_id") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "maintenance_tickets" ADD CONSTRAINT "maintenance_tickets_unit_id_refrigeration_units_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "refrigeration_units"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "maintenance_tickets" ADD CONSTRAINT "maintenance_tickets_source_alarm_id_excursion_alarms_id_fkey" FOREIGN KEY ("source_alarm_id") REFERENCES "excursion_alarms"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "maintenance_tickets" ADD CONSTRAINT "maintenance_tickets_created_by_user_id_users_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "maintenance_tickets" ADD CONSTRAINT "maintenance_tickets_updated_by_user_id_users_id_fkey" FOREIGN KEY ("updated_by_user_id") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "refrigeration_units" ADD CONSTRAINT "refrigeration_units_storage_zone_id_storage_zones_id_fkey" FOREIGN KEY ("storage_zone_id") REFERENCES "storage_zones"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "refrigeration_units" ADD CONSTRAINT "refrigeration_units_created_by_user_id_users_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "refrigeration_units" ADD CONSTRAINT "refrigeration_units_updated_by_user_id_users_id_fkey" FOREIGN KEY ("updated_by_user_id") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "storage_zones" ADD CONSTRAINT "storage_zones_parent_zone_id_storage_zones_id_fkey" FOREIGN KEY ("parent_zone_id") REFERENCES "storage_zones"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "storage_zones" ADD CONSTRAINT "storage_zones_created_by_user_id_users_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "storage_zones" ADD CONSTRAINT "storage_zones_updated_by_user_id_users_id_fkey" FOREIGN KEY ("updated_by_user_id") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "temperature_readings" ADD CONSTRAINT "temperature_readings_unit_id_refrigeration_units_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "refrigeration_units"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "temperature_readings" ADD CONSTRAINT "temperature_readings_voided_by_user_id_users_id_fkey" FOREIGN KEY ("voided_by_user_id") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "temperature_readings" ADD CONSTRAINT "temperature_readings_created_by_user_id_users_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "temperature_readings" ADD CONSTRAINT "temperature_readings_updated_by_user_id_users_id_fkey" FOREIGN KEY ("updated_by_user_id") REFERENCES "users"("id");