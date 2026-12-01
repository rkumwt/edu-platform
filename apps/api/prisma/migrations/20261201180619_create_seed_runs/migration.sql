-- CreateTable
CREATE TABLE "seed_runs" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "run_count" INTEGER NOT NULL DEFAULT 1,
    "last_run_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "seed_runs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "seed_runs_name_key" ON "seed_runs"("name");
