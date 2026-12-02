-- CreateEnum
CREATE TYPE "leaderboard_period" AS ENUM ('weekly', 'monthly', 'all_time');

-- AlterTable
ALTER TABLE "user_profiles" ADD COLUMN     "hidden_at" TIMESTAMPTZ(3),
ADD COLUMN     "hidden_by_id" UUID,
ADD COLUMN     "hidden_reason" TEXT;

-- CreateTable
CREATE TABLE "leaderboard_entries" (
    "id" UUID NOT NULL,
    "exam_id" UUID NOT NULL,
    "period" "leaderboard_period" NOT NULL,
    "period_start" TIMESTAMPTZ(3) NOT NULL,
    "user_id" UUID NOT NULL,
    "score" DECIMAL(10,2) NOT NULL,
    "rank" INTEGER NOT NULL,
    "tests_taken" INTEGER NOT NULL,
    "computed_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "leaderboard_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_stats" (
    "user_id" UUID NOT NULL,
    "exam_id" UUID NOT NULL,
    "tests_taken" INTEGER NOT NULL,
    "avg_score" DECIMAL(5,2),
    "accuracy" DECIMAL(5,2),
    "best_rank" INTEGER,
    "current_streak" INTEGER NOT NULL DEFAULT 0,
    "last_active_on" DATE,
    "computed_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "user_stats_pkey" PRIMARY KEY ("user_id","exam_id")
);

-- CreateIndex
CREATE INDEX "leaderboard_entries_exam_id_period_period_start_rank_idx" ON "leaderboard_entries"("exam_id", "period", "period_start", "rank");

-- CreateIndex
CREATE INDEX "leaderboard_entries_user_id_idx" ON "leaderboard_entries"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "leaderboard_entries_exam_id_period_period_start_user_id_key" ON "leaderboard_entries"("exam_id", "period", "period_start", "user_id");

-- CreateIndex
CREATE INDEX "user_stats_exam_id_idx" ON "user_stats"("exam_id");

-- AddForeignKey
ALTER TABLE "leaderboard_entries" ADD CONSTRAINT "leaderboard_entries_exam_id_fkey" FOREIGN KEY ("exam_id") REFERENCES "exams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leaderboard_entries" ADD CONSTRAINT "leaderboard_entries_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_stats" ADD CONSTRAINT "user_stats_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_stats" ADD CONSTRAINT "user_stats_exam_id_fkey" FOREIGN KEY ("exam_id") REFERENCES "exams"("id") ON DELETE CASCADE ON UPDATE CASCADE;
