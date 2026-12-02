import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { type PlanDto } from "@repo/types";
import { type Prisma } from "../../generated/prisma/client.js";
import { PrismaService } from "../../prisma/prisma.service.js";
import { uniqueTarget } from "../../prisma/prisma-errors.js";

const include = { exam: { select: { id: true, slug: true, name: true, nameHi: true } } } as const;
type PlanRow = Prisma.PlanGetPayload<{ include: typeof include }>;

export const toPlanDto = (p: PlanRow): PlanDto => ({
  id: p.id,
  slug: p.slug,
  name: p.name,
  nameHi: p.nameHi,
  description: p.description,
  features: p.features as string[],
  pricePaise: p.pricePaise,
  durationDays: p.durationDays,
  exam: p.exam,
});

interface PlanInput {
  examId: string | null;
  name: string;
  nameHi: string;
  slug: string;
  description: string | null;
  features: string[];
  pricePaise: number;
  durationDays: number;
  isActive: boolean;
  sortOrder: number;
}

@Injectable()
export class PlansService {
  constructor(private readonly prisma: PrismaService) {}

  async publicList(examSlug?: string): Promise<PlanDto[]> {
    const plans = await this.prisma.plan.findMany({
      where: {
        isActive: true,
        ...(examSlug ? { OR: [{ exam: { slug: examSlug } }, { examId: null }] } : {}),
      },
      include,
      orderBy: [{ sortOrder: "asc" }, { pricePaise: "asc" }],
    });
    return plans.map(toPlanDto);
  }

  async publicGet(slug: string): Promise<PlanDto> {
    const plan = await this.prisma.plan.findFirst({ where: { slug, isActive: true }, include });
    if (!plan) throw new NotFoundException({ code: "PLAN_NOT_FOUND", message: "Plan not found" });
    return toPlanDto(plan);
  }

  async adminList() {
    const plans = await this.prisma.plan.findMany({
      include: { ...include, _count: { select: { orders: { where: { status: "paid" } } } } },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    });
    return plans.map((p) => ({
      ...toPlanDto(p),
      isActive: p.isActive,
      sortOrder: p.sortOrder,
      paidOrders: p._count.orders,
    }));
  }

  async create(input: PlanInput) {
    return this.unique(() => this.prisma.plan.create({ data: input }));
  }

  /** Price changes only affect new orders; existing orders keep their snapshot. */
  async update(id: string, input: Partial<Omit<PlanInput, "examId">>) {
    const before = await this.prisma.plan.findUnique({ where: { id } });
    if (!before) throw new NotFoundException({ code: "PLAN_NOT_FOUND", message: "Plan not found" });
    const after = await this.unique(() => this.prisma.plan.update({ where: { id }, data: input }));
    return { before, after };
  }

  private async unique<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (err) {
      if (uniqueTarget(err)?.includes("slug"))
        throw new ConflictException({
          code: "SLUG_TAKEN",
          message: "A plan with this slug exists",
        });
      throw err;
    }
  }
}
