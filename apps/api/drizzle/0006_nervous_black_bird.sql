CREATE TABLE "exam_grading_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"result_id" uuid NOT NULL,
	"exam_id" uuid NOT NULL,
	"snapshot_id" uuid,
	"actor_id" uuid NOT NULL,
	"event" varchar(32) NOT NULL,
	"previous" jsonb,
	"next" jsonb NOT NULL,
	"reason" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "exam_question_grades" (
	"result_id" uuid NOT NULL,
	"exam_id" uuid NOT NULL,
	"snapshot_id" uuid NOT NULL,
	"maximum_units" integer NOT NULL,
	"automatic_units" integer,
	"earned_units" integer,
	"method" varchar(12) NOT NULL,
	"status" varchar(12) NOT NULL,
	"reviewer_id" uuid,
	"note" text DEFAULT '' NOT NULL,
	"graded_at" timestamp with time zone,
	"revision" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "exam_question_grades_result_id_snapshot_id_pk" PRIMARY KEY("result_id","snapshot_id"),
	CONSTRAINT "grade_points" CHECK ("exam_question_grades"."maximum_units">0 and ("exam_question_grades"."earned_units" is null or "exam_question_grades"."earned_units" between 0 and "exam_question_grades"."maximum_units") and ("exam_question_grades"."automatic_units" is null or "exam_question_grades"."automatic_units" between 0 and "exam_question_grades"."maximum_units")),
	CONSTRAINT "grade_complete" CHECK (("exam_question_grades"."status"='PENDING' and "exam_question_grades"."earned_units" is null) or ("exam_question_grades"."status"='COMPLETE' and "exam_question_grades"."earned_units" is not null)),
	CONSTRAINT "grade_method" CHECK ("exam_question_grades"."method" in ('AUTO','MANUAL','OVERRIDE')),
	CONSTRAINT "grade_revision" CHECK ("exam_question_grades"."revision">0)
);
--> statement-breakpoint
CREATE TABLE "exam_results" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"attempt_id" uuid NOT NULL,
	"exam_id" uuid NOT NULL,
	"status" varchar(24) NOT NULL,
	"maximum_units" bigint NOT NULL,
	"automatic_units" bigint NOT NULL,
	"manual_units" bigint NOT NULL,
	"earned_units" bigint,
	"score_hundredths" integer,
	"revision" integer DEFAULT 1 NOT NULL,
	"graded_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finalized_at" timestamp with time zone,
	"finalized_by" uuid,
	"released_at" timestamp with time zone,
	"released_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "exam_results_attempt_id_unique" UNIQUE("attempt_id"),
	CONSTRAINT "result_exam_identity" UNIQUE("id","exam_id"),
	CONSTRAINT "result_status" CHECK ("exam_results"."status" in ('PENDING_MANUAL','READY_TO_FINALIZE','FINALIZED')),
	CONSTRAINT "result_points" CHECK ("exam_results"."maximum_units">0 and "exam_results"."automatic_units">=0 and "exam_results"."manual_units">=0 and "exam_results"."automatic_units"+"exam_results"."manual_units"<="exam_results"."maximum_units" and ("exam_results"."earned_units" is null or ("exam_results"."earned_units"="exam_results"."automatic_units"+"exam_results"."manual_units" and "exam_results"."earned_units" between 0 and "exam_results"."maximum_units"))),
	CONSTRAINT "result_complete" CHECK (("exam_results"."status"='PENDING_MANUAL' and "exam_results"."earned_units" is null and "exam_results"."score_hundredths" is null) or ("exam_results"."status"<>'PENDING_MANUAL' and "exam_results"."earned_units" is not null and "exam_results"."score_hundredths" is not null and "exam_results"."score_hundredths" between 0 and 10000)),
	CONSTRAINT "result_finalized" CHECK (("exam_results"."status"='FINALIZED' and "exam_results"."finalized_at" is not null and "exam_results"."finalized_by" is not null) or ("exam_results"."status"<>'FINALIZED' and "exam_results"."finalized_at" is null and "exam_results"."finalized_by" is null)),
	CONSTRAINT "result_release" CHECK (("exam_results"."released_at" is null and "exam_results"."released_by" is null) or ("exam_results"."status"='FINALIZED' and "exam_results"."released_at" is not null and "exam_results"."released_by" is not null)),
	CONSTRAINT "result_revision" CHECK ("exam_results"."revision">0)
);
--> statement-breakpoint
ALTER TABLE "exam_grading_history" ADD CONSTRAINT "exam_grading_history_actor_id_auth_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."auth_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_grading_history" ADD CONSTRAINT "exam_grading_history_result_id_exam_id_exam_results_id_exam_id_fk" FOREIGN KEY ("result_id","exam_id") REFERENCES "public"."exam_results"("id","exam_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_grading_history" ADD CONSTRAINT "exam_grading_history_result_id_snapshot_id_exam_question_grades_result_id_snapshot_id_fk" FOREIGN KEY ("result_id","snapshot_id") REFERENCES "public"."exam_question_grades"("result_id","snapshot_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_question_grades" ADD CONSTRAINT "exam_question_grades_reviewer_id_auth_users_id_fk" FOREIGN KEY ("reviewer_id") REFERENCES "public"."auth_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_question_grades" ADD CONSTRAINT "exam_question_grades_result_id_exam_id_exam_results_id_exam_id_fk" FOREIGN KEY ("result_id","exam_id") REFERENCES "public"."exam_results"("id","exam_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_question_grades" ADD CONSTRAINT "exam_question_grades_snapshot_id_exam_id_exam_question_snapshots_id_exam_id_fk" FOREIGN KEY ("snapshot_id","exam_id") REFERENCES "public"."exam_question_snapshots"("id","exam_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_results" ADD CONSTRAINT "exam_results_finalized_by_auth_users_id_fk" FOREIGN KEY ("finalized_by") REFERENCES "public"."auth_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_results" ADD CONSTRAINT "exam_results_released_by_auth_users_id_fk" FOREIGN KEY ("released_by") REFERENCES "public"."auth_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_results" ADD CONSTRAINT "exam_results_attempt_id_exam_id_exam_attempts_id_exam_id_fk" FOREIGN KEY ("attempt_id","exam_id") REFERENCES "public"."exam_attempts"("id","exam_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "grading_history_result" ON "exam_grading_history" USING btree ("result_id","created_at");--> statement-breakpoint
CREATE INDEX "grade_pending" ON "exam_question_grades" USING btree ("result_id","status");--> statement-breakpoint
CREATE INDEX "result_exam_status" ON "exam_results" USING btree ("exam_id","status");