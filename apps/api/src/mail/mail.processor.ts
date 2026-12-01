import { Processor, WorkerHost } from "@nestjs/bullmq";
import { type Job } from "bullmq";
import { QUEUES } from "../redis/queue.module.js";
import { MailTransport } from "./mail.transport.js";
import { type MailMessage } from "./mail.types.js";

/**
 * Worker for the mail queue. A thrown error makes BullMQ retry with
 * exponential backoff (see QueueModule defaults), so a Mailpit/SMTP blip
 * doesn't lose emails.
 */
@Processor(QUEUES.MAIL, { concurrency: 5 })
export class MailProcessor extends WorkerHost {
  constructor(private readonly transport: MailTransport) {
    super();
  }

  async process(job: Job<MailMessage>): Promise<{ messageId: string }> {
    const messageId = await this.transport.send(job.data);
    return { messageId };
  }
}
