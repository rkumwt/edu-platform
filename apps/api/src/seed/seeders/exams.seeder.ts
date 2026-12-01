import { type Seeder } from "../seeder.js";

/** Reference data: upserted on every run, so edits here propagate. */
export const EXAMS = [
  { slug: "rpsc-programmer", name: "RPSC Programmer", nameHi: "आरपीएससी प्रोग्रामर", sortOrder: 1 },
  {
    slug: "rpsc-acp",
    name: "RPSC Assistant Computer Programmer",
    nameHi: "आरपीएससी सहायक कंप्यूटर प्रोग्रामर",
    sortOrder: 2,
  },
  {
    slug: "doit-informatics-assistant",
    name: "DoIT Informatics Assistant",
    nameHi: "डीओआईटी सूचना सहायक",
    sortOrder: 3,
  },
] as const;

export const examsSeeder: Seeder = {
  name: "exams",
  async run({ prisma, log }) {
    for (const exam of EXAMS) {
      // Don't touch isActive on update: an admin may have deactivated an exam.
      await prisma.exam.upsert({
        where: { slug: exam.slug },
        create: exam,
        update: { name: exam.name, nameHi: exam.nameHi, sortOrder: exam.sortOrder },
      });
    }
    log(`${EXAMS.length} exams upserted`);
  },
};
