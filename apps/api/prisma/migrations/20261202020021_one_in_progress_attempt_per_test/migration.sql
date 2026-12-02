-- Hand-written: Prisma can't express partial (filtered) unique indexes.
--
-- A student may have at most ONE in-progress attempt per test. Starting a
-- test twice at the same moment (two tabs, double click) can't create two
-- running attempts: the second INSERT fails and the API resumes the first.
-- Submitted attempts are unlimited (retakes), so they're excluded.
CREATE UNIQUE INDEX "test_attempts_one_in_progress_per_user_test"
  ON "test_attempts" ("user_id", "test_id")
  WHERE "status" = 'in_progress';
