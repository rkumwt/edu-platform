/**
 * Business details shown in the footer, contact and legal pages and in
 * structured data. Payment gateways (Razorpay) require real values here
 * before going live: set them in .env.
 */
export const SITE = {
  name: process.env.NEXT_PUBLIC_BUSINESS_NAME || "RPSC Exam Prep",
  /** Legal entity name for the policies (e.g. "Acme Edutech Pvt. Ltd."). */
  legalName: process.env.NEXT_PUBLIC_LEGAL_NAME || "RPSC Exam Prep",
  email: process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "support@example.com",
  phone: process.env.NEXT_PUBLIC_SUPPORT_PHONE || "",
  address: process.env.NEXT_PUBLIC_BUSINESS_ADDRESS || "Jaipur, Rajasthan, India",
  /** Days after purchase within which a refund can be requested. */
  refundDays: Number(process.env.NEXT_PUBLIC_REFUND_DAYS) || 7,
  /** Date the legal pages were last changed (YYYY-MM-DD). */
  policiesUpdated: "2026-12-02",
} as const;
