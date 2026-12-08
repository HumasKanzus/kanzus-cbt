CREATE TABLE "exam_attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"exam_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"status" varchar(16) DEFAULT 'IN_PROGRESS' NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"deadline_at" timestamp with time zone NOT NULL,
	"submitted_at" timestamp with time zone,
	"reason" varchar(16),
	"receipt_id" uuid,
	"receipt" jsonb,
	"question_order" jsonb NOT NULL,
	"violation_count" integer DEFAULT 0 NOT NULL,
	"cycle_count" integer DEFAULT 0 NOT NULL,
	"last_violation_at" timestamp with time zone,
	"locked_at" timestamp with time zone,
	"unlock_reason" text,
	"unlocked_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "exam_attempts_receipt_id_unique" UNIQUE("receipt_id"),
	CONSTRAINT "attempt_per_participant" UNIQUE("exam_id","user_id"),
	CONSTRAINT "attempt_exam_identity" UNIQUE("id","exam_id"),
	CONSTRAINT "attempt_status" CHECK ("exam_attempts"."status" in ('IN_PROGRESS','LOCKED','SUBMITTED','CANCELLED')),
	CONSTRAINT "attempt_terminal_consistency" CHECK (("exam_attempts"."status" in ('SUBMITTED','CANCELLED')) = ("exam_attempts"."submitted_at" is not null and "exam_attempts"."receipt_id" is not null and "exam_attempts"."reason" is not null and "exam_attempts"."receipt" is not null)),
	CONSTRAINT "attempt_deadline" CHECK ("exam_attempts"."deadline_at">="exam_attempts"."started_at")
);
--> statement-breakpoint
CREATE TABLE "exam_mutations" (
	"attempt_id" uuid NOT NULL,
	"mutation_id" uuid NOT NULL,
	"digest" varchar(64) NOT NULL,
	"result" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "exam_mutations_attempt_id_mutation_id_pk" PRIMARY KEY("attempt_id","mutation_id")
);
--> statement-breakpoint
CREATE TABLE "exam_responses" (
	"attempt_id" uuid NOT NULL,
	"exam_id" uuid NOT NULL,
	"snapshot_id" uuid NOT NULL,
	"value" jsonb NOT NULL,
	"doubtful" boolean NOT NULL,
	"revision" integer NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "exam_responses_attempt_id_snapshot_id_pk" PRIMARY KEY("attempt_id","snapshot_id"),
	CONSTRAINT "response_revision" CHECK ("exam_responses"."revision">0)
);
--> statement-breakpoint
CREATE TABLE "exam_token_attempts" (
	"exam_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"failures" integer NOT NULL,
	"window_end" timestamp with time zone NOT NULL,
	CONSTRAINT "exam_token_attempts_exam_id_user_id_pk" PRIMARY KEY("exam_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "exam_violation_events" (
	"attempt_id" uuid NOT NULL,
	"event_id" uuid NOT NULL,
	"type" varchar(32) NOT NULL,
	"actor_id" uuid NOT NULL,
	"reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "exam_violation_events_attempt_id_event_id_pk" PRIMARY KEY("attempt_id","event_id")
);
--> statement-breakpoint
ALTER TABLE "exam_question_snapshots" ADD CONSTRAINT "exam_snapshot_identity" UNIQUE("id","exam_id");--> statement-breakpoint
ALTER TABLE "exam_attempts" ADD CONSTRAINT "exam_attempts_unlocked_by_auth_users_id_fk" FOREIGN KEY ("unlocked_by") REFERENCES "public"."auth_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_attempts" ADD CONSTRAINT "exam_attempts_exam_id_user_id_exam_participants_exam_id_user_id_fk" FOREIGN KEY ("exam_id","user_id") REFERENCES "public"."exam_participants"("exam_id","user_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_mutations" ADD CONSTRAINT "exam_mutations_attempt_id_exam_attempts_id_fk" FOREIGN KEY ("attempt_id") REFERENCES "public"."exam_attempts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_responses" ADD CONSTRAINT "exam_responses_attempt_id_exam_id_exam_attempts_id_exam_id_fk" FOREIGN KEY ("attempt_id","exam_id") REFERENCES "public"."exam_attempts"("id","exam_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_responses" ADD CONSTRAINT "exam_responses_snapshot_id_exam_id_exam_question_snapshots_id_exam_id_fk" FOREIGN KEY ("snapshot_id","exam_id") REFERENCES "public"."exam_question_snapshots"("id","exam_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_token_attempts" ADD CONSTRAINT "exam_token_attempts_exam_id_exams_id_fk" FOREIGN KEY ("exam_id") REFERENCES "public"."exams"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_token_attempts" ADD CONSTRAINT "exam_token_attempts_user_id_auth_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."auth_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_violation_events" ADD CONSTRAINT "exam_violation_events_attempt_id_exam_attempts_id_fk" FOREIGN KEY ("attempt_id") REFERENCES "public"."exam_attempts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_violation_events" ADD CONSTRAINT "exam_violation_events_actor_id_auth_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."auth_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "attempt_expiry" ON "exam_attempts" USING btree ("status","deadline_at");--> statement-breakpoint
CREATE INDEX "attempt_student" ON "exam_attempts" USING btree ("user_id","exam_id");