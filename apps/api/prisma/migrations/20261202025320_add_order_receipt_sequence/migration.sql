-- Hand-written: Prisma doesn't model standalone sequences.
--
-- Receipt numbers ("RCPT-000001") are given only to PAID orders, in the
-- order they were paid, without gaps from abandoned checkouts (unlike the
-- order id). A sequence is concurrency-safe; a rolled-back fulfilment can
-- leave a gap, which is acceptable for receipts (not tax invoices yet).
CREATE SEQUENCE IF NOT EXISTS "order_receipt_seq"
  AS BIGINT
  START WITH 1
  INCREMENT BY 1
  NO CYCLE;
