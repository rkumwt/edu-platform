import { BullModule } from "@nestjs/bullmq";
import { Global, Module } from "@nestjs/common";
import { QUEUES } from "../redis/queue.module.js";
import { MailProcessor } from "./mail.processor.js";
import { MailService } from "./mail.service.js";
import { MailTransport } from "./mail.transport.js";

@Global()
@Module({
  imports: [BullModule.registerQueue({ name: QUEUES.MAIL })],
  providers: [MailService, MailTransport, MailProcessor],
  exports: [MailService],
})
export class MailModule {}
