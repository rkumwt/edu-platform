-- Hand-written: Prisma doesn't model standalone sequences.
--
-- Source of users.public_id ("RPX-100001", "RPX-100002", ...). A sequence
-- (not MAX()+1) is safe under concurrent signups. Starting at 100001 keeps
-- every id the same length for a long time and doesn't reveal user counts
-- in the low hundreds. Gaps are fine (rolled-back inserts consume values).
CREATE SEQUENCE IF NOT EXISTS "user_public_id_seq"
  AS BIGINT
  START WITH 100001
  INCREMENT BY 1
  NO CYCLE;
