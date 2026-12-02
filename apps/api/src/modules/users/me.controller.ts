import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  ParseFilePipeBuilder,
  Patch,
  Post,
  Put,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import {
  AVATAR_MAX_BYTES,
  deleteAccountSchema,
  type MeDto,
  onboardingSchema,
  targetExamsSchema,
  updateProfileSchema,
  type UsernameAvailability,
  usernameAvailabilityQuerySchema,
} from "@repo/types";
import { type Response } from "express";
import { AuthCookies } from "../auth/auth-cookies.js";
import { type AuthUser } from "../auth/auth.types.js";
import { CurrentUser } from "../auth/decorators/current-user.decorator.js";
import { createZodDto } from "../../common/pipes/zod-validation.pipe.js";
import { UsersService } from "./users.service.js";

/** The parts of a multer upload we use (avoids depending on global Express.Multer typings). */
interface UploadedImage {
  buffer: Buffer;
  mimetype: string;
  size: number;
}

class UpdateProfileDto extends createZodDto(updateProfileSchema) {}
class OnboardingDto extends createZodDto(onboardingSchema) {}
class TargetExamsDto extends createZodDto(targetExamsSchema) {}
class UsernameQueryDto extends createZodDto(usernameAvailabilityQuerySchema) {}
class DeleteAccountDto extends createZodDto(deleteAccountSchema) {}

@ApiTags("me")
@Controller("me")
export class MeController {
  constructor(
    private readonly users: UsersService,
    private readonly cookies: AuthCookies,
  ) {}

  @Get()
  me(@CurrentUser() user: AuthUser): Promise<MeDto> {
    return this.users.getMe(user.id);
  }

  @Get("profile")
  async profile(@CurrentUser() user: AuthUser): Promise<MeDto["profile"] & { completion: number }> {
    const me = await this.users.getMe(user.id);
    return { ...me.profile, completion: me.profileCompletion };
  }

  @Patch("profile")
  updateProfile(@CurrentUser() user: AuthUser, @Body() dto: UpdateProfileDto): Promise<MeDto> {
    return this.users.updateProfile(user.id, dto);
  }

  @Post("onboarding")
  @HttpCode(200)
  onboarding(@CurrentUser() user: AuthUser, @Body() dto: OnboardingDto): Promise<MeDto> {
    return this.users.completeOnboarding(user.id, dto);
  }

  @Put("target-exams")
  targetExams(@CurrentUser() user: AuthUser, @Body() dto: TargetExamsDto): Promise<MeDto> {
    return this.users.setTargetExams(user.id, dto.examIds);
  }

  @Get("username-availability")
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  usernameAvailability(
    @CurrentUser() user: AuthUser,
    @Query() q: UsernameQueryDto,
  ): Promise<UsernameAvailability> {
    return this.users.usernameAvailability(user.id, q.username);
  }

  /** multipart/form-data with a `file` field. */
  @Post("avatar")
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: AVATAR_MAX_BYTES, files: 1 } }))
  avatar(
    @CurrentUser() user: AuthUser,
    @UploadedFile(new ParseFilePipeBuilder().build({ fileIsRequired: true })) file: UploadedImage,
  ): Promise<MeDto> {
    return this.users.setAvatar(user.id, file);
  }

  @Delete("avatar")
  removeAvatar(@CurrentUser() user: AuthUser): Promise<MeDto> {
    return this.users.removeAvatar(user.id);
  }

  @Delete()
  @HttpCode(204)
  async deleteAccount(
    @CurrentUser() user: AuthUser,
    @Body() dto: DeleteAccountDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.users.deleteAccount(user.id, dto.password);
    this.cookies.clear(res);
  }
}
