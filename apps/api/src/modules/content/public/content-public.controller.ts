import { Controller, Get, Param, ParseUUIDPipe, Query } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { languageSchema } from "@repo/types";
import { z } from "zod";
import { type AuthUser } from "../../auth/auth.types.js";
import { OptionalUser } from "../../auth/decorators/current-user.decorator.js";
import { Public } from "../../auth/decorators/public.decorator.js";
import { createZodDto } from "../../../common/pipes/zod-validation.pipe.js";
import { ContentPublicService } from "./content-public.service.js";

class NotesQueryDto extends createZodDto(
  z.object({ subjectId: z.uuid().optional(), language: languageSchema.optional() }),
) {}

/** Public reads; signed-in users additionally see what's unlocked for them. */
@ApiTags("content")
@Public()
@Controller("content")
export class ContentPublicController {
  constructor(private readonly content: ContentPublicService) {}

  @Get("exams/:slug")
  exam(@Param("slug") slug: string) {
    return this.content.exam(slug);
  }

  @Get("exams/:slug/notes")
  notes(@Param("slug") slug: string, @Query() q: NotesQueryDto, @OptionalUser() user?: AuthUser) {
    return this.content.notes(slug, user?.id, q);
  }

  @Get("notes/:id")
  note(@Param("id", ParseUUIDPipe) id: string, @OptionalUser() user?: AuthUser) {
    return this.content.note(id, user?.id);
  }

  @Get("exams/:slug/files")
  files(@Param("slug") slug: string, @OptionalUser() user?: AuthUser) {
    return this.content.files(slug, user?.id);
  }

  @Get("files/:id/url")
  fileUrl(@Param("id", ParseUUIDPipe) id: string, @OptionalUser() user?: AuthUser) {
    return this.content.fileUrl(id, user?.id);
  }
}
