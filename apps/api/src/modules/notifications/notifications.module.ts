import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";
import { QUEUES } from "../../redis/queue.module.js";
import { BroadcastsService } from "./broadcasts.service.js";
import { NotificationsAdminController } from "./notifications-admin.controller.js";
import { NotificationsController } from "./notifications.controller.js";
import { NotificationsProcessor, RemindersScheduler } from "./notifications.processor.js";
import { PushService } from "./push.service.js";
import { RemindersService } from "./reminders.service.js";

@Module({
  imports: [BullModule.registerQueue({ name: QUEUES.NOTIFICATIONS })],
  controllers: [NotificationsController, NotificationsAdminController],
  providers: [
    PushService,
    BroadcastsService,
    RemindersService,
    NotificationsProcessor,
    RemindersScheduler,
  ],
  exports: [PushService, RemindersScheduler],
})
export class NotificationsModule {}
