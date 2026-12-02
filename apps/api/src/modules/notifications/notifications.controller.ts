import { Body, Controller, Get, HttpCode, Post, Put, Req } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import {
  notificationPreferencesSchema,
  pushSubscriptionSchema,
  unsubscribePushSchema,
} from "@repo/types";
import { type Request } from "express";
import { type AuthUser } from "../auth/auth.types.js";
import { CurrentUser } from "../auth/decorators/current-user.decorator.js";
import { Public } from "../auth/decorators/public.decorator.js";
import { requestMeta } from "../auth/request-meta.js";
import { createZodDto } from "../../common/pipes/zod-validation.pipe.js";
import { RemindersScheduler } from "./notifications.processor.js";
import { PushService } from "./push.service.js";

class SubscribeDto extends createZodDto(pushSubscriptionSchema) {}
class UnsubscribeDto extends createZodDto(unsubscribePushSchema) {}
class PreferencesDto extends createZodDto(notificationPreferencesSchema) {}

@ApiTags("notifications")
@Controller()
export class NotificationsController {
  constructor(
    private readonly push: PushService,
    private readonly scheduler: RemindersScheduler,
  ) {}

  /** The VAPID public key the browser needs to subscribe (null = push disabled). */
  @Public()
  @Get("public/push/status")
  status() {
    return this.push.status();
  }

  @Post("me/push/subscriptions")
  @HttpCode(201)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async subscribe(@CurrentUser() user: AuthUser, @Body() dto: SubscribeDto, @Req() req: Request) {
    await this.push.subscribe(user.id, dto, requestMeta(req).userAgent);
    return this.push.preferences(user.id);
  }

  @Post("me/push/unsubscribe")
  @HttpCode(200)
  async unsubscribe(@CurrentUser() user: AuthUser, @Body() dto: UnsubscribeDto) {
    await this.push.unsubscribe(user.id, dto.endpoint);
    return this.push.preferences(user.id);
  }

  /** Sends a sample notification to all of the user's devices. */
  @Post("me/push/test")
  @HttpCode(202)
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  async test(@CurrentUser() user: AuthUser) {
    const prefs = await this.push.preferences(user.id);
    await this.scheduler.sendTo({
      userId: user.id,
      category: null,
      payload: {
        title: "Notifications are on ✓",
        body: "You'll get test reminders and important updates here.",
        url: "/en/settings",
        tag: "test",
      },
    });
    return { queued: true, devices: prefs.devices };
  }

  @Get("me/notifications/preferences")
  preferences(@CurrentUser() user: AuthUser) {
    return this.push.preferences(user.id);
  }

  @Put("me/notifications/preferences")
  updatePreferences(@CurrentUser() user: AuthUser, @Body() dto: PreferencesDto) {
    return this.push.updatePreferences(user.id, dto);
  }
}
