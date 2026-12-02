import { LegalPage, legalMetadata } from "@/components/marketing/legal-page";
import { SITE } from "@/lib/site";

type Props = { params: Promise<{ locale: "en" | "hi" }> };
export const generateMetadata = async ({ params }: Props) =>
  legalMetadata((await params).locale, "refund");

export default async function RefundPolicyPage({ params }: Props) {
  const { locale } = await params;
  const days = SITE.refundDays;
  return (
    <LegalPage locale={locale} page="refund">
      <p>
        We want you to be happy with your plan. This policy explains when you can get your money
        back. Try our free mock tests and notes before buying to make sure {SITE.name} suits you.
      </p>
      <h2>Plans are one-time purchases</h2>
      <p>
        Plans are paid once and give access for the period shown when you buy. They don&apos;t renew
        automatically, so there is nothing to cancel: access simply ends when the period is over.
      </p>
      <h2>Refund window</h2>
      <ul>
        <li>
          You can ask for a full refund within <strong>{days} days</strong> of purchase, for any
          reason.
        </li>
        <li>
          After {days} days we don&apos;t refund, except where you were charged twice, charged the
          wrong amount, or could not access what you paid for because of a fault on our side.
        </li>
        <li>We offer full refunds only; partial refunds for unused time aren&apos;t available.</li>
      </ul>
      <h2>How to ask</h2>
      <p>
        Email <a href={`mailto:${SITE.email}`}>{SITE.email}</a> or use the{" "}
        <a href={`/${locale}/contact`}>contact form</a> (topic &quot;Payment or plan&quot;) from the
        email address on your account, with your receipt number (RCPT-…). We reply within 2 working
        days.
      </p>
      <h2>What happens next</h2>
      <ul>
        <li>
          Approved refunds go back to the original payment method through Razorpay. Banks usually
          take 5–7 working days to show the money.
        </li>
        <li>Access to the refunded plan ends as soon as the refund is processed.</li>
        <li>Points you used on that order are returned to your points balance.</li>
        <li>
          Referral discounts aren&apos;t paid out as cash, and referral points earned from a
          refunded order are cancelled.
        </li>
      </ul>
      <h2>Failed or pending payments</h2>
      <p>
        If money left your account but the order shows as failed, it is usually confirmed or
        reversed automatically by your bank within 5–7 working days. If not, contact us with the
        payment details and we&apos;ll sort it out.
      </p>
      <h2>Contact</h2>
      <p>
        {SITE.legalName}, {SITE.address}. Email: <a href={`mailto:${SITE.email}`}>{SITE.email}</a>
        {SITE.phone ? `, phone: ${SITE.phone}` : ""}.
      </p>
    </LegalPage>
  );
}
