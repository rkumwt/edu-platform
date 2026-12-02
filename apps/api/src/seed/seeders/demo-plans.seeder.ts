import { type Seeder } from "../seeder.js";

/**
 * Two sample plans so checkout can be tried in development (mock gateway or
 * Razorpay test mode). Real plans and prices are created in the admin panel.
 */
export const demoPlansSeeder: Seeder = {
  name: "demo-plans",
  once: true,
  async run({ prisma, log }) {
    if (process.env.NODE_ENV === "production") {
      log("skipped in production");
      return;
    }
    const exam = await prisma.exam.findUnique({ where: { slug: "rpsc-programmer" } });
    if (!exam) throw new Error("Run the exams seeder first");
    await prisma.plan.createMany({
      skipDuplicates: true,
      data: [
        {
          examId: exam.id,
          slug: "rpsc-programmer-6-months",
          name: "RPSC Programmer — 6 months",
          nameHi: "आरपीएससी प्रोग्रामर — 6 महीने",
          description: "Everything for RPSC Programmer for 6 months.",
          features: [
            "All premium mock tests",
            "All premium notes and PDFs",
            "Detailed solutions and state rank",
          ],
          pricePaise: 49_900,
          durationDays: 180,
          sortOrder: 1,
        },
        {
          examId: null,
          slug: "all-exams-1-year",
          name: "All exams — 1 year",
          nameHi: "सभी परीक्षाएँ — 1 वर्ष",
          description: "Every exam on the platform for a full year.",
          features: ["Every exam, every test", "All notes and PDFs", "Best value"],
          pricePaise: 99_900,
          durationDays: 365,
          sortOrder: 2,
        },
      ],
    });
    log("2 demo plans");
  },
};
