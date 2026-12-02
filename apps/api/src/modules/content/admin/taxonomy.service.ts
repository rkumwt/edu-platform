import { ConflictException, Injectable } from "@nestjs/common";
import { type AdminPrincipal } from "../../admin/access/admin-principal.js";
import { assertExamAccess, examScopeWhere } from "../../admin/access/exam-scope.js";
import { PrismaService } from "../../../prisma/prisma.service.js";
import { uniqueTarget } from "../../../prisma/prisma-errors.js";
import { notFound } from "./content-helpers.js";

type SubjectInput = {
  examId: string;
  name: string;
  nameHi: string;
  slug: string;
  sortOrder: number;
};
type TopicInput = {
  subjectId: string;
  name: string;
  nameHi: string;
  slug: string;
  sortOrder: number;
};

const slugTaken = () =>
  new ConflictException({ code: "SLUG_TAKEN", message: "That slug is already used here" });
const inUse = (what: string) =>
  new ConflictException({
    code: "IN_USE",
    message: `This ${what} still has content; move or delete it first`,
  });

/** Subjects and topics: the exam's syllabus tree. Structural, so no review workflow. */
@Injectable()
export class TaxonomyService {
  constructor(private readonly prisma: PrismaService) {}

  async tree(admin: AdminPrincipal, examId?: string) {
    if (examId) assertExamAccess(admin, examId);
    return this.prisma.subject.findMany({
      where: { ...examScopeWhere(admin), ...(examId ? { examId } : {}) },
      include: { topics: { orderBy: [{ sortOrder: "asc" }, { name: "asc" }] } },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    });
  }

  async createSubject(admin: AdminPrincipal, input: SubjectInput) {
    assertExamAccess(admin, input.examId);
    return this.unique(() => this.prisma.subject.create({ data: input }));
  }

  async updateSubject(
    admin: AdminPrincipal,
    id: string,
    input: Partial<Omit<SubjectInput, "examId">>,
  ) {
    const before = await this.subject(admin, id);
    const after = await this.unique(() =>
      this.prisma.subject.update({ where: { id }, data: input }),
    );
    return { before, after };
  }

  async deleteSubject(admin: AdminPrincipal, id: string) {
    const subject = await this.subject(admin, id);
    const [topics, notes, files, questions] = await Promise.all([
      this.prisma.topic.count({ where: { subjectId: id } }),
      this.prisma.note.count({ where: { subjectId: id } }),
      this.prisma.contentFile.count({ where: { subjectId: id } }),
      this.prisma.question.count({ where: { subjectId: id } }),
    ]);
    if (topics + notes + files + questions > 0) throw inUse("subject");
    await this.prisma.subject.delete({ where: { id } });
    return subject;
  }

  async createTopic(admin: AdminPrincipal, input: TopicInput) {
    await this.subject(admin, input.subjectId);
    return this.unique(() => this.prisma.topic.create({ data: input }));
  }

  async updateTopic(
    admin: AdminPrincipal,
    id: string,
    input: Partial<Omit<TopicInput, "subjectId">>,
  ) {
    const before = await this.topic(admin, id);
    const after = await this.unique(() => this.prisma.topic.update({ where: { id }, data: input }));
    return { before, after };
  }

  async deleteTopic(admin: AdminPrincipal, id: string) {
    const topic = await this.topic(admin, id);
    const [notes, files, questions] = await Promise.all([
      this.prisma.note.count({ where: { topicId: id } }),
      this.prisma.contentFile.count({ where: { topicId: id } }),
      this.prisma.question.count({ where: { topicId: id } }),
    ]);
    if (notes + files + questions > 0) throw inUse("topic");
    await this.prisma.topic.delete({ where: { id } });
    return topic;
  }

  private async subject(admin: AdminPrincipal, id: string) {
    const s = await this.prisma.subject.findUnique({ where: { id } });
    if (!s) throw notFound("Subject");
    assertExamAccess(admin, s.examId);
    return s;
  }

  private async topic(admin: AdminPrincipal, id: string) {
    const t = await this.prisma.topic.findUnique({
      where: { id },
      include: { subject: { select: { examId: true } } },
    });
    if (!t) throw notFound("Topic");
    assertExamAccess(admin, t.subject.examId);
    return t;
  }

  private async unique<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (err) {
      if (uniqueTarget(err)?.includes("slug")) throw slugTaken();
      throw err;
    }
  }
}
