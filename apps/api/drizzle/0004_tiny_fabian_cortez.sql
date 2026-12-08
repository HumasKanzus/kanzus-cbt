CREATE TABLE "bank_reuse_scopes" (
	"bank_id" uuid NOT NULL,
	"class_id" uuid NOT NULL,
	"year_id" uuid NOT NULL,
	"unit_id" uuid NOT NULL,
	"granted_by" uuid NOT NULL,
	CONSTRAINT "bank_reuse_scopes_bank_id_class_id_pk" PRIMARY KEY("bank_id","class_id")
);
--> statement-breakpoint
CREATE TABLE "exam_classes" (
	"exam_id" uuid NOT NULL,
	"class_id" uuid NOT NULL,
	"year_id" uuid NOT NULL,
	"unit_id" uuid NOT NULL,
	CONSTRAINT "exam_classes_exam_id_class_id_pk" PRIMARY KEY("exam_id","class_id")
);
--> statement-breakpoint
CREATE TABLE "exam_draft_questions" (
	"exam_id" uuid NOT NULL,
	"source_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"source_version" text NOT NULL,
	CONSTRAINT "exam_draft_questions_exam_id_source_id_pk" PRIMARY KEY("exam_id","source_id"),
	CONSTRAINT "exam_draft_order" UNIQUE("exam_id","position")
);
--> statement-breakpoint
CREATE TABLE "exam_participants" (
	"exam_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"class_id" uuid NOT NULL,
	"identity" jsonb NOT NULL,
	CONSTRAINT "exam_participants_exam_id_user_id_pk" PRIMARY KEY("exam_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "exam_question_snapshots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"exam_id" uuid NOT NULL,
	"source_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"content" jsonb NOT NULL,
	CONSTRAINT "exam_snapshot_source" UNIQUE("exam_id","source_id"),
	CONSTRAINT "exam_snapshot_order" UNIQUE("exam_id","position")
);
--> statement-breakpoint
CREATE TABLE "exam_snapshot_images" (
	"snapshot_id" uuid PRIMARY KEY NOT NULL,
	"data" "bytea" NOT NULL,
	"mime" varchar(32) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "exams" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"unit_id" uuid NOT NULL,
	"year_id" uuid NOT NULL,
	"semester_id" uuid NOT NULL,
	"subject_id" uuid NOT NULL,
	"owner_id" uuid NOT NULL,
	"title" varchar(200) NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"instructions" text DEFAULT '' NOT NULL,
	"starts_at" timestamp with time zone,
	"ends_at" timestamp with time zone,
	"duration_minutes" integer DEFAULT 60 NOT NULL,
	"config" jsonb NOT NULL,
	"status" varchar(16) DEFAULT 'DRAFT' NOT NULL,
	"token_hash" varchar(64),
	"context" jsonb,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "exam_context_scope" UNIQUE("id","year_id","unit_id"),
	CONSTRAINT "exam_status_valid" CHECK ("exams"."status" in ('DRAFT','PUBLISHED','CANCELLED','ARCHIVED')),
	CONSTRAINT "exam_duration_positive" CHECK ("exams"."duration_minutes">0),
	CONSTRAINT "exam_schedule_valid" CHECK ("exams"."starts_at" is null or "exams"."ends_at" is null or ("exams"."starts_at"<"exams"."ends_at" and "exams"."duration_minutes"*interval '1 minute'<="exams"."ends_at"-"exams"."starts_at"))
);
--> statement-breakpoint
ALTER TABLE "bank_reuse_scopes" ADD CONSTRAINT "bank_reuse_scopes_bank_id_question_banks_id_fk" FOREIGN KEY ("bank_id") REFERENCES "public"."question_banks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bank_reuse_scopes" ADD CONSTRAINT "bank_reuse_scopes_granted_by_auth_users_id_fk" FOREIGN KEY ("granted_by") REFERENCES "public"."auth_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bank_reuse_scopes" ADD CONSTRAINT "bank_reuse_scopes_class_id_year_id_unit_id_academic_classes_id_year_id_unit_id_fk" FOREIGN KEY ("class_id","year_id","unit_id") REFERENCES "public"."academic_classes"("id","year_id","unit_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_classes" ADD CONSTRAINT "exam_classes_exam_id_year_id_unit_id_exams_id_year_id_unit_id_fk" FOREIGN KEY ("exam_id","year_id","unit_id") REFERENCES "public"."exams"("id","year_id","unit_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_classes" ADD CONSTRAINT "exam_classes_class_id_year_id_unit_id_academic_classes_id_year_id_unit_id_fk" FOREIGN KEY ("class_id","year_id","unit_id") REFERENCES "public"."academic_classes"("id","year_id","unit_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_draft_questions" ADD CONSTRAINT "exam_draft_questions_exam_id_exams_id_fk" FOREIGN KEY ("exam_id") REFERENCES "public"."exams"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_participants" ADD CONSTRAINT "exam_participants_exam_id_exams_id_fk" FOREIGN KEY ("exam_id") REFERENCES "public"."exams"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_participants" ADD CONSTRAINT "exam_participants_user_id_auth_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."auth_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_participants" ADD CONSTRAINT "exam_participants_class_id_academic_classes_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."academic_classes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_question_snapshots" ADD CONSTRAINT "exam_question_snapshots_exam_id_exams_id_fk" FOREIGN KEY ("exam_id") REFERENCES "public"."exams"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_snapshot_images" ADD CONSTRAINT "exam_snapshot_images_snapshot_id_exam_question_snapshots_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."exam_question_snapshots"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exams" ADD CONSTRAINT "exams_owner_id_auth_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."auth_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exams" ADD CONSTRAINT "exams_semester_id_year_id_unit_id_academic_semesters_id_year_id_unit_id_fk" FOREIGN KEY ("semester_id","year_id","unit_id") REFERENCES "public"."academic_semesters"("id","year_id","unit_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exams" ADD CONSTRAINT "exams_subject_id_unit_id_academic_subjects_id_unit_id_fk" FOREIGN KEY ("subject_id","unit_id") REFERENCES "public"."academic_subjects"("id","unit_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "exam_participant_user" ON "exam_participants" USING btree ("user_id","exam_id");--> statement-breakpoint
CREATE INDEX "exam_listing" ON "exams" USING btree ("unit_id","owner_id","status");--> statement-breakpoint
CREATE INDEX "exam_schedule" ON "exams" USING btree ("starts_at","ends_at");