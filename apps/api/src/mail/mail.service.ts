import { InjectQueue } from "@nestjs/bullmq";
import { Injectable } from "@nestjs/common";
import { type Job, Queue } from "bullmq";
import { QUEUES } from "../redis/queue.module.js";
import { MAIL_JOB_SEND, type MailMessage } from "./mail.types.js";

/**
 * What feature code calls. Emails are never sent inline in a request:
 * they're queued and sent by MailProcessor, so a slow SMTP server can't
 * slow down or fail an API call.
 */
@Injectable()
export class MailService {
  constructor(@InjectQueue(QUEUES.MAIL) private readonly queue: Queue<MailMessage>) {}

  /**
   * @param dedupeId optional stable id (e.g. "verify-email:<userId>:<tokenId>")
   *   so the same email isn't queued twice.
   */
  async enqueue(message: MailMessage, dedupeId?: string): Promise<Job<MailMessage>> {
    return this.queue.add(MAIL_JOB_SEND, message, dedupeId ? { jobId: dedupeId } : undefined);
  }
}
