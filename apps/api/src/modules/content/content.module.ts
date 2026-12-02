import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";
import { QUEUES } from "../../redis/queue.module.js";
import {
  FilesAdminController,
  NotesAdminController,
  QuestionsAdminController,
  SubjectsAdminController,
  TestsAdminController,
} from "./admin/content-admin.controllers.js";
import { FilesAdminService } from "./admin/files-admin.service.js";
import { NotesAdminService } from "./admin/notes-admin.service.js";
import { QuestionsAdminService } from "./admin/questions-admin.service.js";
import { TaxonomyService } from "./admin/taxonomy.service.js";
import { TestsAdminService } from "./admin/tests-admin.service.js";
import { AttemptsProcessor } from "./attempts/attempts.processor.js";
import { AttemptsService } from "./attempts/attempts.service.js";
import { TestsController } from "./attempts/tests.controller.js";
import { TestsService } from "./attempts/tests.service.js";
import { ContentPublicController } from "./public/content-public.controller.js";
import { ContentPublicService } from "./public/content-public.service.js";

@Module({
  imports: [BullModule.registerQueue({ name: QUEUES.ATTEMPTS })],
  controllers: [
    SubjectsAdminController,
    NotesAdminController,
    FilesAdminController,
    QuestionsAdminController,
    TestsAdminController,
    ContentPublicController,
    TestsController,
  ],
  providers: [
    TaxonomyService,
    NotesAdminService,
    FilesAdminService,
    QuestionsAdminService,
    TestsAdminService,
    ContentPublicService,
    TestsService,
    AttemptsService,
    AttemptsProcessor,
  ],
  exports: [AttemptsService],
})
export class ContentModule {}
