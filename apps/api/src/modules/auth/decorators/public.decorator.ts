import { SetMetadata } from "@nestjs/common";

export const IS_PUBLIC = "isPublic";

/**
 * Every route requires a signed-in user by default (JwtAuthGuard is global).
 * Mark the few open routes (login, register, health, ...) with @Public().
 */
export const Public = () => SetMetadata(IS_PUBLIC, true);
