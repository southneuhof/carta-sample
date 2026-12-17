CREATE TABLE "cohorts" (
	"id" text PRIMARY KEY,
	"code" text NOT NULL,
	"course_id" text NOT NULL,
	"instructor_user_id" text NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	"schedule_summary" text NOT NULL,
	"capacity" integer NOT NULL,
	"registration_open" boolean DEFAULT true NOT NULL,
	"status" text DEFAULT 'planned' NOT NULL,
	"created_by_user_id" text,
	"updated_by_user_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "cohorts_status_check" CHECK ("status" in ('planned', 'open', 'in_progress', 'completed')),
	CONSTRAINT "cohorts_capacity_check" CHECK ("capacity" >= 1),
	CONSTRAINT "cohorts_date_order_check" CHECK ("end_date" >= "start_date")
);
--> statement-breakpoint
CREATE TABLE "courses" (
	"id" text PRIMARY KEY,
	"code" text NOT NULL,
	"title" text NOT NULL,
	"category" text NOT NULL,
	"level" text NOT NULL,
	"tuition_cents" integer NOT NULL,
	"duration_weeks" integer NOT NULL,
	"tags" text[] DEFAULT '{}'::text[] NOT NULL,
	"cover_tone" text DEFAULT 'indigo' NOT NULL,
	"summary" text NOT NULL,
	"published" boolean DEFAULT false NOT NULL,
	"created_by_user_id" text,
	"updated_by_user_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "courses_category_check" CHECK ("category" in ('design', 'engineering', 'craft', 'leadership')),
	CONSTRAINT "courses_level_check" CHECK ("level" in ('beginner', 'intermediate', 'advanced')),
	CONSTRAINT "courses_cover_tone_check" CHECK ("cover_tone" in ('plum', 'terracotta', 'sage', 'indigo', 'amber')),
	CONSTRAINT "courses_tuition_cents_check" CHECK ("tuition_cents" >= 0),
	CONSTRAINT "courses_duration_weeks_check" CHECK ("duration_weeks" >= 1)
);
--> statement-breakpoint
CREATE TABLE "syllabus_modules" (
	"id" text PRIMARY KEY,
	"course_id" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"title" text NOT NULL,
	"duration_minutes" integer NOT NULL,
	"summary" text,
	"created_by_user_id" text,
	"updated_by_user_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "syllabus_modules_sort_order_check" CHECK ("sort_order" >= 0),
	CONSTRAINT "syllabus_modules_duration_minutes_check" CHECK ("duration_minutes" >= 15)
);
--> statement-breakpoint
CREATE TABLE "enrollments" (
	"id" text PRIMARY KEY,
	"reference_code" text NOT NULL,
	"cohort_id" text NOT NULL,
	"student_name" text NOT NULL,
	"student_email" text NOT NULL,
	"student_phone" text,
	"experience_level" text NOT NULL,
	"scholarship_note" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"attendance_percent" integer DEFAULT 0 NOT NULL,
	"review_notes" text,
	"reviewed_by_user_id" text,
	"reviewed_at" timestamp,
	"created_by_user_id" text,
	"updated_by_user_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "enrollments_experience_level_check" CHECK ("experience_level" in ('beginner', 'intermediate', 'advanced')),
	CONSTRAINT "enrollments_status_check" CHECK ("status" in ('pending', 'confirmed', 'waitlisted', 'completed', 'withdrawn')),
	CONSTRAINT "enrollments_attendance_percent_check" CHECK ("attendance_percent" >= 0 and "attendance_percent" <= 100)
);
--> statement-breakpoint
CREATE TABLE "cohort_sessions" (
	"id" text PRIMARY KEY,
	"cohort_id" text NOT NULL,
	"session_date" date NOT NULL,
	"start_time" text NOT NULL,
	"end_time" text NOT NULL,
	"topic" text NOT NULL,
	"room" text NOT NULL,
	"status" text DEFAULT 'scheduled' NOT NULL,
	"created_by_user_id" text,
	"updated_by_user_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "cohort_sessions_status_check" CHECK ("status" in ('scheduled', 'completed', 'cancelled')),
	CONSTRAINT "cohort_sessions_time_order_check" CHECK ("end_time" > "start_time")
);
--> statement-breakpoint
CREATE UNIQUE INDEX "cohorts_code_unique" ON "cohorts" ("code");--> statement-breakpoint
CREATE INDEX "cohorts_course_id_idx" ON "cohorts" ("course_id");--> statement-breakpoint
CREATE INDEX "cohorts_instructor_user_id_idx" ON "cohorts" ("instructor_user_id");--> statement-breakpoint
CREATE INDEX "cohorts_status_idx" ON "cohorts" ("status");--> statement-breakpoint
CREATE INDEX "cohorts_start_date_idx" ON "cohorts" ("start_date");--> statement-breakpoint
CREATE UNIQUE INDEX "courses_code_unique" ON "courses" ("code");--> statement-breakpoint
CREATE INDEX "courses_category_idx" ON "courses" ("category");--> statement-breakpoint
CREATE INDEX "courses_level_idx" ON "courses" ("level");--> statement-breakpoint
CREATE INDEX "courses_published_idx" ON "courses" ("published");--> statement-breakpoint
CREATE INDEX "syllabus_modules_course_id_idx" ON "syllabus_modules" ("course_id");--> statement-breakpoint
CREATE INDEX "syllabus_modules_course_sort_idx" ON "syllabus_modules" ("course_id","sort_order");--> statement-breakpoint
CREATE UNIQUE INDEX "enrollments_reference_code_unique" ON "enrollments" ("reference_code");--> statement-breakpoint
CREATE INDEX "enrollments_cohort_id_idx" ON "enrollments" ("cohort_id");--> statement-breakpoint
CREATE INDEX "enrollments_status_idx" ON "enrollments" ("status");--> statement-breakpoint
CREATE INDEX "enrollments_cohort_status_idx" ON "enrollments" ("cohort_id","status");--> statement-breakpoint
CREATE INDEX "enrollments_experience_level_idx" ON "enrollments" ("experience_level");--> statement-breakpoint
CREATE INDEX "cohort_sessions_cohort_id_idx" ON "cohort_sessions" ("cohort_id");--> statement-breakpoint
CREATE INDEX "cohort_sessions_session_date_idx" ON "cohort_sessions" ("session_date");--> statement-breakpoint
CREATE INDEX "cohort_sessions_status_idx" ON "cohort_sessions" ("status");--> statement-breakpoint
ALTER TABLE "cohorts" ADD CONSTRAINT "cohorts_course_id_courses_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "cohorts" ADD CONSTRAINT "cohorts_instructor_user_id_users_id_fkey" FOREIGN KEY ("instructor_user_id") REFERENCES "users"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "cohorts" ADD CONSTRAINT "cohorts_created_by_user_id_users_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "cohorts" ADD CONSTRAINT "cohorts_updated_by_user_id_users_id_fkey" FOREIGN KEY ("updated_by_user_id") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_created_by_user_id_users_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_updated_by_user_id_users_id_fkey" FOREIGN KEY ("updated_by_user_id") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "syllabus_modules" ADD CONSTRAINT "syllabus_modules_course_id_courses_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "syllabus_modules" ADD CONSTRAINT "syllabus_modules_created_by_user_id_users_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "syllabus_modules" ADD CONSTRAINT "syllabus_modules_updated_by_user_id_users_id_fkey" FOREIGN KEY ("updated_by_user_id") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "enrollments" ADD CONSTRAINT "enrollments_cohort_id_cohorts_id_fkey" FOREIGN KEY ("cohort_id") REFERENCES "cohorts"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "enrollments" ADD CONSTRAINT "enrollments_reviewed_by_user_id_users_id_fkey" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "enrollments" ADD CONSTRAINT "enrollments_created_by_user_id_users_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "enrollments" ADD CONSTRAINT "enrollments_updated_by_user_id_users_id_fkey" FOREIGN KEY ("updated_by_user_id") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "cohort_sessions" ADD CONSTRAINT "cohort_sessions_cohort_id_cohorts_id_fkey" FOREIGN KEY ("cohort_id") REFERENCES "cohorts"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "cohort_sessions" ADD CONSTRAINT "cohort_sessions_created_by_user_id_users_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "cohort_sessions" ADD CONSTRAINT "cohort_sessions_updated_by_user_id_users_id_fkey" FOREIGN KEY ("updated_by_user_id") REFERENCES "users"("id");