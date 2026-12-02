import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service.js";
import { uniqueTarget } from "../../prisma/prisma-errors.js";

interface AffiliateInput {
  name: string;
  code: string;
  refereeDiscountPercent: number;
  isActive: boolean;
  note: string | null;
}

/** Promo codes for creators/coaching centres: a first-purchase discount, no payouts. */
@Injectable()
export class AffiliatesService {
  constructor(private readonly prisma: PrismaService) {}

  async list() {
    const affiliates = await this.prisma.affiliate.findMany({ orderBy: { createdAt: "desc" } });
    const codes = affiliates.map((a) => a.code);
    const [signups, paid] = await Promise.all([
      this.prisma.user.groupBy({
        by: ["signupReferralCode"],
        where: { signupReferralCode: { in: codes } },
        _count: true,
      }),
      this.prisma.order.groupBy({
        by: ["referralCodeUsed"],
        where: { referralCodeUsed: { in: codes }, status: "paid" },
        _count: true,
        _sum: { amountPaise: true },
      }),
    ]);
    return affiliates.map((a) => {
      const p = paid.find((x) => x.referralCodeUsed === a.code);
      return {
        ...a,
        signups: signups.find((x) => x.signupReferralCode === a.code)?._count ?? 0,
        paidOrders: p?._count ?? 0,
        revenuePaise: p?._sum.amountPaise ?? 0,
      };
    });
  }

  async create(input: AffiliateInput) {
    // Codes share one namespace with students' referral codes.
    const clash = await this.prisma.user.findUnique({
      where: { referralCode: input.code },
      select: { id: true },
    });
    if (clash)
      throw new ConflictException({
        code: "CODE_TAKEN",
        message: "A student already uses this code",
      });
    try {
      return await this.prisma.affiliate.create({ data: input });
    } catch (err) {
      if (uniqueTarget(err))
        throw new ConflictException({ code: "CODE_TAKEN", message: "This code already exists" });
      throw err;
    }
  }

  async update(id: string, input: Partial<Omit<AffiliateInput, "code">>) {
    const before = await this.prisma.affiliate.findUnique({ where: { id } });
    if (!before) throw new NotFoundException({ code: "NOT_FOUND", message: "Affiliate not found" });
    const after = await this.prisma.affiliate.update({ where: { id }, data: input });
    return { before, after };
  }
}
