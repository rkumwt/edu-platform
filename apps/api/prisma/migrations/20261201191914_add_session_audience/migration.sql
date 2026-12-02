-- CreateEnum
CREATE TYPE "session_audience" AS ENUM ('user', 'admin');

-- AlterTable
ALTER TABLE "refresh_tokens" ADD COLUMN     "audience" "session_audience" NOT NULL DEFAULT 'user';

-- CreateIndex
CREATE INDEX "refresh_tokens_user_id_audience_revoked_at_idx" ON "refresh_tokens"("user_id", "audience", "revoked_at");
