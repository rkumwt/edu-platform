import { type INestApplication } from "@nestjs/common";
import { generate } from "otplib";
import request from "supertest";
import { AdminsService } from "../src/modules/admin/admins/admins.service.js";
import { PrismaService } from "../src/prisma/prisma.service.js";
import { uniqueEmail } from "./helpers.js";

export type Agent = ReturnType<typeof request.agent>;

export interface TestAdmin {
  agent: Agent;
  userId: string;
  email: string;
  password: string;
  secret: string;
}

/**
 * Codes are single-use per 30 s step. Tests sign in many times within one
 * step, so clear the last-used step first (the replay test does the opposite).
 */
export async function freshCode(
  app: INestApplication,
  userId: string,
  secret: string,
): Promise<string> {
  await app
    .get(PrismaService)
    .adminProfile.update({ where: { userId }, data: { lastTotpStep: null } });
  return generate({ secret });
}

export async function roleId(app: INestApplication, name: string): Promise<string> {
  return (await app.get(PrismaService).role.findUniqueOrThrow({ where: { name } })).id;
}

/** Full invite path: link token → accept (name + password) → 2FA setup → verify → signed in. */
export async function acceptInvite(
  app: INestApplication,
  inviteUrl: string,
  fullName = "Admin Person",
): Promise<TestAdmin> {
  const token = new URL(inviteUrl).searchParams.get("token")!;
  const agent = request.agent(app.getHttpServer());
  const password = "admin password 123";
  const preview = await agent.get(`/api/v1/admin/auth/invites/${token}`).expect(200);
  const accepted = await agent
    .post("/api/v1/admin/auth/invites/accept")
    .send({ token, fullName, password })
    .expect(200);
  const setupToken = accepted.body.data.setupToken as string;
  const setup = await agent.post("/api/v1/admin/auth/2fa/setup").send({ setupToken }).expect(200);
  const secret = setup.body.data.secret as string;
  await agent
    .post("/api/v1/admin/auth/2fa/verify")
    .send({ setupToken, code: await generate({ secret }) })
    .expect(200);
  const me = await agent.get("/api/v1/admin/auth/me").expect(200);
  return { agent, userId: me.body.data.userId, email: preview.body.data.email, password, secret };
}

/** What `pnpm cli admin:invite-super` does, then the invite path. */
export async function bootstrapSuperAdmin(
  app: INestApplication,
  email = uniqueEmail("super"),
): Promise<TestAdmin> {
  const invite = await app
    .get(AdminsService)
    .invite(null, { email, roleId: await roleId(app, "Super Admin"), examIds: [] });
  return acceptInvite(app, invite.url, "Super Admin");
}

export async function inviteAs(
  actor: TestAdmin,
  email: string,
  role: string,
  app: INestApplication,
  examIds: string[] = [],
) {
  const res = await actor.agent
    .post("/api/v1/admin/admins/invites")
    .send({ email, roleId: await roleId(app, role), examIds })
    .expect(201);
  return res.body.data.url as string;
}
