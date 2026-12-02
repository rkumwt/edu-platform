import { LegalPage, legalMetadata } from "@/components/marketing/legal-page";
import { SITE } from "@/lib/site";

type Props = { params: Promise<{ locale: "en" | "hi" }> };
export const generateMetadata = async ({ params }: Props) =>
  legalMetadata((await params).locale, "privacy");

export default async function PrivacyPage({ params }: Props) {
  const { locale } = await params;
  return (
    <LegalPage locale={locale} page="privacy">
      <p>
        This policy explains what personal data {SITE.legalName} (&quot;we&quot;) collects when you
        use {SITE.name}, why, and the choices you have. We process personal data in line with the
        Digital Personal Data Protection Act, 2023 and other applicable Indian law.
      </p>
      <h2>What we collect</h2>
      <ul>
        <li>
          <strong>Account details:</strong> name, email, password (stored only as a secure hash),
          username, and optionally phone, district, city, qualification, bio, photo and target
          exams.
        </li>
        <li>
          <strong>Study activity:</strong> tests you attempt, your answers, scores, ranks and the
          notes and PDFs you open.
        </li>
        <li>
          <strong>Purchases:</strong> plans bought, amounts, receipts and refund records. Card, UPI
          and bank details are entered on Razorpay&apos;s secure checkout and are never stored by
          us.
        </li>
        <li>
          <strong>Referrals and points:</strong> who invited you, whom you invited, and your points
          history.
        </li>
        <li>
          <strong>Technical data:</strong> IP address, browser and device type, used for signing you
          in securely, preventing fraud and abuse, and troubleshooting.
        </li>
        <li>
          <strong>Messages:</strong> what you send us through the contact form or by email.
        </li>
      </ul>
      <h2>How we use it</h2>
      <ul>
        <li>To provide your account, tests, results, ranks and purchased plans.</li>
        <li>To process payments and refunds, and issue receipts.</li>
        <li>
          To send service emails (verification, password reset, receipts). We don&apos;t send
          marketing email without your consent.
        </li>
        <li>To run the referral programme, including checks for fake or duplicate accounts.</li>
        <li>To keep the service secure and improve content and features.</li>
        <li>To meet legal, tax and accounting obligations.</li>
      </ul>
      <h2>Public profile and leaderboards</h2>
      <p>
        If your profile is public, other people can see your name, username, photo and the details
        you choose to show. Under Settings → Privacy you can make your profile private, hide your
        scores or district, or appear as &quot;anonymous&quot; on leaderboards. We never show your
        email or phone publicly.
      </p>
      <h2>Who we share it with</h2>
      <p>
        We don&apos;t sell your data. We share it only with service providers who help us run{" "}
        {SITE.name}:
      </p>
      <ul>
        <li>Razorpay, to process payments and refunds;</li>
        <li>our hosting, storage and email providers, to run the site and send emails;</li>
        <li>Google, only if you choose to sign in with Google;</li>
        <li>authorities, when the law requires it.</li>
      </ul>
      <h2>Cookies</h2>
      <p>
        We use only cookies needed for the site to work: to keep you signed in, remember your
        language, and remember a referral code for 30 days. We don&apos;t use advertising or
        third-party tracking cookies.
      </p>
      <h2>How long we keep it</h2>
      <p>
        We keep your data while your account is active. If you delete your account (Settings →
        Delete account), we deactivate it immediately, hide your profile and sign you out
        everywhere. Purchase and tax records are kept as long as the law requires. To have the rest
        of your data erased, write to us at the address below.
      </p>
      <h2>Your rights</h2>
      <p>
        You can access and correct most of your data in your profile and settings. You may also ask
        us for a copy of your data, its correction or erasure, or withdraw consent, by emailing{" "}
        <a href={`mailto:${SITE.email}`}>{SITE.email}</a>. We reply within 30 days.
      </p>
      <h2>Security</h2>
      <p>
        We use encrypted connections, hashed passwords, short-lived sessions and access controls
        with two-factor authentication for staff. No system is perfectly secure, so please use a
        strong, unique password.
      </p>
      <h2>Children</h2>
      <p>
        {SITE.name} is meant for exam aspirants aged 18 or over. If you are under 18, use it only
        with a parent&apos;s or guardian&apos;s consent.
      </p>
      <h2>Changes and contact</h2>
      <p>
        We&apos;ll post changes on this page and update the date above; for significant changes
        we&apos;ll also email you. Grievance officer / contact: {SITE.legalName}, {SITE.address}.
        Email: <a href={`mailto:${SITE.email}`}>{SITE.email}</a>
        {SITE.phone ? `, phone: ${SITE.phone}` : ""}.
      </p>
    </LegalPage>
  );
}
