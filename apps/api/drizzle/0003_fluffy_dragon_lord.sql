CREATE TABLE "bank_questions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"bank_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"content" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bank_question_position" UNIQUE("bank_id","position"),
	CONSTRAINT "bank_question_position_positive" CHECK ("bank_questions"."position">0),
	CONSTRAINT "bank_question_weight" CHECK (jsonb_typeof("bank_questions"."content"->'weight')='number' and ("bank_questions"."content"->>'weight')::numeric>0)
);
--> statement-breakpoint
CREATE TABLE "question_banks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"unit_id" uuid NOT NULL,
	"year_id" uuid NOT NULL,
	"semester_id" uuid NOT NULL,
	"subject_id" uuid NOT NULL,
	"class_id" uuid NOT NULL,
	"owner_id" uuid NOT NULL,
	"title" varchar(200) NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"status" varchar(16) DEFAULT 'DRAFT' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "question_bank_status" CHECK ("question_banks"."status" in ('DRAFT','READY','ARCHIVED'))
);
--> statement-breakpoint
CREATE TABLE "question_images" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"question_id" uuid NOT NULL,
	"data" "bytea" NOT NULL,
	"mime" varchar(32) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "question_images_question_id_unique" UNIQUE("question_id"),
	CONSTRAINT "question_image_size" CHECK (octet_length("question_images"."data")<=2097152),
	CONSTRAINT "question_image_mime" CHECK ("question_images"."mime" in ('image/png','image/jpeg','image/webp'))
);
--> statement-breakpoint
ALTER TABLE "bank_questions" ADD CONSTRAINT "bank_questions_bank_id_question_banks_id_fk" FOREIGN KEY ("bank_id") REFERENCES "public"."question_banks"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "question_banks" ADD CONSTRAINT "question_banks_owner_id_auth_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."auth_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "question_banks" ADD CONSTRAINT "question_banks_class_id_year_id_unit_id_academic_classes_id_year_id_unit_id_fk" FOREIGN KEY ("class_id","year_id","unit_id") REFERENCES "public"."academic_classes"("id","year_id","unit_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "question_banks" ADD CONSTRAINT "question_banks_semester_id_year_id_unit_id_academic_semesters_id_year_id_unit_id_fk" FOREIGN KEY ("semester_id","year_id","unit_id") REFERENCES "public"."academic_semesters"("id","year_id","unit_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "question_banks" ADD CONSTRAINT "question_banks_subject_id_unit_id_academic_subjects_id_unit_id_fk" FOREIGN KEY ("subject_id","unit_id") REFERENCES "public"."academic_subjects"("id","unit_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "question_images" ADD CONSTRAINT "question_images_question_id_bank_questions_id_fk" FOREIGN KEY ("question_id") REFERENCES "public"."bank_questions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "question_bank_scope" ON "question_banks" USING btree ("unit_id","owner_id","status");--> statement-breakpoint
CREATE INDEX "question_bank_context" ON "question_banks" USING btree ("semester_id","class_id","subject_id");