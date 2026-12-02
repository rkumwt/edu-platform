-- AlterTable
ALTER TABLE "exams" ADD COLUMN     "faqs" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "pattern" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "summary" TEXT,
ADD COLUMN     "summary_hi" TEXT;
