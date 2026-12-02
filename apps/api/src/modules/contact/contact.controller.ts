import { Body, Controller, HttpCode, Logger, Post, Req } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { contactSchema } from "@repo/types";
import { type Request } from "express";
import { Public } from "../auth/decorators/public.decorator.js";
import { createZodDto } from "../../common/pipes/zod-validation.pipe.js";
import { AppConfigService } from "../../config/app-config.service.js";
import { MailService } from "../../mail/mail.service.js";
import { contactMail } from "./contact-mail.js";

class ContactDto extends createZodDto(contactSchema) {}

@ApiTags("contact")
@Controller("public/contact")
export class ContactController {
  private readonly log = new Logger(ContactController.name);

  constructor(
    private readonly mail: MailService,
    private readonly config: AppConfigService,
  ) {}

  /** Contact form → support inbox (reply-to = sender). Nothing is stored. */
  @Public()
  @Throttle({ default: { limit: 5, ttl: 60 * 60_000 } })
  @Post()
  @HttpCode(202)
  async send(@Body() dto: ContactDto, @Req() req: Request) {
    // Honeypot filled → pretend success so bots learn nothing.
    if (dto.website) {
      this.log.warn(`Contact honeypot triggered from ${req.ip}`);
      return { sent: true };
    }
    const { subject, html } = contactMail(dto, {
      ip: req.ip ?? "",
      userAgent: req.get("user-agent") ?? "",
    });
    await this.mail.enqueue({
      to: this.config.get("CONTACT_EMAIL"),
      replyTo: dto.email,
      subject,
      html,
    });
    return { sent: true };
  }
}
