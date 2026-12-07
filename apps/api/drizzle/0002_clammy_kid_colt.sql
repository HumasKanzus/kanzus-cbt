CREATE TABLE "academic_classes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"unit_id" uuid NOT NULL,
	"year_id" uuid NOT NULL,
	"grade" varchar(32) NOT NULL,
	"name" varchar(64) NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "class_scope" UNIQUE("id","year_id","unit_id"),
	CONSTRAINT "class_name" UNIQUE("unit_id","year_id","name")
);
--> statement-breakpoint
CREATE TABLE "academic_years" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"unit_id" uuid NOT NULL,
	"name" varchar(160) NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	"active" boolean DEFAULT false NOT NULL,
	CONSTRAINT "academic_year_scope" UNIQUE("id","unit_id"),
	CONSTRAINT "academic_year_name" UNIQUE("unit_id","name"),
	CONSTRAINT "academic_year_dates" CHECK ("academic_years"."start_date" <= "academic_years"."end_date")
);
--> statement-breakpoint
CREATE TABLE "academic_placements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"unit_id" uuid NOT NULL,
	"year_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"class_id" uuid NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ended_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "academic_semesters" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"unit_id" uuid NOT NULL,
	"year_id" uuid NOT NULL,
	"name" varchar(6) NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	"active" boolean DEFAULT false NOT NULL,
	CONSTRAINT "semester_scope" UNIQUE("id","year_id","unit_id"),
	CONSTRAINT "semester_name" UNIQUE("year_id","name"),
	CONSTRAINT "semester_dates" CHECK ("academic_semesters"."start_date" <= "academic_semesters"."end_date"),
	CONSTRAINT "semester_kind" CHECK ("academic_semesters"."name" in ('GANJIL','GENAP'))
);
--> statement-breakpoint
CREATE TABLE "academic_subjects" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"unit_id" uuid NOT NULL,
	"code" varchar(32) NOT NULL,
	"name" varchar(160) NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "subject_scope" UNIQUE("id","unit_id"),
	CONSTRAINT "subject_code" UNIQUE("unit_id","code")
);
--> statement-breakpoint
CREATE TABLE "academic_assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"unit_id" uuid NOT NULL,
	"year_id" uuid NOT NULL,
	"semester_id" uuid NOT NULL,
	"class_id" uuid NOT NULL,
	"subject_id" uuid NOT NULL,
	"teacher_id" uuid NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "assignment_unique" UNIQUE("teacher_id","semester_id","class_id","subject_id")
);
--> statement-breakpoint
ALTER TABLE "academic_classes" ADD CONSTRAINT "academic_classes_year_id_unit_id_academic_years_id_unit_id_fk" FOREIGN KEY ("year_id","unit_id") REFERENCES "public"."academic_years"("id","unit_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "academic_years" ADD CONSTRAINT "academic_years_unit_id_education_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."education_units"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "academic_placements" ADD CONSTRAINT "academic_placements_user_id_unit_id_auth_memberships_user_id_unit_id_fk" FOREIGN KEY ("user_id","unit_id") REFERENCES "public"."auth_memberships"("user_id","unit_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "academic_placements" ADD CONSTRAINT "academic_placements_class_id_year_id_unit_id_academic_classes_id_year_id_unit_id_fk" FOREIGN KEY ("class_id","year_id","unit_id") REFERENCES "public"."academic_classes"("id","year_id","unit_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "academic_semesters" ADD CONSTRAINT "academic_semesters_year_id_unit_id_academic_years_id_unit_id_fk" FOREIGN KEY ("year_id","unit_id") REFERENCES "public"."academic_years"("id","unit_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "academic_subjects" ADD CONSTRAINT "academic_subjects_unit_id_education_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."education_units"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "academic_assignments" ADD CONSTRAINT "academic_assignments_teacher_id_unit_id_auth_memberships_user_id_unit_id_fk" FOREIGN KEY ("teacher_id","unit_id") REFERENCES "public"."auth_memberships"("user_id","unit_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "academic_assignments" ADD CONSTRAINT "academic_assignments_class_id_year_id_unit_id_academic_classes_id_year_id_unit_id_fk" FOREIGN KEY ("class_id","year_id","unit_id") REFERENCES "public"."academic_classes"("id","year_id","unit_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "academic_assignments" ADD CONSTRAINT "academic_assignments_semester_id_year_id_unit_id_academic_semesters_id_year_id_unit_id_fk" FOREIGN KEY ("semester_id","year_id","unit_id") REFERENCES "public"."academic_semesters"("id","year_id","unit_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "academic_assignments" ADD CONSTRAINT "academic_assignments_subject_id_unit_id_academic_subjects_id_unit_id_fk" FOREIGN KEY ("subject_id","unit_id") REFERENCES "public"."academic_subjects"("id","unit_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "academic_year_active" ON "academic_years" USING btree ("unit_id") WHERE "academic_years"."active";--> statement-breakpoint
CREATE UNIQUE INDEX "placement_current" ON "academic_placements" USING btree ("user_id","unit_id","year_id") WHERE "academic_placements"."active";--> statement-breakpoint
CREATE INDEX "placement_class" ON "academic_placements" USING btree ("class_id");--> statement-breakpoint
CREATE UNIQUE INDEX "semester_active" ON "academic_semesters" USING btree ("unit_id") WHERE "academic_semesters"."active";--> statement-breakpoint
CREATE INDEX "assignment_teacher" ON "academic_assignments" USING btree ("teacher_id","unit_id");