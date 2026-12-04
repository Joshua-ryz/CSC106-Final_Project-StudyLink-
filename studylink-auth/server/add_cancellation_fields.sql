-- CreateEnum
CREATE TYPE "account_status_enum" AS ENUM ('Active', 'Deactivated', 'Suspended');

-- CreateEnum
CREATE TYPE "account_type_enum" AS ENUM ('Student', 'Administrator');

-- CreateEnum
CREATE TYPE "day_of_week_enum" AS ENUM ('Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun');

-- CreateEnum
CREATE TYPE "notification_type_enum" AS ENUM ('Request', 'Message', 'Review', 'Report', 'System');

-- CreateEnum
CREATE TYPE "report_status_enum" AS ENUM ('Pending', 'Under Review', 'Resolved', 'Dismissed');

-- CreateEnum
CREATE TYPE "request_status_enum" AS ENUM ('Pending', 'Accepted', 'Rejected', 'Completed', 'Cancelled');

-- CreateEnum
CREATE TYPE "session_mode_enum" AS ENUM ('Online', 'In-person');

-- CreateTable
CREATE TABLE "users" (
    "user_id" SERIAL NOT NULL,
    "email" VARCHAR(100) NOT NULL,
    "password_hash" VARCHAR(255) NOT NULL,
    "account_type" "account_type_enum" NOT NULL DEFAULT 'Student',
    "is_tutee" BOOLEAN NOT NULL DEFAULT true,
    "is_tutor" BOOLEAN NOT NULL DEFAULT false,
    "account_status" "account_status_enum" NOT NULL DEFAULT 'Active',
    "email_verified_at" TIMESTAMP(3),
    "last_login_at" TIMESTAMP(3),
    "failed_login_attempts" SMALLINT NOT NULL DEFAULT 0,
    "locked_until" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "tutor_profiles" (
    "tutor_profile_id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "description" TEXT,
    "is_visible" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tutor_profiles_pkey" PRIMARY KEY ("tutor_profile_id")
);

-- CreateTable
CREATE TABLE "password_reset_tokens" (
    "reset_id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "token_hash" VARCHAR(255) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "used_at" TIMESTAMP(3),

    CONSTRAINT "password_reset_tokens_pkey" PRIMARY KEY ("reset_id")
);

-- CreateTable
CREATE TABLE "refresh_tokens" (
    "token_id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "token_hash" VARCHAR(255) NOT NULL,
    "remember_me" BOOLEAN NOT NULL DEFAULT false,
    "user_agent" VARCHAR(255),
    "ip_address" VARCHAR(45),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3),

    CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("token_id")
);

-- CreateTable
CREATE TABLE "colleges" (
    "college_id" SERIAL NOT NULL,
    "college_code" VARCHAR(20) NOT NULL,
    "college_name" VARCHAR(150) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "colleges_pkey" PRIMARY KEY ("college_id")
);

-- CreateTable
CREATE TABLE "messages" (
    "message_id" SERIAL NOT NULL,
    "request_id" INTEGER,
    "conversation_id" INTEGER,
    "sender_id" INTEGER NOT NULL,
    "message_text" TEXT NOT NULL,
    "sent_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "is_read" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "messages_pkey" PRIMARY KEY ("message_id")
);

-- CreateTable
CREATE TABLE "conversations" (
    "conversation_id" SERIAL NOT NULL,
    "participant_one" INTEGER NOT NULL,
    "participant_two" INTEGER NOT NULL,
    "request_id" INTEGER,
    "last_message_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "conversations_pkey" PRIMARY KEY ("conversation_id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "notification_id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "notification_type" "notification_type_enum" NOT NULL,
    "title" VARCHAR(150) NOT NULL,
    "body" TEXT,
    "request_id" INTEGER,
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("notification_id")
);

-- CreateTable
CREATE TABLE "reports" (
    "report_id" SERIAL NOT NULL,
    "reporter_id" INTEGER NOT NULL,
    "reported_user_id" INTEGER NOT NULL,
    "review_id" INTEGER,
    "message_id" INTEGER,
    "reason" VARCHAR(100) NOT NULL,
    "description" TEXT,
    "status" "report_status_enum" NOT NULL DEFAULT 'Pending',
    "handled_by" INTEGER,
    "admin_action" VARCHAR(255),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolved_at" TIMESTAMP(3),

    CONSTRAINT "reports_pkey" PRIMARY KEY ("report_id")
);

-- CreateTable
CREATE TABLE "request_status_history" (
    "history_id" SERIAL NOT NULL,
    "request_id" INTEGER NOT NULL,
    "old_status" "request_status_enum",
    "new_status" "request_status_enum" NOT NULL,
    "changed_by" INTEGER,
    "reason" VARCHAR(255),
    "changed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "request_status_history_pkey" PRIMARY KEY ("history_id")
);

-- CreateTable
CREATE TABLE "reviews" (
    "review_id" SERIAL NOT NULL,
    "request_id" INTEGER NOT NULL,
    "student_id" INTEGER NOT NULL,
    "tutor_profile_id" INTEGER NOT NULL,
    "rating" SMALLINT NOT NULL,
    "comment" TEXT,
    "is_hidden" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reviews_pkey" PRIMARY KEY ("review_id")
);

-- CreateTable
CREATE TABLE "subjects" (
    "subject_id" SERIAL NOT NULL,
    "subject_code" VARCHAR(20),
    "subject_name" VARCHAR(100) NOT NULL,
    "description" TEXT,
    "is_custom" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "subjects_pkey" PRIMARY KEY ("subject_id")
);

-- CreateTable
CREATE TABLE "time_blocks" (
    "time_block_id" SERIAL NOT NULL,
    "block_name" VARCHAR(20) NOT NULL,
    "start_time" TIME(6) NOT NULL,
    "end_time" TIME(6) NOT NULL,

    CONSTRAINT "time_blocks_pkey" PRIMARY KEY ("time_block_id")
);

-- CreateTable
CREATE TABLE "tutee_subjects" (
    "tutee_subject_id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "subject_id" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tutee_subjects_pkey" PRIMARY KEY ("tutee_subject_id")
);

-- CreateTable
CREATE TABLE "tutor_subjects" (
    "tutor_subject_id" SERIAL NOT NULL,
    "tutor_profile_id" INTEGER NOT NULL,
    "subject_id" INTEGER NOT NULL,
    "teaches_beginner" BOOLEAN NOT NULL DEFAULT false,
    "teaches_intermediate" BOOLEAN NOT NULL DEFAULT true,
    "teaches_advanced" BOOLEAN NOT NULL DEFAULT false,
    "expertise_notes" VARCHAR(255),

    CONSTRAINT "tutor_subjects_pkey" PRIMARY KEY ("tutor_subject_id")
);

-- CreateTable
CREATE TABLE "tutoring_requests" (
    "request_id" SERIAL NOT NULL,
    "student_id" INTEGER NOT NULL,
    "tutor_profile_id" INTEGER NOT NULL,
    "subject_id" INTEGER NOT NULL,
    "topic" VARCHAR(150) NOT NULL,
    "details" TEXT,
    "session_mode" "session_mode_enum" NOT NULL DEFAULT 'Online',
    "location_or_link" VARCHAR(255),
    "preferred_date" DATE NOT NULL,
    "preferred_start_time" TIME(6) NOT NULL,
    "preferred_end_time" TIME(6) NOT NULL,
    "status" "request_status_enum" NOT NULL DEFAULT 'Pending',
    "rejection_reason" VARCHAR(255),
    "cancelled_by" INTEGER,
    "cancellation_reason" VARCHAR(300),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "responded_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "cancelled_at" TIMESTAMP(3),

    CONSTRAINT "tutoring_requests_pkey" PRIMARY KEY ("request_id")
);

-- CreateTable
CREATE TABLE "user_availability" (
    "availability_id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "time_block_id" INTEGER NOT NULL,
    "day_of_week" "day_of_week_enum",
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_availability_pkey" PRIMARY KEY ("availability_id")
);

-- CreateTable
CREATE TABLE "user_profiles" (
    "profile_id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "first_name" VARCHAR(50) NOT NULL,
    "last_name" VARCHAR(50) NOT NULL,
    "college_id" INTEGER,
    "program" VARCHAR(100) NOT NULL,
    "year_level" SMALLINT,
    "learning_goal" TEXT,
    "bio" TEXT,
    "profile_picture" VARCHAR(500),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_profiles_pkey" PRIMARY KEY ("profile_id")
);

-- CreateTable
CREATE TABLE "_ConversationParticipants" (
    "A" INTEGER NOT NULL,
    "B" INTEGER NOT NULL
);

-- CreateIndex
CREATE INDEX "idx_users_status" ON "users"("account_status");

-- CreateIndex
CREATE UNIQUE INDEX "tutor_profiles_user_id_key" ON "tutor_profiles"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "password_reset_tokens_token_hash_key" ON "password_reset_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "idx_reset_user" ON "password_reset_tokens"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "refresh_tokens_token_hash_key" ON "refresh_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "idx_refresh_expires" ON "refresh_tokens"("expires_at");

-- CreateIndex
CREATE INDEX "idx_refresh_user" ON "refresh_tokens"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "colleges_college_code_key" ON "colleges"("college_code");

-- CreateIndex
CREATE UNIQUE INDEX "colleges_college_name_key" ON "colleges"("college_name");

-- CreateIndex
CREATE INDEX "idx_msg_request_sent" ON "messages"("request_id", "sent_at");

-- CreateIndex
CREATE INDEX "idx_msg_sender" ON "messages"("sender_id");

-- CreateIndex
CREATE INDEX "idx_msg_conversation_sent" ON "messages"("conversation_id", "sent_at");

-- CreateIndex
CREATE INDEX "idx_conv_participant_one" ON "conversations"("participant_one", "last_message_at" DESC);

-- CreateIndex
CREATE INDEX "idx_conv_participant_two" ON "conversations"("participant_two", "last_message_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "uq_conversation_participants" ON "conversations"("participant_one", "participant_two");

-- CreateIndex
CREATE INDEX "idx_notif_user_unread" ON "notifications"("user_id", "is_read", "created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_rep_handler" ON "reports"("handled_by");

-- CreateIndex
CREATE INDEX "idx_rep_reported" ON "reports"("reported_user_id");

-- CreateIndex
CREATE INDEX "idx_rep_reporter" ON "reports"("reporter_id");

-- CreateIndex
CREATE INDEX "idx_rep_status" ON "reports"("status");

-- CreateIndex
CREATE INDEX "idx_history_request" ON "request_status_history"("request_id", "changed_at");

-- CreateIndex
CREATE UNIQUE INDEX "reviews_request_id_key" ON "reviews"("request_id");

-- CreateIndex
CREATE INDEX "idx_rev_student" ON "reviews"("student_id");

-- CreateIndex
CREATE INDEX "idx_rev_tutor" ON "reviews"("tutor_profile_id");

-- CreateIndex
CREATE UNIQUE INDEX "subjects_subject_code_key" ON "subjects"("subject_code");

-- CreateIndex
CREATE UNIQUE INDEX "time_blocks_block_name_key" ON "time_blocks"("block_name");

-- CreateIndex
CREATE INDEX "idx_te_subject" ON "tutee_subjects"("subject_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_tutee_subject" ON "tutee_subjects"("user_id", "subject_id");

-- CreateIndex
CREATE INDEX "idx_ts_subject" ON "tutor_subjects"("subject_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_tutor_subject" ON "tutor_subjects"("tutor_profile_id", "subject_id");

-- CreateIndex
CREATE INDEX "idx_req_student_status" ON "tutoring_requests"("student_id", "status");

-- CreateIndex
CREATE INDEX "idx_req_subject" ON "tutoring_requests"("subject_id");

-- CreateIndex
CREATE INDEX "idx_req_tutor_status" ON "tutoring_requests"("tutor_profile_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "uq_req_participants" ON "tutoring_requests"("request_id", "student_id", "tutor_profile_id");

-- CreateIndex
CREATE INDEX "idx_avail_user" ON "user_availability"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "user_profiles_user_id_key" ON "user_profiles"("user_id");

-- CreateIndex
CREATE INDEX "idx_profiles_college" ON "user_profiles"("college_id");

-- CreateIndex
CREATE UNIQUE INDEX "_ConversationParticipants_AB_unique" ON "_ConversationParticipants"("A", "B");

-- CreateIndex
CREATE INDEX "_ConversationParticipants_B_index" ON "_ConversationParticipants"("B");

-- AddForeignKey
ALTER TABLE "tutor_profiles" ADD CONSTRAINT "fk_tutor_user" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "password_reset_tokens" ADD CONSTRAINT "fk_reset_user" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "fk_refresh_user" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "fk_msg_request" FOREIGN KEY ("request_id") REFERENCES "tutoring_requests"("request_id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "fk_msg_conversation" FOREIGN KEY ("conversation_id") REFERENCES "conversations"("conversation_id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "fk_msg_sender" FOREIGN KEY ("sender_id") REFERENCES "users"("user_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "conversations" ADD CONSTRAINT "fk_conv_request" FOREIGN KEY ("request_id") REFERENCES "tutoring_requests"("request_id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "fk_notif_request" FOREIGN KEY ("request_id") REFERENCES "tutoring_requests"("request_id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "fk_notif_user" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "fk_rep_admin" FOREIGN KEY ("handled_by") REFERENCES "users"("user_id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "fk_rep_message" FOREIGN KEY ("message_id") REFERENCES "messages"("message_id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "fk_rep_reported" FOREIGN KEY ("reported_user_id") REFERENCES "users"("user_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "fk_rep_reporter" FOREIGN KEY ("reporter_id") REFERENCES "users"("user_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "fk_rep_review" FOREIGN KEY ("review_id") REFERENCES "reviews"("review_id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "request_status_history" ADD CONSTRAINT "fk_history_request" FOREIGN KEY ("request_id") REFERENCES "tutoring_requests"("request_id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "request_status_history" ADD CONSTRAINT "fk_history_user" FOREIGN KEY ("changed_by") REFERENCES "users"("user_id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "fk_rev_request" FOREIGN KEY ("request_id") REFERENCES "tutoring_requests"("request_id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "fk_rev_student" FOREIGN KEY ("student_id") REFERENCES "users"("user_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "fk_rev_tutor" FOREIGN KEY ("tutor_profile_id") REFERENCES "tutor_profiles"("tutor_profile_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "subjects" ADD CONSTRAINT "fk_subject_creator" FOREIGN KEY ("created_by") REFERENCES "users"("user_id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "tutee_subjects" ADD CONSTRAINT "fk_te_subject" FOREIGN KEY ("subject_id") REFERENCES "subjects"("subject_id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "tutee_subjects" ADD CONSTRAINT "fk_te_user" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "tutor_subjects" ADD CONSTRAINT "fk_ts_subject" FOREIGN KEY ("subject_id") REFERENCES "subjects"("subject_id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "tutor_subjects" ADD CONSTRAINT "fk_ts_tutor" FOREIGN KEY ("tutor_profile_id") REFERENCES "tutor_profiles"("tutor_profile_id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "tutoring_requests" ADD CONSTRAINT "fk_req_student" FOREIGN KEY ("student_id") REFERENCES "users"("user_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "tutoring_requests" ADD CONSTRAINT "fk_req_subject" FOREIGN KEY ("subject_id") REFERENCES "subjects"("subject_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "tutoring_requests" ADD CONSTRAINT "fk_req_tutor" FOREIGN KEY ("tutor_profile_id") REFERENCES "tutor_profiles"("tutor_profile_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "user_availability" ADD CONSTRAINT "fk_avail_block" FOREIGN KEY ("time_block_id") REFERENCES "time_blocks"("time_block_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "user_availability" ADD CONSTRAINT "fk_avail_user" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "user_profiles" ADD CONSTRAINT "fk_profile_college" FOREIGN KEY ("college_id") REFERENCES "colleges"("college_id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "user_profiles" ADD CONSTRAINT "fk_profile_user" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "_ConversationParticipants" ADD CONSTRAINT "_ConversationParticipants_A_fkey" FOREIGN KEY ("A") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_ConversationParticipants" ADD CONSTRAINT "_ConversationParticipants_B_fkey" FOREIGN KEY ("B") REFERENCES "conversations"("conversation_id") ON DELETE CASCADE ON UPDATE CASCADE;

