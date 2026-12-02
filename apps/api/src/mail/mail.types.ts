export interface MailMessage {
  to: string;
  subject: string;
  html: string;
  /** Plain-text alternative; derived from html if omitted. */
  text?: string;
  replyTo?: string;
  /** Small files only (they travel through Redis as base64). */
  attachments?: { filename: string; contentBase64: string; contentType: string }[];
}

export const MAIL_JOB_SEND = "send";
