import { InjectQueue } from "@nestjs/bullmq";
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from "@nestjs/common";
import {
  type AdminNotificationDto,
  type PaginationQuery,
  type SendNotificationInput,
} from "@repo/types";
import { type Queue } from "bullmq";
import { type AdminPrincipal } from "../admin/access/admin-principal.js";
import { toSkipTake } from "../../common/pagination/pagination.js";
import { type Prisma } from "../../generated/prisma/client.js";
import { PrismaService } from "../../prisma/prisma.service.js";
import { QUEUES } from "../../redis/queue.module.js";
import { PushService } from "./push.service.js";

export const BROADCAST_JOB = "broadcast";
const BATCH = 200;
const CONCURRENCY = 20;

type Target = { audience: "all" | "exam"; examId?: string | null };

@Injectable()
export class BroadcastsService {
  private readonly logger = new Logger(BroadcastsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly push: PushService,
    @InjectQueue(QUEUES.NOTIFICATIONS) private readonly queue: Queue,
  ) {}

  /** Users who'd receive it: subscribed, active, announcements on, in the audience. */
  private audienceWhere(t: Target): Prisma.UserWhereInput {
    return {
      isActive: true,
      deletedAt: null,
      pushSubscriptions: { some: {} },
      NOT: { notificationPrefs: { announcements: false } },
      ...(t.audience === "exam" && t.examId ? { targetExams: { some: { examId: t.examId } } } : {}),
    };
  }

  /** Exam-scoped admins may only message their exams' students. */
  private assertScope(admin: AdminPrincipal, t: Target): void {
    if (admin.examIds === null) return;
    if (t.audience === "all" || !t.examId || !admin.examIds.includes(t.examId)) {
      throw new ForbiddenException({
        code: "EXAM_SCOPE",
        message: "You can only send notifications to students of your exams",
      });
    }
  }

  async reach(admin: AdminPrincipal, t: Target): Promise<{ users: number; devices: number }> {
    this.assertScope(admin, t);
    const where = this.audienceWhere(t);
    const [users, devices] = await Promise.all([
      this.prisma.user.count({ where }),
      this.prisma.pushSubscription.count({ where: { user: where } }),
    ]);
    return { users, devices };
  }

  async create(admin: AdminPrincipal, input: SendNotificationInput): Promise<AdminNotificationDto> {
    if (!this.push.enabled)
      throw new ServiceUnavailableException({
        code: "PUSH_DISABLED",
        message: "Push notifications are not configured on this server (VAPID keys missing)",
      });
    this.assertScope(admin, input);
    if (input.audience === "exam") {
      const exam = await this.prisma.exam.findUnique({ where: { id: input.examId! } });
      if (!exam)
        throw new BadRequestException({ code: "EXAM_NOT_FOUND", message: "Exam not found" });
    }
    const row = await this.prisma.notificationBroadcast.create({
      data: {
        title: input.title,
        body: input.body,
        url: input.url ?? null,
        audience: input.audience,
        examId: input.audience === "exam" ? input.examId! : null,
        sentById: admin.userId,
      },
      include: INCLUDE,
    });
    await this.queue.add(BROADCAST_JOB, { broadcastId: row.id }, { jobId: `broadcast-${row.id}` });
    return toDto(row);
  }

  async list(q: PaginationQuery) {
    const [rows, total] = await Promise.all([
      this.prisma.notificationBroadcast.findMany({
        orderBy: { createdAt: "desc" },
        include: INCLUDE,
        ...toSkipTake(q),
      }),
      this.prisma.notificationBroadcast.count(),
    ]);
    return { items: rows.map(toDto), total };
  }

  /** Worker: sends to every recipient in batches, updating counters as it goes. */
  async run(broadcastId: string): Promise<void> {
    const b = await this.prisma.notificationBroadcast.findUnique({ where: { id: broadcastId } });
    if (!b || b.status === "sent") return;
    const where = this.audienceWhere(b);
    const recipients = await this.prisma.user.count({ where });
    await this.prisma.notificationBroadcast.update({
      where: { id: b.id },
      data: { status: "sending", recipients, delivered: 0, failed: 0 },
    });
    const payload = { title: b.title, body: b.body, url: b.url ?? undefined, tag: `b-${b.id}` };

    let cursor: string | undefined;
    for (;;) {
      const users = await this.prisma.user.findMany({
        where,
        select: { id: true },
        orderBy: { id: "asc" },
        take: BATCH,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      });
      if (!users.length) break;
      cursor = users.at(-1)!.id;

      let delivered = 0;
      let failed = 0;
      for (let i = 0; i < users.length; i += CONCURRENCY) {
        const results = await Promise.all(
          users
            .slice(i, i + CONCURRENCY)
            .map((u) => this.push.sendToUser(u.id, payload, "announcements")),
        );
        for (const r of results) {
          delivered += r.delivered;
          failed += r.failed;
        }
      }
      await this.prisma.notificationBroadcast.update({
        where: { id: b.id },
        data: { delivered: { increment: delivered }, failed: { increment: failed } },
      });
    }
    await this.prisma.notificationBroadcast.update({
      where: { id: b.id },
      data: { status: "sent", completedAt: new Date() },
    });
    this.logger.log({ broadcastId, recipients }, "Broadcast sent");
  }
}

const INCLUDE = {
  exam: { select: { id: true, name: true } },
  sentBy: { select: { id: true, email: true, profile: { select: { fullName: true } } } },
} as const;

type Row = Prisma.NotificationBroadcastGetPayload<{ include: typeof INCLUDE }>;

function toDto(r: Row): AdminNotificationDto {
  return {
    id: r.id,
    title: r.title,
    body: r.body,
    url: r.url,
    audience: r.audience,
    exam: r.exam,
    status: r.status,
    recipients: r.recipients,
    delivered: r.delivered,
    failed: r.failed,
    sentBy: r.sentBy
      ? { id: r.sentBy.id, name: r.sentBy.profile?.fullName ?? r.sentBy.email }
      : null,
    createdAt: r.createdAt.toISOString(),
    completedAt: r.completedAt?.toISOString() ?? null,
  };
}
