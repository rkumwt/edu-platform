/** Totals for an order, in integer paise. Discounts can't push it below zero. */
export function orderTotals(input: {
  basePaise: number;
  discountPaise?: number;
  pointsDiscountPaise?: number;
  taxPaise?: number;
}) {
  const discountPaise = Math.min(input.discountPaise ?? 0, input.basePaise);
  const pointsDiscountPaise = Math.min(
    input.pointsDiscountPaise ?? 0,
    input.basePaise - discountPaise,
  );
  const taxPaise = input.taxPaise ?? 0;
  return {
    basePaise: input.basePaise,
    discountPaise,
    pointsDiscountPaise,
    taxPaise,
    amountPaise: input.basePaise - discountPaise - pointsDiscountPaise + taxPaise,
  };
}

const DAY_MS = 86_400_000;

/**
 * When a new subscription runs: buying again while still subscribed to the
 * same coverage extends from the current end (no lost days); otherwise it
 * starts now.
 */
export function subscriptionWindow(
  now: Date,
  currentEnd: Date | null,
  durationDays: number,
): { startsAt: Date; endsAt: Date } {
  const startsAt = currentEnd && currentEnd > now ? currentEnd : now;
  return { startsAt, endsAt: new Date(startsAt.getTime() + durationDays * DAY_MS) };
}
