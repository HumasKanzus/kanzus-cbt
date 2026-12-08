import { pgTable, bigint, customType, pgEnum, uuid, varchar, timestamp, boolean, text, integer, jsonb, primaryKey, unique, foreignKey, date, uniqueIndex, index, check } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const educationUnits = pgTable('education_units', {
  id: uuid('id').defaultRandom().primaryKey(),
  code: varchar('code', { length: 32 }).notNull().unique(),
  name: varchar('name', { length: 160 }).notNull(),
  active: boolean('active').default(true).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const userRole = pgEnum('user_role', ['SUPER_ADMIN', 'ADMIN_UNIT', 'TEACHER', 'STUDENT']);
export const users = pgTable('auth_users', {
  id: uuid('id').defaultRandom().primaryKey(),
  username: varchar('username', { length: 64 }).notNull().unique(),
  displayName: varchar('display_name', { length: 160 }).notNull(),
  passwordHash: text('password_hash').notNull(),
  role: userRole('role').notNull(),
  active: boolean('active').default(true).notNull(),
  mustChangePassword: boolean('must_change_password').default(true).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, table => [check('auth_users_username_normalized', sql`${table.username} = lower(${table.username})`)]);

export const memberships = pgTable('auth_memberships', {
  userId: uuid('user_id').notNull().references(() => users.id),
  unitId: uuid('unit_id').notNull().references(() => educationUnits.id),
  nis: varchar('nis', { length: 64 }),
  assignments: jsonb('assignments').$type<string[]>().default([]).notNull(),
  active: boolean('active').default(true).notNull(),
}, table => [primaryKey({ columns: [table.userId, table.unitId] }), uniqueIndex('auth_memberships_unit_nis_unique').on(table.unitId, table.nis).where(sql`${table.nis} is not null`), index('auth_memberships_unit_idx').on(table.unitId)]);

export const sessions = pgTable('auth_sessions', {
  tokenHash: varchar('token_hash', { length: 64 }).primaryKey(),
  userId: uuid('user_id').references(() => users.id),
  selectedUnitId: uuid('selected_unit_id').references(() => educationUnits.id),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, table => [index('auth_sessions_user_idx').on(table.userId), index('auth_sessions_expiry_idx').on(table.expiresAt)]);

export const authThrottle = pgTable('auth_throttle', {
  key: varchar('key', { length: 64 }).primaryKey(),
  attempts: integer('attempts').notNull(),
  windowEnd: timestamp('window_end', { withTimezone: true }).notNull(),
});
export const auditLogs = pgTable('auth_audit_logs', {
  id: uuid('id').defaultRandom().primaryKey(),
  actorId: uuid('actor_id').references(() => users.id),
  targetUserId: uuid('target_user_id').references(() => users.id),
  unitId: uuid('unit_id').references(() => educationUnits.id),
  event: varchar('event', { length: 64 }).notNull(),
  metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
  outcome: varchar('outcome', { length: 16 }).notNull(),
  sourceIp: varchar('source_ip', { length: 64 }).notNull(),
  requestId: varchar('request_id', { length: 128 }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, table => [index('auth_audit_unit_time_idx').on(table.unitId, table.createdAt)]);

export const academicYears = pgTable('academic_years', {
  id:uuid('id').defaultRandom().primaryKey(),unitId:uuid('unit_id').notNull().references(()=>educationUnits.id),
  name:varchar('name',{length:160}).notNull(),startDate:date('start_date').notNull(),endDate:date('end_date').notNull(),active:boolean('active').notNull().default(false),
},t=>[unique('academic_year_scope').on(t.id,t.unitId),unique('academic_year_name').on(t.unitId,t.name),uniqueIndex('academic_year_active').on(t.unitId).where(sql`${t.active}`),check('academic_year_dates',sql`${t.startDate} <= ${t.endDate}`)]);
export const semesters = pgTable('academic_semesters', {
  id:uuid('id').defaultRandom().primaryKey(),unitId:uuid('unit_id').notNull(),yearId:uuid('year_id').notNull(),name:varchar('name',{length:6}).notNull(),startDate:date('start_date').notNull(),endDate:date('end_date').notNull(),active:boolean('active').notNull().default(false),
},t=>[unique('semester_scope').on(t.id,t.yearId,t.unitId),foreignKey({columns:[t.yearId,t.unitId],foreignColumns:[academicYears.id,academicYears.unitId]}),unique('semester_name').on(t.yearId,t.name),uniqueIndex('semester_active').on(t.unitId).where(sql`${t.active}`),check('semester_dates',sql`${t.startDate} <= ${t.endDate}`),check('semester_kind',sql`${t.name} in ('GANJIL','GENAP')`)]);
export const academicClasses = pgTable('academic_classes', {
  id:uuid('id').defaultRandom().primaryKey(),unitId:uuid('unit_id').notNull(),yearId:uuid('year_id').notNull(),grade:varchar('grade',{length:32}).notNull(),name:varchar('name',{length:64}).notNull(),active:boolean('active').notNull().default(true),
},t=>[unique('class_scope').on(t.id,t.yearId,t.unitId),foreignKey({columns:[t.yearId,t.unitId],foreignColumns:[academicYears.id,academicYears.unitId]}),unique('class_name').on(t.unitId,t.yearId,t.name)]);
export const subjects = pgTable('academic_subjects', {
  id:uuid('id').defaultRandom().primaryKey(),unitId:uuid('unit_id').notNull().references(()=>educationUnits.id),code:varchar('code',{length:32}).notNull(),name:varchar('name',{length:160}).notNull(),active:boolean('active').notNull().default(true),
},t=>[unique('subject_scope').on(t.id,t.unitId),unique('subject_code').on(t.unitId,t.code)]);
export const placements = pgTable('academic_placements', {
  id:uuid('id').defaultRandom().primaryKey(),unitId:uuid('unit_id').notNull(),yearId:uuid('year_id').notNull(),userId:uuid('user_id').notNull(),classId:uuid('class_id').notNull(),active:boolean('active').notNull().default(true),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),endedAt:timestamp('ended_at',{withTimezone:true}),
},t=>[foreignKey({columns:[t.userId,t.unitId],foreignColumns:[memberships.userId,memberships.unitId]}),foreignKey({columns:[t.classId,t.yearId,t.unitId],foreignColumns:[academicClasses.id,academicClasses.yearId,academicClasses.unitId]}),uniqueIndex('placement_current').on(t.userId,t.unitId,t.yearId).where(sql`${t.active}`),index('placement_class').on(t.classId)]);
export const teachingAssignments = pgTable('academic_assignments', {
  id:uuid('id').defaultRandom().primaryKey(),unitId:uuid('unit_id').notNull(),yearId:uuid('year_id').notNull(),semesterId:uuid('semester_id').notNull(),classId:uuid('class_id').notNull(),subjectId:uuid('subject_id').notNull(),teacherId:uuid('teacher_id').notNull(),active:boolean('active').notNull().default(true),
},t=>[foreignKey({columns:[t.teacherId,t.unitId],foreignColumns:[memberships.userId,memberships.unitId]}),foreignKey({columns:[t.classId,t.yearId,t.unitId],foreignColumns:[academicClasses.id,academicClasses.yearId,academicClasses.unitId]}),foreignKey({columns:[t.semesterId,t.yearId,t.unitId],foreignColumns:[semesters.id,semesters.yearId,semesters.unitId]}),foreignKey({columns:[t.subjectId,t.unitId],foreignColumns:[subjects.id,subjects.unitId]}),unique('assignment_unique').on(t.teacherId,t.semesterId,t.classId,t.subjectId),index('assignment_teacher').on(t.teacherId,t.unitId)]);

// Question payloads contain validated text, stable option UUIDs and keys; never HTML.
export const questionBanks = pgTable('question_banks', {
 id:uuid('id').defaultRandom().primaryKey(),unitId:uuid('unit_id').notNull(),yearId:uuid('year_id').notNull(),semesterId:uuid('semester_id').notNull(),subjectId:uuid('subject_id').notNull(),classId:uuid('class_id').notNull(),ownerId:uuid('owner_id').notNull().references(()=>users.id),
 title:varchar('title',{length:200}).notNull(),description:text('description').notNull().default(''),status:varchar('status',{length:16}).notNull().default('DRAFT'),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),updatedAt:timestamp('updated_at',{withTimezone:true}).notNull().defaultNow(),
},t=>[foreignKey({columns:[t.classId,t.yearId,t.unitId],foreignColumns:[academicClasses.id,academicClasses.yearId,academicClasses.unitId]}),foreignKey({columns:[t.semesterId,t.yearId,t.unitId],foreignColumns:[semesters.id,semesters.yearId,semesters.unitId]}),foreignKey({columns:[t.subjectId,t.unitId],foreignColumns:[subjects.id,subjects.unitId]}),check('question_bank_status',sql`${t.status} in ('DRAFT','READY','ARCHIVED')`),index('question_bank_scope').on(t.unitId,t.ownerId,t.status),index('question_bank_context').on(t.semesterId,t.classId,t.subjectId)]);
export const bankQuestions = pgTable('bank_questions',{
 id:uuid('id').defaultRandom().primaryKey(),bankId:uuid('bank_id').notNull().references(()=>questionBanks.id),position:integer('position').notNull(),content:jsonb('content').$type<import('@kanzus/shared').QuestionInput>().notNull(),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),updatedAt:timestamp('updated_at',{withTimezone:true}).notNull().defaultNow(),
},t=>[unique('bank_question_position').on(t.bankId,t.position),check('bank_question_position_positive',sql`${t.position}>0`),check('bank_question_weight',sql`jsonb_typeof(${t.content}->'weight')='number' and (${t.content}->>'weight')::numeric>0`)]);
export const questionImages = pgTable('question_images',{
 id:uuid('id').defaultRandom().primaryKey(),questionId:uuid('question_id').notNull().references(()=>bankQuestions.id).unique(),data:customType<{data:Buffer}>({dataType:()=> 'bytea'})('data').notNull(),mime:varchar('mime',{length:32}).notNull(),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),
},t=>[check('question_image_size',sql`octet_length(${t.data})<=2097152`),check('question_image_mime',sql`${t.mime} in ('image/png','image/jpeg','image/webp')`)]);

export const exams=pgTable('exams',{
 id:uuid('id').defaultRandom().primaryKey(),unitId:uuid('unit_id').notNull(),yearId:uuid('year_id').notNull(),semesterId:uuid('semester_id').notNull(),subjectId:uuid('subject_id').notNull(),ownerId:uuid('owner_id').notNull().references(()=>users.id),title:varchar('title',{length:200}).notNull(),description:text('description').notNull().default(''),instructions:text('instructions').notNull().default(''),startsAt:timestamp('starts_at',{withTimezone:true}),endsAt:timestamp('ends_at',{withTimezone:true}),durationMinutes:integer('duration_minutes').notNull().default(60),config:jsonb('config').$type<import('@kanzus/shared').ExamInput['config']>().notNull(),status:varchar('status',{length:16}).notNull().default('DRAFT'),tokenHash:varchar('token_hash',{length:64}),context:jsonb('context').$type<Record<string,unknown>>(),publishedAt:timestamp('published_at',{withTimezone:true}),createdAt:timestamp('created_at',{withTimezone:true}).defaultNow().notNull(),updatedAt:timestamp('updated_at',{withTimezone:true}).defaultNow().notNull(),
},t=>[unique('exam_context_scope').on(t.id,t.yearId,t.unitId),foreignKey({columns:[t.semesterId,t.yearId,t.unitId],foreignColumns:[semesters.id,semesters.yearId,semesters.unitId]}),foreignKey({columns:[t.subjectId,t.unitId],foreignColumns:[subjects.id,subjects.unitId]}),check('exam_status_valid',sql`${t.status} in ('DRAFT','PUBLISHED','CANCELLED','ARCHIVED')`),check('exam_duration_positive',sql`${t.durationMinutes}>0`),check('exam_schedule_valid',sql`${t.startsAt} is null or ${t.endsAt} is null or (${t.startsAt}<${t.endsAt} and ${t.durationMinutes}*interval '1 minute'<=${t.endsAt}-${t.startsAt})`),index('exam_listing').on(t.unitId,t.ownerId,t.status),index('exam_schedule').on(t.startsAt,t.endsAt)]);
export const examClasses=pgTable('exam_classes',{
 examId:uuid('exam_id').notNull(),classId:uuid('class_id').notNull(),yearId:uuid('year_id').notNull(),unitId:uuid('unit_id').notNull(),
},t=>[primaryKey({columns:[t.examId,t.classId]}),foreignKey({columns:[t.examId,t.yearId,t.unitId],foreignColumns:[exams.id,exams.yearId,exams.unitId]}),foreignKey({columns:[t.classId,t.yearId,t.unitId],foreignColumns:[academicClasses.id,academicClasses.yearId,academicClasses.unitId]})]);
export const examParticipants=pgTable('exam_participants',{
 examId:uuid('exam_id').notNull().references(()=>exams.id),userId:uuid('user_id').notNull().references(()=>users.id),classId:uuid('class_id').notNull().references(()=>academicClasses.id),identity:jsonb('identity').$type<{display_name:string;nis:string|null;class_name:string}>().notNull(),
},t=>[primaryKey({columns:[t.examId,t.userId]}),index('exam_participant_user').on(t.userId,t.examId)]);
export const examDraftQuestions=pgTable('exam_draft_questions',{
 examId:uuid('exam_id').notNull().references(()=>exams.id),sourceId:uuid('source_id').notNull(),position:integer('position').notNull(),sourceVersion:text('source_version').notNull(),
},t=>[primaryKey({columns:[t.examId,t.sourceId]}),unique('exam_draft_order').on(t.examId,t.position)]);
export const examQuestionSnapshots=pgTable('exam_question_snapshots',{
 id:uuid('id').defaultRandom().primaryKey(),examId:uuid('exam_id').notNull().references(()=>exams.id),sourceId:uuid('source_id').notNull(),position:integer('position').notNull(),content:jsonb('content').$type<import('@kanzus/shared').QuestionInput>().notNull(),
},t=>[unique('exam_snapshot_identity').on(t.id,t.examId),unique('exam_snapshot_source').on(t.examId,t.sourceId),unique('exam_snapshot_order').on(t.examId,t.position)]);
export const examSnapshotImages=pgTable('exam_snapshot_images',{
 snapshotId:uuid('snapshot_id').primaryKey().references(()=>examQuestionSnapshots.id),data:customType<{data:Buffer}>({dataType:()=> 'bytea'})('data').notNull(),mime:varchar('mime',{length:32}).notNull(),
});
// Explicit reuse scope extends a bank's single original class; it never grants bank ownership/read access.
export const bankReuseScopes=pgTable('bank_reuse_scopes',{
 bankId:uuid('bank_id').notNull().references(()=>questionBanks.id,{onDelete:'cascade'}),classId:uuid('class_id').notNull(),yearId:uuid('year_id').notNull(),unitId:uuid('unit_id').notNull(),grantedBy:uuid('granted_by').notNull().references(()=>users.id),
},t=>[primaryKey({columns:[t.bankId,t.classId]}),foreignKey({columns:[t.classId,t.yearId,t.unitId],foreignColumns:[academicClasses.id,academicClasses.yearId,academicClasses.unitId]})]);


export const examAttempts=pgTable('exam_attempts',{
 id:uuid('id').defaultRandom().primaryKey(),examId:uuid('exam_id').notNull(),userId:uuid('user_id').notNull(),status:varchar('status',{length:16}).notNull().default('IN_PROGRESS'),startedAt:timestamp('started_at',{withTimezone:true}).notNull(),deadlineAt:timestamp('deadline_at',{withTimezone:true}).notNull(),submittedAt:timestamp('submitted_at',{withTimezone:true}),reason:varchar('reason',{length:16}),receiptId:uuid('receipt_id').unique(),receipt:jsonb('receipt'),order:jsonb('question_order').$type<Array<{id:string;options:string[]}>>().notNull(),violationCount:integer('violation_count').default(0).notNull(),cycleCount:integer('cycle_count').default(0).notNull(),lastViolationAt:timestamp('last_violation_at',{withTimezone:true}),lockedAt:timestamp('locked_at',{withTimezone:true}),unlockReason:text('unlock_reason'),unlockedBy:uuid('unlocked_by').references(()=>users.id),updatedAt:timestamp('updated_at',{withTimezone:true}).defaultNow().notNull(),createdAt:timestamp('created_at',{withTimezone:true}).defaultNow().notNull(),
},t=>[foreignKey({columns:[t.examId,t.userId],foreignColumns:[examParticipants.examId,examParticipants.userId]}),unique('attempt_per_participant').on(t.examId,t.userId),unique('attempt_exam_identity').on(t.id,t.examId),check('attempt_status',sql`${t.status} in ('IN_PROGRESS','LOCKED','SUBMITTED','CANCELLED')`),check('attempt_terminal_consistency',sql`(${t.status} in ('SUBMITTED','CANCELLED')) = (${t.submittedAt} is not null and ${t.receiptId} is not null and ${t.reason} is not null and ${t.receipt} is not null)`),check('attempt_deadline',sql`${t.deadlineAt}>=${t.startedAt}`),index('attempt_expiry').on(t.status,t.deadlineAt),index('attempt_student').on(t.userId,t.examId)]);
export const examResponses=pgTable('exam_responses',{
 attemptId:uuid('attempt_id').notNull(),examId:uuid('exam_id').notNull(),snapshotId:uuid('snapshot_id').notNull(),value:jsonb('value').$type<string|string[]|null>().notNull(),doubtful:boolean('doubtful').notNull(),revision:integer('revision').notNull(),updatedAt:timestamp('updated_at',{withTimezone:true}).defaultNow().notNull(),
},t=>[primaryKey({columns:[t.attemptId,t.snapshotId]}),foreignKey({columns:[t.attemptId,t.examId],foreignColumns:[examAttempts.id,examAttempts.examId]}),foreignKey({columns:[t.snapshotId,t.examId],foreignColumns:[examQuestionSnapshots.id,examQuestionSnapshots.examId]}),check('response_revision',sql`${t.revision}>0`)]);
export const examMutations=pgTable('exam_mutations',{
 attemptId:uuid('attempt_id').notNull().references(()=>examAttempts.id),mutationId:uuid('mutation_id').notNull(),digest:varchar('digest',{length:64}).notNull(),result:jsonb('result').notNull(),createdAt:timestamp('created_at',{withTimezone:true}).defaultNow().notNull(),
},t=>[primaryKey({columns:[t.attemptId,t.mutationId]})]);
export const examTokenAttempts=pgTable('exam_token_attempts',{
 examId:uuid('exam_id').notNull().references(()=>exams.id),userId:uuid('user_id').notNull().references(()=>users.id),failures:integer('failures').notNull(),windowEnd:timestamp('window_end',{withTimezone:true}).notNull(),
},t=>[primaryKey({columns:[t.examId,t.userId]})]);
export const examViolationEvents=pgTable('exam_violation_events',{
 attemptId:uuid('attempt_id').notNull().references(()=>examAttempts.id),eventId:uuid('event_id').notNull(),type:varchar('type',{length:32}).notNull(),actorId:uuid('actor_id').notNull().references(()=>users.id),reason:text('reason'),createdAt:timestamp('created_at',{withTimezone:true}).defaultNow().notNull(),
},t=>[primaryKey({columns:[t.attemptId,t.eventId]})]);


// Grading references terminal responses; it never stores a second copy of answers/keys.
export const examResults=pgTable('exam_results',{
 id:uuid('id').defaultRandom().primaryKey(),attemptId:uuid('attempt_id').notNull().unique(),examId:uuid('exam_id').notNull(),status:varchar('status',{length:24}).notNull(),maximumUnits:bigint('maximum_units',{mode:'number'}).notNull(),automaticUnits:bigint('automatic_units',{mode:'number'}).notNull(),manualUnits:bigint('manual_units',{mode:'number'}).notNull(),earnedUnits:bigint('earned_units',{mode:'number'}),scoreHundredths:integer('score_hundredths'),revision:integer('revision').default(1).notNull(),gradedAt:timestamp('graded_at',{withTimezone:true}).defaultNow().notNull(),finalizedAt:timestamp('finalized_at',{withTimezone:true}),finalizedBy:uuid('finalized_by').references(()=>users.id),releasedAt:timestamp('released_at',{withTimezone:true}),releasedBy:uuid('released_by').references(()=>users.id),createdAt:timestamp('created_at',{withTimezone:true}).defaultNow().notNull(),updatedAt:timestamp('updated_at',{withTimezone:true}).defaultNow().notNull(),
},t=>[unique('result_exam_identity').on(t.id,t.examId),foreignKey({columns:[t.attemptId,t.examId],foreignColumns:[examAttempts.id,examAttempts.examId]}),check('result_status',sql`${t.status} in ('PENDING_MANUAL','READY_TO_FINALIZE','FINALIZED')`),check('result_points',sql`${t.maximumUnits}>0 and ${t.automaticUnits}>=0 and ${t.manualUnits}>=0 and ${t.automaticUnits}+${t.manualUnits}<=${t.maximumUnits} and (${t.earnedUnits} is null or (${t.earnedUnits}=${t.automaticUnits}+${t.manualUnits} and ${t.earnedUnits} between 0 and ${t.maximumUnits}))`),check('result_complete',sql`(${t.status}='PENDING_MANUAL' and ${t.earnedUnits} is null and ${t.scoreHundredths} is null) or (${t.status}<>'PENDING_MANUAL' and ${t.earnedUnits} is not null and ${t.scoreHundredths} is not null and ${t.scoreHundredths} between 0 and 10000)`),check('result_finalized',sql`(${t.status}='FINALIZED' and ${t.finalizedAt} is not null and ${t.finalizedBy} is not null) or (${t.status}<>'FINALIZED' and ${t.finalizedAt} is null and ${t.finalizedBy} is null)`),check('result_release',sql`(${t.releasedAt} is null and ${t.releasedBy} is null) or (${t.status}='FINALIZED' and ${t.releasedAt} is not null and ${t.releasedBy} is not null)`),check('result_revision',sql`${t.revision}>0`),index('result_exam_status').on(t.examId,t.status)]);
export const examQuestionGrades=pgTable('exam_question_grades',{
 resultId:uuid('result_id').notNull(),examId:uuid('exam_id').notNull(),snapshotId:uuid('snapshot_id').notNull(),maximumUnits:integer('maximum_units').notNull(),automaticUnits:integer('automatic_units'),earnedUnits:integer('earned_units'),method:varchar('method',{length:12}).notNull(),status:varchar('status',{length:12}).notNull(),reviewerId:uuid('reviewer_id').references(()=>users.id),note:text('note').default('').notNull(),gradedAt:timestamp('graded_at',{withTimezone:true}),revision:integer('revision').default(1).notNull(),
},t=>[primaryKey({columns:[t.resultId,t.snapshotId]}),foreignKey({columns:[t.resultId,t.examId],foreignColumns:[examResults.id,examResults.examId]}),foreignKey({columns:[t.snapshotId,t.examId],foreignColumns:[examQuestionSnapshots.id,examQuestionSnapshots.examId]}),check('grade_points',sql`${t.maximumUnits}>0 and (${t.earnedUnits} is null or ${t.earnedUnits} between 0 and ${t.maximumUnits}) and (${t.automaticUnits} is null or ${t.automaticUnits} between 0 and ${t.maximumUnits})`),check('grade_complete',sql`(${t.status}='PENDING' and ${t.earnedUnits} is null) or (${t.status}='COMPLETE' and ${t.earnedUnits} is not null)`),check('grade_method',sql`${t.method} in ('AUTO','MANUAL','OVERRIDE')`),check('grade_revision',sql`${t.revision}>0`),index('grade_pending').on(t.resultId,t.status)]);
export const examGradingHistory=pgTable('exam_grading_history',{
 id:uuid('id').defaultRandom().primaryKey(),resultId:uuid('result_id').notNull(),examId:uuid('exam_id').notNull(),snapshotId:uuid('snapshot_id'),actorId:uuid('actor_id').notNull().references(()=>users.id),event:varchar('event',{length:32}).notNull(),previous:jsonb('previous'),next:jsonb('next').notNull(),reason:text('reason').default('').notNull(),createdAt:timestamp('created_at',{withTimezone:true}).defaultNow().notNull(),
},t=>[foreignKey({columns:[t.resultId,t.examId],foreignColumns:[examResults.id,examResults.examId]}),foreignKey({columns:[t.resultId,t.snapshotId],foreignColumns:[examQuestionGrades.resultId,examQuestionGrades.snapshotId]}),index('grading_history_result').on(t.resultId,t.createdAt)]);

// Independent throttled signal: never update attempt/answer timestamps for a heartbeat.
export const examActivity=pgTable('exam_activity',{
 attemptId:uuid('attempt_id').primaryKey().references(()=>examAttempts.id),lastSeenAt:timestamp('last_seen_at',{withTimezone:true}).defaultNow().notNull(),
});
