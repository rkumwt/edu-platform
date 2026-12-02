import { LegalPage, legalMetadata } from "@/components/marketing/legal-page";
import { SITE } from "@/lib/site";

type Props = { params: Promise<{ locale: "en" | "hi" }> };
export const generateMetadata = async ({ params }: Props) =>
  legalMetadata((await params).locale, "terms");

export default async function TermsPage({ params }: Props) {
  const { locale } = await params;
  return (
    <LegalPage locale={locale} page="terms">
      <p>
        These terms are an agreement between you and {SITE.legalName} (&quot;we&quot;) for using{" "}
        {SITE.name}. By creating an account or buying a plan you accept them, together with our{" "}
        <a href={`/${locale}/privacy`}>privacy policy</a> and{" "}
        <a href={`/${locale}/refund-policy`}>refund policy</a>.
      </p>
      <h2>Not an official body</h2>
      <p>
        {SITE.name} is an independent preparation platform. We are not connected with the Rajasthan
        Public Service Commission, the Rajasthan Staff Selection Board, DoIT&amp;C or any government
        body. Always rely on official notifications for exam dates, eligibility, syllabus and
        pattern.
      </p>
      <h2>Your account</h2>
      <ul>
        <li>
          Give accurate details and keep your password safe. You are responsible for activity on
          your account.
        </li>
        <li>
          One account per person. Accounts are personal and may not be shared, sold or transferred.
        </li>
        <li>
          Choose a username that isn&apos;t offensive or misleading; we may change or hide one that
          is.
        </li>
      </ul>
      <h2>Acceptable use</h2>
      <p>You agree not to:</p>
      <ul>
        <li>copy, record, resell or publish our questions, notes or PDFs;</li>
        <li>share login access, or use bots or scripts to access the service;</li>
        <li>create fake accounts or misuse the referral programme;</li>
        <li>try to break, overload or get around the security of the service;</li>
        <li>post anything unlawful, abusive or misleading on your public profile.</li>
      </ul>
      <p>
        We may suspend or close accounts that break these rules. Where the breach is serious (for
        example, reselling content), no refund is due.
      </p>
      <h2>Content</h2>
      <p>
        All content on {SITE.name} belongs to us or our licensors and is for your personal,
        non-commercial study. We review content carefully, but mistakes can happen: report errors
        through the contact form and we&apos;ll fix them. Mock test scores and ranks indicate your
        preparation only and don&apos;t predict exam results.
      </p>
      <h2>Plans and payments</h2>
      <ul>
        <li>
          Prices are in Indian rupees and shown before you pay. Payments are processed by Razorpay.
        </li>
        <li>
          A plan gives access to the content listed for it, for the period shown. Plans don&apos;t
          renew automatically.
        </li>
        <li>
          We may change prices or plans in future; this won&apos;t affect plans you have already
          bought.
        </li>
        <li>
          Refunds follow our <a href={`/${locale}/refund-policy`}>refund policy</a>.
        </li>
      </ul>
      <h2>Points and referrals</h2>
      <ul>
        <li>
          Points have no cash value, can&apos;t be transferred or withdrawn, and can only be used
          for discounts on plans, up to the limit shown at checkout.
        </li>
        <li>Points expire after the period shown in your points history.</li>
        <li>
          Referral rewards are paid after the referred friend&apos;s purchase passes the refund
          window. Suspicious referrals may be reviewed, held or cancelled.
        </li>
        <li>
          We may change or end the points and referral programme with notice; points already earned
          stay usable until they expire.
        </li>
      </ul>
      <h2>Availability</h2>
      <p>
        We aim to keep {SITE.name} available at all times, but it may occasionally be unavailable
        for maintenance or reasons outside our control. If an outage stops you from using a paid
        plan for a significant time, contact us and we&apos;ll extend it.
      </p>
      <h2>Liability</h2>
      <p>
        To the extent the law allows, the service is provided &quot;as is&quot;, and our total
        liability for any claim is limited to the amount you paid us in the 12 months before the
        claim. We aren&apos;t liable for indirect losses such as exam outcomes or lost
        opportunities.
      </p>
      <h2>Changes, law and disputes</h2>
      <p>
        We may update these terms; we&apos;ll post the new version here and tell you of significant
        changes. These terms are governed by the laws of India, and courts at Jaipur, Rajasthan have
        jurisdiction. Please contact us first so we can try to resolve any issue:{" "}
        <a href={`mailto:${SITE.email}`}>{SITE.email}</a>, {SITE.address}.
      </p>
    </LegalPage>
  );
}
