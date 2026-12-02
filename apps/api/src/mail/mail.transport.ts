import { Injectable, Logger, type OnModuleDestroy } from "@nestjs/common";
import nodemailer, { type Transporter } from "nodemailer";
import { AppConfigService } from "../config/app-config.service.js";
import { type MailMessage } from "./mail.types.js";

/** Thin wrapper over Nodemailer SMTP. Only the queue worker calls this. */
@Injectable()
export class MailTransport implements OnModuleDestroy {
  private readonly logger = new Logger(MailTransport.name);
  private readonly transporter: Transporter;
  private readonly from: string;

  constructor(config: AppConfigService) {
    const user = config.get("SMTP_USER");
    this.transporter = nodemailer.createTransport({
      host: config.get("SMTP_HOST"),
      port: config.get("SMTP_PORT"),
      secure: config.get("SMTP_SECURE"),
      auth: user ? { user, pass: config.get("SMTP_PASS") } : undefined,
      pool: true,
    });
    this.from = config.get("MAIL_FROM");
  }

  async send(message: MailMessage): Promise<string> {
    const info = await this.transporter.sendMail({
      from: this.from,
      to: message.to,
      subject: message.subject,
      html: message.html,
      text: message.text ?? htmlToText(message.html),
      replyTo: message.replyTo,
      attachments: message.attachments?.map((a) => ({
        filename: a.filename,
        content: Buffer.from(a.contentBase64, "base64"),
        contentType: a.contentType,
      })),
    });
    this.logger.log(`Sent "${message.subject}" (${info.messageId})`);
    return info.messageId;
  }

  onModuleDestroy(): void {
    this.transporter.close();
  }
}

export function htmlToText(html: string): string {
  return html
    .replace(/<(br|\/p|\/div|\/h\d|\/li)\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
