import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
} from "@nestjs/common";
import { type Language, type LoginInput, type RegisterInput } from "@repo/types";
import { AppConfigService } from "../../config/app-config.service.js";
import { MailService } from "../../mail/mail.service.js";
import { resetPasswordMail, verifyEmailMail } from "../../mail/templates.js";
import { PrismaService } from "../../prisma/prisma.service.js";
import { UserCreationService } from "../users/user-creation.service.js";
import { type RequestMeta } from "./auth.types.js";
import { type GoogleIdentity } from "./google/google.strategy.js";
import { PasswordService } from "./password.service.js";
import { AuthError, type IssuedTokens, SessionService } from "./session.service.js";
import { VerificationTokenService } from "./verification-token.service.js";

export type GoogleOutcome =
  | { kind: "signed-in"; userId: string; tokens: IssuedTokens; created: boolean; linked: boolean }
  | { kind: "linked"; userId: string };

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly sessions: SessionService,
    private readonly tokens: VerificationTokenService,
    private readonly users: UserCreationService,
    private readonly mail: MailService,
    private readonly config: AppConfigService,
  ) {}

  /** Email signup. Signs the user in straight away and emails a verify link. */
  async register(input: RegisterInput, meta: RequestMeta, lang: Language) {
    // Includes soft-deleted accounts: their email stays reserved.
    const existing = await this.prisma.user.findUnique({
      where: { email: input.email },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException({
        code: "EMAIL_TAKEN",
        message: "An account with this email already exists. Try signing in.",
      });
    }
    const user = await this.users.create({
      email: input.email,
      fullName: input.fullName,
      passwordHash: await this.passwords.hash(input.password),
      referralCode: input.referralCode,
      preferredLanguage: lang,
      meta,
    });
    await this.sendVerifyEmail(user.id);
    const tokens = await this.startSession(user.id, meta);
    return { userId: user.id, tokens };
  }

  async login(input: LoginInput, meta: RequestMeta) {
    const user = await this.prisma.db.user.findUnique({
      where: { email: input.email },
      select: { id: true, passwordHash: true, isActive: true },
    });
    // Always run argon2 (dummy hash if no user) so timing doesn't reveal
    // which emails are registered.
    const ok = await this.passwords.verify(user?.passwordHash, input.password);
    if (!user || !ok) throw new AuthError("INVALID_CREDENTIALS", "Incorrect email or password");
    if (!user.isActive)
      throw new ForbiddenException({
        code: "ACCOUNT_DISABLED",
        message: "This account is disabled",
      });
    const tokens = await this.startSession(user.id, meta);
    return { userId: user.id, tokens };
  }

  async verifyEmail(rawToken: string): Promise<void> {
    const userId = await this.tokens.consume(rawToken, "verify_email");
    await this.prisma.user.updateMany({
      where: { id: userId, emailVerifiedAt: null },
      data: { emailVerifiedAt: new Date() },
    });
  }

  async resendVerification(userId: string): Promise<void> {
    const user = await this.prisma.db.user.findUniqueOrThrow({
      where: { id: userId },
      select: { emailVerifiedAt: true },
    });
    if (user.emailVerifiedAt) {
      throw new BadRequestException({
        code: "ALREADY_VERIFIED",
        message: "Your email is already verified",
      });
    }
    await this.sendVerifyEmail(userId);
  }

  /** Always succeeds from the caller's view, so it can't be used to probe emails. */
  async forgotPassword(email: string): Promise<void> {
    const user = await this.prisma.db.user.findUnique({
      where: { email },
      select: {
        id: true,
        isActive: true,
        profile: { select: { fullName: true, preferredLanguage: true } },
      },
    });
    if (!user?.isActive) return;
    const token = await this.tokens.issue(user.id, "reset_password");
    const lang = user.profile?.preferredLanguage ?? "en";
    const mail = resetPasswordMail(
      lang,
      user.profile?.fullName ?? "",
      this.webLink(lang, "reset-password", token),
    );
    await this.mail.enqueue({ to: email, ...mail });
  }

  /**
   * Sets a new password from an emailed link. The link proves inbox access,
   * so it also verifies the email. Every session is signed out.
   */
  async resetPassword(rawToken: string, password: string): Promise<void> {
    const userId = await this.tokens.consume(rawToken, "reset_password");
    const passwordHash = await this.passwords.hash(password);
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { emailVerifiedAt: true },
    });
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash, emailVerifiedAt: user.emailVerifiedAt ?? new Date() },
    });
    await this.sessions.revokeAll(userId);
  }

  /** For Google-only accounts adding a password. */
  async setPassword(userId: string, password: string): Promise<void> {
    const passwordHash = await this.passwords.hash(password);
    const { count } = await this.prisma.user.updateMany({
      where: { id: userId, passwordHash: null },
      data: { passwordHash },
    });
    if (count === 0) {
      throw new ConflictException({
        code: "PASSWORD_ALREADY_SET",
        message: "You already have a password. Use change password instead.",
      });
    }
  }

  /** Signs out every other device; the current one stays signed in. */
  async changePassword(
    userId: string,
    sessionId: string,
    current: string,
    next: string,
  ): Promise<void> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { passwordHash: true },
    });
    if (!user.passwordHash) {
      throw new BadRequestException({ code: "NO_PASSWORD", message: "Set a password first" });
    }
    if (!(await this.passwords.verify(user.passwordHash, current))) {
      throw new BadRequestException({
        code: "WRONG_PASSWORD",
        message: "Current password is incorrect",
      });
    }
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash: await this.passwords.hash(next) },
    });
    await this.sessions.revokeAll(userId, sessionId);
  }

  /**
   * Google sign-in decision table:
   * 1. Google account already linked            → sign in that user.
   * 2. mode=link (signed-in user connecting)    → link to them (if not used elsewhere).
   * 3. A user with the same *verified* email    → link to that user, sign in.
   * 4. Otherwise                                → create a new user, sign in.
   * Google must report the email as verified for 3 and 4; otherwise anyone
   * could claim someone else's address.
   */
  async signInWithGoogle(
    identity: GoogleIdentity,
    opts: { mode: "login" | "link"; linkUserId?: string; referralCode?: string },
    meta: RequestMeta,
  ): Promise<GoogleOutcome> {
    // Our emails are always lowercase; never trust the caller to have done it.
    identity = { ...identity, email: identity.email.trim().toLowerCase() };
    const existingLink = await this.prisma.oAuthAccount.findUnique({
      where: {
        provider_providerAccountId: {
          provider: "google",
          providerAccountId: identity.providerAccountId,
        },
      },
      select: { userId: true, user: { select: { isActive: true, deletedAt: true } } },
    });

    if (opts.mode === "link") {
      if (!opts.linkUserId) throw new AuthError("UNAUTHORIZED", "Please sign in");
      if (existingLink) {
        if (existingLink.userId === opts.linkUserId)
          return { kind: "linked", userId: opts.linkUserId };
        throw new ConflictException({
          code: "GOOGLE_IN_USE",
          message: "This Google account is linked to another user",
        });
      }
      await this.link(opts.linkUserId, identity);
      return { kind: "linked", userId: opts.linkUserId };
    }

    if (existingLink) {
      if (!existingLink.user.isActive || existingLink.user.deletedAt) {
        throw new ForbiddenException({
          code: "ACCOUNT_DISABLED",
          message: "This account is disabled",
        });
      }
      return this.googleSession(existingLink.userId, meta, false, false);
    }

    if (!identity.emailVerified) {
      throw new ForbiddenException({
        code: "GOOGLE_EMAIL_UNVERIFIED",
        message: "Your Google email is not verified",
      });
    }

    const byEmail = await this.prisma.user.findUnique({
      where: { email: identity.email },
      select: { id: true, isActive: true, deletedAt: true, emailVerifiedAt: true },
    });
    if (byEmail) {
      if (!byEmail.isActive || byEmail.deletedAt) {
        throw new ForbiddenException({
          code: "ACCOUNT_DISABLED",
          message: "This account is disabled",
        });
      }
      await this.link(byEmail.id, identity);
      this.logger.log(
        { userId: byEmail.id },
        "Linked Google account to existing user by verified email",
      );
      return this.googleSession(byEmail.id, meta, false, true);
    }

    const user = await this.users.create({
      email: identity.email,
      fullName: identity.fullName,
      emailVerified: true,
      referralCode: opts.referralCode,
      google: { providerAccountId: identity.providerAccountId, email: identity.email },
      meta,
    });
    return this.googleSession(user.id, meta, true, false);
  }

  /** Disconnect Google, only if the user can still sign in with a password. */
  async unlinkGoogle(userId: string): Promise<void> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { passwordHash: true },
    });
    if (!user.passwordHash) {
      throw new BadRequestException({
        code: "SET_PASSWORD_FIRST",
        message: "Set a password before disconnecting Google, or you'd be locked out",
      });
    }
    await this.prisma.oAuthAccount.deleteMany({ where: { userId, provider: "google" } });
  }

  private async link(userId: string, identity: GoogleIdentity): Promise<void> {
    const already = await this.prisma.oAuthAccount.findUnique({
      where: { userId_provider: { userId, provider: "google" } },
      select: { providerAccountId: true },
    });
    if (already && already.providerAccountId !== identity.providerAccountId) {
      throw new ConflictException({
        code: "GOOGLE_ALREADY_LINKED",
        message: "A different Google account is already linked. Disconnect it first.",
      });
    }
    await this.prisma.oAuthAccount.upsert({
      where: { userId_provider: { userId, provider: "google" } },
      create: {
        userId,
        provider: "google",
        providerAccountId: identity.providerAccountId,
        email: identity.email,
      },
      update: { email: identity.email },
    });
    // Google vouched for the address → it counts as verified.
    if (identity.emailVerified) {
      await this.prisma.user.updateMany({
        where: { id: userId, emailVerifiedAt: null, email: identity.email },
        data: { emailVerifiedAt: new Date() },
      });
    }
  }

  private async googleSession(
    userId: string,
    meta: RequestMeta,
    created: boolean,
    linked: boolean,
  ): Promise<GoogleOutcome> {
    return {
      kind: "signed-in",
      userId,
      tokens: await this.startSession(userId, meta),
      created,
      linked,
    };
  }

  private async startSession(userId: string, meta: RequestMeta): Promise<IssuedTokens> {
    const tokens = await this.sessions.create(userId, meta);
    await this.prisma.user.update({ where: { id: userId }, data: { lastLoginAt: new Date() } });
    return tokens;
  }

  private async sendVerifyEmail(userId: string): Promise<void> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { email: true, profile: { select: { fullName: true, preferredLanguage: true } } },
    });
    const token = await this.tokens.issue(userId, "verify_email");
    const lang = user.profile?.preferredLanguage ?? "en";
    const mail = verifyEmailMail(
      lang,
      user.profile?.fullName ?? "",
      this.webLink(lang, "verify-email", token),
    );
    await this.mail.enqueue({ to: user.email, ...mail });
  }

  /** Links point at the web app page that calls the API (Phase 3 builds those pages). */
  private webLink(lang: Language, page: string, token: string): string {
    return `${this.config.get("WEB_URL")}/${lang}/${page}?token=${encodeURIComponent(token)}`;
  }
}
