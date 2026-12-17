CREATE TABLE "departments" (
	"id" text PRIMARY KEY,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"cost_center" text NOT NULL,
	"annual_budget_cents" integer NOT NULL,
	"manager_user_id" text,
	"active" boolean DEFAULT true NOT NULL,
	"created_by_user_id" text,
	"updated_by_user_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "departments_annual_budget_cents_check" CHECK ("annual_budget_cents" >= 0)
);
--> statement-breakpoint
CREATE TABLE "purchase_request_lines" (
	"id" text PRIMARY KEY,
	"request_id" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"description" text NOT NULL,
	"quantity" integer NOT NULL,
	"unit_price_cents" integer NOT NULL,
	"line_total_cents" integer NOT NULL,
	"created_by_user_id" text,
	"updated_by_user_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "purchase_request_lines_quantity_check" CHECK ("quantity" >= 1),
	CONSTRAINT "purchase_request_lines_unit_price_cents_check" CHECK ("unit_price_cents" >= 0),
	CONSTRAINT "purchase_request_lines_line_total_cents_check" CHECK ("line_total_cents" = "quantity" * "unit_price_cents")
);
--> statement-breakpoint
CREATE TABLE "purchase_requests" (
	"id" text PRIMARY KEY,
	"request_number" text NOT NULL,
	"department_id" text NOT NULL,
	"vendor_id" text NOT NULL,
	"requester_user_id" text NOT NULL,
	"title" text NOT NULL,
	"justification" text,
	"needed_by_date" date NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"total_amount_cents" integer DEFAULT 0 NOT NULL,
	"approved_by_user_id" text,
	"approved_at" timestamp,
	"decision_note" text,
	"created_by_user_id" text,
	"updated_by_user_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "purchase_requests_status_check" CHECK ("status" in ('draft', 'submitted', 'approved', 'rejected', 'billed')),
	CONSTRAINT "purchase_requests_total_amount_cents_check" CHECK ("total_amount_cents" >= 0)
);
--> statement-breakpoint
CREATE TABLE "vendor_bills" (
	"id" text PRIMARY KEY,
	"bill_number" text NOT NULL,
	"vendor_id" text NOT NULL,
	"department_id" text NOT NULL,
	"source_request_id" text,
	"invoice_date" date NOT NULL,
	"due_date" date NOT NULL,
	"amount_cents" integer NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"posted_at" timestamp,
	"paid_at" timestamp,
	"notes" text,
	"created_by_user_id" text,
	"updated_by_user_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "vendor_bills_status_check" CHECK ("status" in ('draft', 'posted', 'paid')),
	CONSTRAINT "vendor_bills_amount_cents_check" CHECK ("amount_cents" >= 0),
	CONSTRAINT "vendor_bills_due_date_check" CHECK ("due_date" >= "invoice_date")
);
--> statement-breakpoint
CREATE TABLE "vendors" (
	"id" text PRIMARY KEY,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"category" text NOT NULL,
	"payment_terms_days" integer DEFAULT 30 NOT NULL,
	"contact_name" text NOT NULL,
	"contact_email" text NOT NULL,
	"tax_id" text,
	"active" boolean DEFAULT true NOT NULL,
	"created_by_user_id" text,
	"updated_by_user_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "vendors_category_check" CHECK ("category" in ('software', 'hardware', 'services', 'facilities', 'logistics')),
	CONSTRAINT "vendors_payment_terms_days_check" CHECK ("payment_terms_days" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX "departments_code_unique" ON "departments" ("code");--> statement-breakpoint
CREATE INDEX "departments_manager_user_id_idx" ON "departments" ("manager_user_id");--> statement-breakpoint
CREATE INDEX "departments_active_idx" ON "departments" ("active");--> statement-breakpoint
CREATE INDEX "purchase_request_lines_request_id_idx" ON "purchase_request_lines" ("request_id");--> statement-breakpoint
CREATE UNIQUE INDEX "purchase_requests_request_number_unique" ON "purchase_requests" ("request_number");--> statement-breakpoint
CREATE INDEX "purchase_requests_department_id_idx" ON "purchase_requests" ("department_id");--> statement-breakpoint
CREATE INDEX "purchase_requests_vendor_id_idx" ON "purchase_requests" ("vendor_id");--> statement-breakpoint
CREATE INDEX "purchase_requests_requester_user_id_idx" ON "purchase_requests" ("requester_user_id");--> statement-breakpoint
CREATE INDEX "purchase_requests_status_idx" ON "purchase_requests" ("status");--> statement-breakpoint
CREATE INDEX "purchase_requests_department_status_idx" ON "purchase_requests" ("department_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "vendor_bills_bill_number_unique" ON "vendor_bills" ("bill_number");--> statement-breakpoint
CREATE UNIQUE INDEX "vendor_bills_source_request_id_unique" ON "vendor_bills" ("source_request_id") WHERE "source_request_id" is not null;--> statement-breakpoint
CREATE INDEX "vendor_bills_vendor_id_idx" ON "vendor_bills" ("vendor_id");--> statement-breakpoint
CREATE INDEX "vendor_bills_department_id_idx" ON "vendor_bills" ("department_id");--> statement-breakpoint
CREATE INDEX "vendor_bills_status_idx" ON "vendor_bills" ("status");--> statement-breakpoint
CREATE INDEX "vendor_bills_invoice_date_idx" ON "vendor_bills" ("invoice_date");--> statement-breakpoint
CREATE INDEX "vendor_bills_department_status_idx" ON "vendor_bills" ("department_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "vendors_code_unique" ON "vendors" ("code");--> statement-breakpoint
CREATE INDEX "vendors_category_idx" ON "vendors" ("category");--> statement-breakpoint
CREATE INDEX "vendors_active_idx" ON "vendors" ("active");--> statement-breakpoint
ALTER TABLE "departments" ADD CONSTRAINT "departments_manager_user_id_users_id_fkey" FOREIGN KEY ("manager_user_id") REFERENCES "users"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "departments" ADD CONSTRAINT "departments_created_by_user_id_users_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "departments" ADD CONSTRAINT "departments_updated_by_user_id_users_id_fkey" FOREIGN KEY ("updated_by_user_id") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "purchase_request_lines" ADD CONSTRAINT "purchase_request_lines_request_id_purchase_requests_id_fkey" FOREIGN KEY ("request_id") REFERENCES "purchase_requests"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "purchase_request_lines" ADD CONSTRAINT "purchase_request_lines_created_by_user_id_users_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "purchase_request_lines" ADD CONSTRAINT "purchase_request_lines_updated_by_user_id_users_id_fkey" FOREIGN KEY ("updated_by_user_id") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "purchase_requests" ADD CONSTRAINT "purchase_requests_department_id_departments_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "purchase_requests" ADD CONSTRAINT "purchase_requests_vendor_id_vendors_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "purchase_requests" ADD CONSTRAINT "purchase_requests_requester_user_id_users_id_fkey" FOREIGN KEY ("requester_user_id") REFERENCES "users"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "purchase_requests" ADD CONSTRAINT "purchase_requests_approved_by_user_id_users_id_fkey" FOREIGN KEY ("approved_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "purchase_requests" ADD CONSTRAINT "purchase_requests_created_by_user_id_users_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "purchase_requests" ADD CONSTRAINT "purchase_requests_updated_by_user_id_users_id_fkey" FOREIGN KEY ("updated_by_user_id") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "vendor_bills" ADD CONSTRAINT "vendor_bills_vendor_id_vendors_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "vendor_bills" ADD CONSTRAINT "vendor_bills_department_id_departments_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "vendor_bills" ADD CONSTRAINT "vendor_bills_source_request_id_purchase_requests_id_fkey" FOREIGN KEY ("source_request_id") REFERENCES "purchase_requests"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "vendor_bills" ADD CONSTRAINT "vendor_bills_created_by_user_id_users_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "vendor_bills" ADD CONSTRAINT "vendor_bills_updated_by_user_id_users_id_fkey" FOREIGN KEY ("updated_by_user_id") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "vendors" ADD CONSTRAINT "vendors_created_by_user_id_users_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "vendors" ADD CONSTRAINT "vendors_updated_by_user_id_users_id_fkey" FOREIGN KEY ("updated_by_user_id") REFERENCES "users"("id");