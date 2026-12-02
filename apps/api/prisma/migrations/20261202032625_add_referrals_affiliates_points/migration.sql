-- CreateEnum
CREATE TYPE "referral_status" AS ENUM ('pending', 'qualified', 'rewarded', 'rejected');

-- CreateEnum
CREATE TYPE "point_tx_type" AS ENUM ('earn', 'redeem', 'expire', 'admin_adjust', 'refund');

-- CreateEnum
CREATE TYPE "point_source" AS ENUM ('referral', 'test', 'streak', 'admin', 'profile', 'order');

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "point_value_paise" INTEGER,
ADD COLUMN     "points_released_at" TIMESTAMPTZ(3);

-- CreateTable
CREATE TABLE "referrals" (
    "id" UUID NOT NULL,
    "referrer_id" UUID NOT NULL,
    "referee_id" UUID NOT NULL,
    "code_used" TEXT NOT NULL,
    "status" "referral_status" NOT NULL DEFAULT 'pending',
    "qualified_order_id" UUID,
    "reward_points" INTEGER,
    "hold_until" TIMESTAMPTZ(3),
    "flags" JSONB NOT NULL DEFAULT '{"reasons":[]}',
    "signup_ip" TEXT,
    "signup_user_agent" TEXT,
    "reviewed_by_id" UUID,
    "reviewed_at" TIMESTAMPTZ(3),
    "reject_reason" TEXT,
    "rewarded_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "referrals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "affiliates" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "referee_discount_percent" INTEGER NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "note" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "affiliates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "point_transactions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "points" INTEGER NOT NULL,
    "type" "point_tx_type" NOT NULL,
    "source" "point_source" NOT NULL,
    "reference_id" TEXT,
    "note" TEXT,
    "expires_at" TIMESTAMPTZ(3),
    "remaining" INTEGER NOT NULL DEFAULT 0,
    "allocations" JSONB,
    "reversed_at" TIMESTAMPTZ(3),
    "created_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "point_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "settings" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "updated_by_id" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "settings_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE UNIQUE INDEX "referrals_referee_id_key" ON "referrals"("referee_id");

-- CreateIndex
CREATE UNIQUE INDEX "referrals_qualified_order_id_key" ON "referrals"("qualified_order_id");

-- CreateIndex
CREATE INDEX "referrals_referrer_id_created_at_idx" ON "referrals"("referrer_id", "created_at");

-- CreateIndex
CREATE INDEX "referrals_status_hold_until_idx" ON "referrals"("status", "hold_until");

-- CreateIndex
CREATE INDEX "referrals_signup_ip_created_at_idx" ON "referrals"("signup_ip", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "affiliates_code_key" ON "affiliates"("code");

-- CreateIndex
CREATE INDEX "point_transactions_user_id_created_at_idx" ON "point_transactions"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "point_transactions_user_id_remaining_expires_at_idx" ON "point_transactions"("user_id", "remaining", "expires_at");

-- CreateIndex
CREATE INDEX "point_transactions_expires_at_remaining_idx" ON "point_transactions"("expires_at", "remaining");

-- CreateIndex
CREATE INDEX "point_transactions_reference_id_idx" ON "point_transactions"("reference_id");

-- AddForeignKey
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_referrer_id_fkey" FOREIGN KEY ("referrer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_referee_id_fkey" FOREIGN KEY ("referee_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_qualified_order_id_fkey" FOREIGN KEY ("qualified_order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "point_transactions" ADD CONSTRAINT "point_transactions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "point_transactions" ADD CONSTRAINT "point_transactions_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "settings" ADD CONSTRAINT "settings_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Hand-added: ledger invariants.
ALTER TABLE "point_transactions" ADD CONSTRAINT "point_transactions_points_nonzero" CHECK ("points" <> 0);
ALTER TABLE "point_transactions" ADD CONSTRAINT "point_transactions_remaining_valid" CHECK ("remaining" >= 0 AND "remaining" <= GREATEST("points", 0));
ALTER TABLE "affiliates" ADD CONSTRAINT "affiliates_discount_range" CHECK ("referee_discount_percent" BETWEEN 0 AND 90);

-- Hand-added: users who signed up with a referral code before this table existed.
INSERT INTO "referrals" ("id", "referrer_id", "referee_id", "code_used", "status", "created_at", "updated_at")
SELECT gen_random_uuid(), u."referred_by_user_id", u."id", COALESCE(u."signup_referral_code", ''), 'pending', u."created_at", CURRENT_TIMESTAMP
FROM "users" u
WHERE u."referred_by_user_id" IS NOT NULL;
