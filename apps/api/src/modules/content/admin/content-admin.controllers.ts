import {
  Body,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import {
  contentListQuerySchema,
  fileMetaSchema,
  fileUpdateSchema,
  noteInputSchema,
  noteUpdateSchema,
  PDF_MAX_BYTES,
  questionInputSchema,
  questionUpdateSchema,
  subjectInputSchema,
  subjectUpdateSchema,
  testInputSchema,
  testQuestionsSchema,
  testUpdateSchema,
  topicInputSchema,
  topicUpdateSchema,
  workflowActionSchema,
} from "@repo/types";
import { type Request, type Response } from "express";
import { z } from "zod";
import { type AdminPrincipal } from "../../admin/access/admin-principal.js";
import {
  AdminController,
  Audit,
  CurrentAdmin,
  RequirePermissions,
} from "../../admin/access/decorators.js";
import { setAudit } from "../../admin/audit/audit.service.js";
import { Paginated } from "../../../common/pagination/pagination.js";
import {
  createZodDto,
  toValidationIssues,
  ValidationException,
} from "../../../common/pipes/zod-validation.pipe.js";
import { FilesAdminService } from "./files-admin.service.js";
import { NotesAdminService } from "./notes-admin.service.js";
import { IMPORT_MAX_BYTES, IMPORT_TEMPLATE_CSV } from "./question-import.js";
import { QuestionsAdminService } from "./questions-admin.service.js";
import { TaxonomyService } from "./taxonomy.service.js";
import { TestsAdminService } from "./tests-admin.service.js";

class ListDto extends createZodDto(contentListQuerySchema) {}
class WorkflowDto extends createZodDto(workflowActionSchema) {}
class ExamQueryDto extends createZodDto(z.object({ examId: z.uuid().optional() })) {}
class SubjectDto extends createZodDto(subjectInputSchema) {}
class SubjectUpdateDto extends createZodDto(subjectUpdateSchema) {}
class TopicDto extends createZodDto(topicInputSchema) {}
class TopicUpdateDto extends createZodDto(topicUpdateSchema) {}
class NoteDto extends createZodDto(noteInputSchema) {}
class NoteUpdateDto extends createZodDto(noteUpdateSchema) {}
class FileUpdateDto extends createZodDto(fileUpdateSchema) {}
class QuestionDto extends createZodDto(questionInputSchema) {}
class QuestionUpdateDto extends createZodDto(questionUpdateSchema) {}
class TestDto extends createZodDto(testInputSchema) {}
class TestUpdateDto extends createZodDto(testUpdateSchema) {}
class TestQuestionsDto extends createZodDto(testQuestionsSchema) {}
class ImportQueryDto extends createZodDto(
  z.object({ examId: z.uuid(), dryRun: z.enum(["true", "false"]).default("true") }),
) {}

interface Upload {
  buffer: Buffer;
  size: number;
  originalname: string;
}

/**
 * Workflow endpoints only need *some* content permission at the route; the
 * service checks the exact one (submit = content.manage, publish/reject/
 * unpublish = content.publish), so a publisher without content.manage can
 * still review.
 */
function assertAnyContentPermission(admin: AdminPrincipal) {
  if (!admin.permissions.has("content.manage") && !admin.permissions.has("content.publish")) {
    throw new ForbiddenException({
      code: "MISSING_PERMISSION",
      message: "You don't have permission to do this",
    });
  }
}

@AdminController("content/subjects")
@RequirePermissions("content.manage")
export class SubjectsAdminController {
  constructor(private readonly taxonomy: TaxonomyService) {}

  @Get()
  tree(@CurrentAdmin() admin: AdminPrincipal, @Query() q: ExamQueryDto) {
    return this.taxonomy.tree(admin, q.examId);
  }

  @Post()
  @Audit("subject.create", "subject")
  async create(
    @CurrentAdmin() admin: AdminPrincipal,
    @Body() dto: SubjectDto,
    @Req() req: Request,
  ) {
    const s = await this.taxonomy.createSubject(admin, dto);
    setAudit(req, { entityId: s.id, after: s });
    return s;
  }

  @Patch(":id")
  @Audit("subject.update", "subject")
  async update(
    @CurrentAdmin() admin: AdminPrincipal,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: SubjectUpdateDto,
    @Req() req: Request,
  ) {
    const r = await this.taxonomy.updateSubject(admin, id, dto);
    setAudit(req, { entityId: id, ...r });
    return r.after;
  }

  @Delete(":id")
  @HttpCode(204)
  @Audit("subject.delete", "subject")
  async remove(
    @CurrentAdmin() admin: AdminPrincipal,
    @Param("id", ParseUUIDPipe) id: string,
    @Req() req: Request,
  ) {
    setAudit(req, { entityId: id, before: await this.taxonomy.deleteSubject(admin, id) });
  }

  @Post("topics")
  @Audit("topic.create", "topic")
  async createTopic(
    @CurrentAdmin() admin: AdminPrincipal,
    @Body() dto: TopicDto,
    @Req() req: Request,
  ) {
    const t = await this.taxonomy.createTopic(admin, dto);
    setAudit(req, { entityId: t.id, after: t });
    return t;
  }

  @Patch("topics/:id")
  @Audit("topic.update", "topic")
  async updateTopic(
    @CurrentAdmin() admin: AdminPrincipal,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: TopicUpdateDto,
    @Req() req: Request,
  ) {
    const r = await this.taxonomy.updateTopic(admin, id, dto);
    setAudit(req, { entityId: id, ...r });
    return r.after;
  }

  @Delete("topics/:id")
  @HttpCode(204)
  @Audit("topic.delete", "topic")
  async removeTopic(
    @CurrentAdmin() admin: AdminPrincipal,
    @Param("id", ParseUUIDPipe) id: string,
    @Req() req: Request,
  ) {
    setAudit(req, { entityId: id, before: await this.taxonomy.deleteTopic(admin, id) });
  }
}

@AdminController("content/notes")
export class NotesAdminController {
  constructor(private readonly notes: NotesAdminService) {}

  @Get()
  @RequirePermissions("content.manage")
  async list(@CurrentAdmin() admin: AdminPrincipal, @Query() q: ListDto) {
    const { items, total } = await this.notes.list(admin, q);
    return new Paginated(items, total, q);
  }

  @Get(":id")
  @RequirePermissions("content.manage")
  get(@CurrentAdmin() admin: AdminPrincipal, @Param("id", ParseUUIDPipe) id: string) {
    return this.notes.get(admin, id);
  }

  @Post()
  @RequirePermissions("content.manage")
  @Audit("note.create", "note")
  async create(@CurrentAdmin() admin: AdminPrincipal, @Body() dto: NoteDto, @Req() req: Request) {
    const n = await this.notes.create(admin, dto);
    setAudit(req, {
      entityId: n.id,
      after: { title: n.title, examId: n.examId, language: n.language },
    });
    return n;
  }

  @Patch(":id")
  @RequirePermissions("content.manage")
  @Audit("note.update", "note")
  async update(
    @CurrentAdmin() admin: AdminPrincipal,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: NoteUpdateDto,
    @Req() req: Request,
  ) {
    const { before, after } = await this.notes.update(admin, id, dto);
    setAudit(req, {
      entityId: id,
      before: { title: before.title, status: before.status },
      after: { title: after.title, status: after.status },
    });
    return after;
  }

  @Post(":id/workflow")
  @HttpCode(200)
  @Audit("note.workflow", "note")
  async workflow(
    @CurrentAdmin() admin: AdminPrincipal,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: WorkflowDto,
    @Req() req: Request,
  ) {
    assertAnyContentPermission(admin);
    const r = await this.notes.workflow(admin, id, dto.action, dto.note);
    setAudit(req, { entityId: id, action: `note.${dto.action}`, ...r });
    return r.after;
  }

  @Delete(":id")
  @HttpCode(204)
  @RequirePermissions("content.manage")
  @Audit("note.delete", "note")
  async remove(
    @CurrentAdmin() admin: AdminPrincipal,
    @Param("id", ParseUUIDPipe) id: string,
    @Req() req: Request,
  ) {
    const n = await this.notes.remove(admin, id);
    setAudit(req, { entityId: id, before: { title: n.title } });
  }
}

@AdminController("content/files")
export class FilesAdminController {
  constructor(private readonly files: FilesAdminService) {}

  @Get()
  @RequirePermissions("content.manage")
  async list(@CurrentAdmin() admin: AdminPrincipal, @Query() q: ListDto) {
    const { items, total } = await this.files.list(admin, q);
    return new Paginated(items, total, q);
  }

  @Get(":id/url")
  @RequirePermissions("content.manage")
  previewUrl(@CurrentAdmin() admin: AdminPrincipal, @Param("id", ParseUUIDPipe) id: string) {
    return this.files.previewUrl(admin, id);
  }

  /** multipart/form-data: file + examId, title, language, subjectId?, topicId?, isFree */
  @Post()
  @RequirePermissions("content.manage")
  @Audit("file.upload", "file")
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: PDF_MAX_BYTES, files: 1 } }))
  async upload(
    @CurrentAdmin() admin: AdminPrincipal,
    @UploadedFile() file: Upload | undefined,
    @Body() body: Record<string, string>,
    @Req() req: Request,
  ) {
    // Multipart fields arrive as strings: normalise, then validate with the shared schema.
    const parsed = fileMetaSchema.safeParse({
      ...body,
      subjectId: body.subjectId || null,
      topicId: body.topicId || null,
      isFree: body.isFree === "true",
    });
    if (!parsed.success) throw new ValidationException(toValidationIssues(parsed.error));
    const f = await this.files.upload(admin, parsed.data, file);
    setAudit(req, {
      entityId: f.id,
      after: { title: f.title, examId: f.examId, sizeBytes: f.sizeBytes },
    });
    return f;
  }

  @Patch(":id")
  @RequirePermissions("content.manage")
  @Audit("file.update", "file")
  async update(
    @CurrentAdmin() admin: AdminPrincipal,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: FileUpdateDto,
    @Req() req: Request,
  ) {
    const { before, after } = await this.files.update(admin, id, dto);
    setAudit(req, {
      entityId: id,
      before: { title: before.title, status: before.status },
      after: { title: after.title, status: after.status },
    });
    return after;
  }

  @Post(":id/workflow")
  @HttpCode(200)
  @Audit("file.workflow", "file")
  async workflow(
    @CurrentAdmin() admin: AdminPrincipal,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: WorkflowDto,
    @Req() req: Request,
  ) {
    assertAnyContentPermission(admin);
    const r = await this.files.workflow(admin, id, dto.action, dto.note);
    setAudit(req, { entityId: id, action: `file.${dto.action}`, ...r });
    return r.after;
  }

  @Delete(":id")
  @HttpCode(204)
  @RequirePermissions("content.manage")
  @Audit("file.delete", "file")
  async remove(
    @CurrentAdmin() admin: AdminPrincipal,
    @Param("id", ParseUUIDPipe) id: string,
    @Req() req: Request,
  ) {
    const f = await this.files.remove(admin, id);
    setAudit(req, { entityId: id, before: { title: f.title } });
  }
}

@AdminController("content/questions")
export class QuestionsAdminController {
  constructor(private readonly questions: QuestionsAdminService) {}

  @Get()
  @RequirePermissions("content.manage")
  async list(@CurrentAdmin() admin: AdminPrincipal, @Query() q: ListDto) {
    const { items, total } = await this.questions.list(admin, q);
    return new Paginated(items, total, q);
  }

  /** CSV template with the expected columns and one example row. */
  @Get("import-template")
  @RequirePermissions("content.manage")
  template(@Res() res: Response) {
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="questions-template.csv"');
    res.send(IMPORT_TEMPLATE_CSV);
  }

  /** multipart/form-data with `file` (.csv or .xlsx). ?dryRun=true validates only. */
  @Post("import")
  @HttpCode(200)
  @RequirePermissions("content.manage")
  @Audit("question.import", "question")
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: IMPORT_MAX_BYTES, files: 1 } }))
  async import(
    @CurrentAdmin() admin: AdminPrincipal,
    @Query() q: ImportQueryDto,
    @UploadedFile() file: Upload | undefined,
    @Req() req: Request,
  ) {
    const result = await this.questions.import(admin, q.examId, file, q.dryRun === "true");
    setAudit(req, {
      after: {
        examId: q.examId,
        file: file?.originalname,
        dryRun: q.dryRun,
        total: result.total,
        imported: result.imported,
        errors: result.errors.length,
      },
    });
    return result;
  }

  @Get(":id")
  @RequirePermissions("content.manage")
  get(@CurrentAdmin() admin: AdminPrincipal, @Param("id", ParseUUIDPipe) id: string) {
    return this.questions.get(admin, id);
  }

  @Post()
  @RequirePermissions("content.manage")
  @Audit("question.create", "question")
  async create(
    @CurrentAdmin() admin: AdminPrincipal,
    @Body() dto: QuestionDto,
    @Req() req: Request,
  ) {
    const q = await this.questions.create(admin, dto);
    setAudit(req, { entityId: q.id, after: q });
    return q;
  }

  @Patch(":id")
  @RequirePermissions("content.manage")
  @Audit("question.update", "question")
  async update(
    @CurrentAdmin() admin: AdminPrincipal,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: QuestionUpdateDto,
    @Req() req: Request,
  ) {
    const r = await this.questions.update(admin, id, dto);
    setAudit(req, { entityId: id, ...r });
    return r.after;
  }

  @Post(":id/workflow")
  @HttpCode(200)
  @Audit("question.workflow", "question")
  async workflow(
    @CurrentAdmin() admin: AdminPrincipal,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: WorkflowDto,
    @Req() req: Request,
  ) {
    assertAnyContentPermission(admin);
    const r = await this.questions.workflow(admin, id, dto.action, dto.note);
    setAudit(req, { entityId: id, action: `question.${dto.action}`, ...r });
    return r.after;
  }

  @Delete(":id")
  @HttpCode(204)
  @RequirePermissions("content.manage")
  @Audit("question.delete", "question")
  async remove(
    @CurrentAdmin() admin: AdminPrincipal,
    @Param("id", ParseUUIDPipe) id: string,
    @Req() req: Request,
  ) {
    setAudit(req, { entityId: id, before: await this.questions.remove(admin, id) });
  }
}

@AdminController("content/tests")
export class TestsAdminController {
  constructor(private readonly tests: TestsAdminService) {}

  @Get()
  @RequirePermissions("content.manage")
  async list(@CurrentAdmin() admin: AdminPrincipal, @Query() q: ListDto) {
    const { items, total } = await this.tests.list(admin, q);
    return new Paginated(items, total, q);
  }

  @Get(":id")
  @RequirePermissions("content.manage")
  get(@CurrentAdmin() admin: AdminPrincipal, @Param("id", ParseUUIDPipe) id: string) {
    return this.tests.get(admin, id);
  }

  @Post()
  @RequirePermissions("content.manage")
  @Audit("test.create", "test")
  async create(@CurrentAdmin() admin: AdminPrincipal, @Body() dto: TestDto, @Req() req: Request) {
    const t = await this.tests.create(admin, dto);
    setAudit(req, { entityId: t.id, after: t });
    return t;
  }

  @Patch(":id")
  @RequirePermissions("content.manage")
  @Audit("test.update", "test")
  async update(
    @CurrentAdmin() admin: AdminPrincipal,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: TestUpdateDto,
    @Req() req: Request,
  ) {
    const r = await this.tests.update(admin, id, dto);
    setAudit(req, {
      entityId: id,
      before: { title: r.before.title, status: r.before.status },
      after: r.after,
    });
    return r.after;
  }

  @Put(":id/questions")
  @RequirePermissions("content.manage")
  @Audit("test.questions", "test")
  async setQuestions(
    @CurrentAdmin() admin: AdminPrincipal,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: TestQuestionsDto,
    @Req() req: Request,
  ) {
    setAudit(req, { entityId: id, ...(await this.tests.setQuestions(admin, id, dto.questionIds)) });
    return this.tests.get(admin, id);
  }

  @Post(":id/workflow")
  @HttpCode(200)
  @Audit("test.workflow", "test")
  async workflow(
    @CurrentAdmin() admin: AdminPrincipal,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: WorkflowDto,
    @Req() req: Request,
  ) {
    assertAnyContentPermission(admin);
    const r = await this.tests.workflow(admin, id, dto.action, dto.note);
    setAudit(req, { entityId: id, action: `test.${dto.action}`, ...r });
    return r.after;
  }

  @Delete(":id")
  @HttpCode(204)
  @RequirePermissions("content.manage")
  @Audit("test.delete", "test")
  async remove(
    @CurrentAdmin() admin: AdminPrincipal,
    @Param("id", ParseUUIDPipe) id: string,
    @Req() req: Request,
  ) {
    setAudit(req, { entityId: id, before: await this.tests.remove(admin, id) });
  }
}
