export interface MailMessage {
  to: string;
  subject: string;
  html: string;
  /** Plain-text alternative; derived from html if omitted. */
  text?: string;
  replyTo?: string;
}

export const MAIL_JOB_SEND = "send";
