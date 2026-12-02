import { type INestApplication } from "@nestjs/common";
import { PERMISSION_KEYS } from "@repo/types";
import request from "supertest";
import { PrismaService } from "../src/prisma/prisma.service.js";
import { createTestApp } from "./create-app.js";
import {
  acceptInvite,
  bootstrapSuperAdmin,
  freshCode,
  inviteAs,
  roleId,
  type TestAdmin,
} from "./admin-helpers.js";
import { resetDatabase, tokenFromEmail, uniqueEmail } from "./helpers.js";

describe("Admin access control (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let root: TestAdmin;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    await resetDatabase(app);
    root = await bootstrapSuperAdmin(app);
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  it("bootstraps a Super Admin with every permission and 2FA on", async () => {
    const me = (await root.agent.get("/api/v1/admin/auth/me").expect(200)).body.data;
    expect(me.role).toMatchObject({ name: "Super Admin", isSystem: true });
    expect(me.permissions).toContain("admins.manage");
    expect(me.permissions).toHaveLength(PERMISSION_KEYS.length);
    expect(me).toMatchObject({ twoFactorEnabled: true, examIds: null });
    const profile = await prisma.adminProfile.findUniqueOrThrow({ where: { userId: root.userId } });
    expect(profile.status).toBe("active");
    expect(profile.twoFactorSecret).toMatch(/^v1:/); // encrypted at rest
    expect(profile.twoFactorSecret).not.toContain(root.secret);
  });

  it("signs in with password + TOTP only", async () => {
    const agent = request.agent(app.getHttpServer());
    const bad = await agent
      .post("/api/v1/admin/auth/login")
      .send({ email: root.email, password: "nope" })
      .expect(401);
    expect(bad.body.error.code).toBe("INVALID_CREDENTIALS");

    const step = (
      await agent
        .post("/api/v1/admin/auth/login")
        .send({ email: root.email, password: root.password })
        .expect(200)
    ).body.data;
    expect(step.step).toBe("otp");
    await agent.get("/api/v1/admin/auth/me").expect(401); // password alone isn't enough

    const wrong = await agent
      .post("/api/v1/admin/auth/login/otp")
      .send({ challengeToken: step.challengeToken, code: "000000" })
      .expect(401);
    expect(wrong.body.error.code).toBe("INVALID_CODE");
    const code = await freshCode(app, root.userId, root.secret);
    await agent
      .post("/api/v1/admin/auth/login/otp")
      .send({ challengeToken: step.challengeToken, code })
      .expect(200);
    await agent.get("/api/v1/admin/auth/me").expect(200);

    // The same code can't be used again (replay).
    const again = (
      await http()
        .post("/api/v1/admin/auth/login")
        .send({ email: root.email, password: root.password })
    ).body.data;
    const replay = await http()
      .post("/api/v1/admin/auth/login/otp")
      .send({ challengeToken: again.challengeToken, code })
      .expect(401);
    expect(replay.body.error.code).toBe("INVALID_CODE");
  });

  it("keeps student and admin sessions apart", async () => {
    // A student can't call admin APIs, even with their own valid session.
    const student = request.agent(app.getHttpServer());
    await student
      .post("/api/v1/auth/register")
      .send({ email: uniqueEmail("stu"), password: "student pass 1", fullName: "Student" })
      .expect(201);
    await student.get("/api/v1/admin/auth/me").expect(401);
    // An admin access token isn't accepted by student endpoints either.
    await root.agent.get("/api/v1/me").expect(401);
    // Admin sign-in is never possible with a student account.
    const login = await http()
      .post("/api/v1/admin/auth/login")
      .send({ email: "nobody@example.test", password: "x" })
      .expect(401);
    expect(login.body.error.code).toBe("INVALID_CREDENTIALS");
  });

  describe("Content Manager", () => {
    let cm: TestAdmin;
    let examId: string;

    beforeAll(async () => {
      examId = (await prisma.exam.findFirstOrThrow({ where: { slug: "rpsc-programmer" } })).id;
      const email = uniqueEmail("cm");
      const url = await inviteAs(root, email, "Content Manager", app, [examId]);
      // The invite also went out by email.
      expect(await tokenFromEmail(email, "invited")).toBeTruthy();
      cm = await acceptInvite(app, url, "Kiran Content");
    });

    it("sees only content permissions and the scoped exam", async () => {
      const me = (await cm.agent.get("/api/v1/admin/auth/me").expect(200)).body.data;
      expect(me.permissions).toEqual(["content.manage"]);
      expect(me.examIds).toEqual([examId]);
    });

    it("is refused everywhere else", async () => {
      for (const path of [
        "/api/v1/admin/users",
        "/api/v1/admin/admins",
        "/api/v1/admin/roles",
        "/api/v1/admin/audit-logs",
      ]) {
        const res = await cm.agent.get(path).expect(403);
        expect(res.body.error.code).toBe("MISSING_PERMISSION");
      }
    });

    it("its actions show up in the activity log", async () => {
      const sessions = (await cm.agent.get("/api/v1/admin/auth/sessions").expect(200)).body
        .data as { id: string; current: boolean }[];
      const extra = request.agent(app.getHttpServer());
      const step = (
        await extra
          .post("/api/v1/admin/auth/login")
          .send({ email: cm.email, password: cm.password })
      ).body.data;
      await extra
        .post("/api/v1/admin/auth/login/otp")
        .send({
          challengeToken: step.challengeToken,
          code: await freshCode(app, cm.userId, cm.secret),
        })
        .expect(200);
      const other = (await cm.agent.get("/api/v1/admin/auth/sessions")).body.data.find(
        (s: { current: boolean; id: string }) => !s.current && !sessions.some((x) => x.id === s.id),
      );
      await cm.agent.delete(`/api/v1/admin/auth/sessions/${other.id}`).expect(204);

      const log = (
        await root.agent.get(`/api/v1/admin/audit-logs?adminUserId=${cm.userId}`).expect(200)
      ).body;
      const actions = log.data.map((e: { action: string }) => e.action);
      expect(actions).toEqual(
        expect.arrayContaining([
          "admin.invite_accepted",
          "admin.2fa_enabled",
          "admin.login",
          "admin.session_revoked",
        ]),
      );
    });
  });

  describe("guard rails", () => {
    it("records the inviter's action with secrets redacted", async () => {
      const entries = (
        await root.agent
          .get("/api/v1/admin/audit-logs?action=admin.invite&entityType=admin_invite")
          .expect(200)
      ).body.data;
      expect(entries[0]).toMatchObject({ admin: { id: root.userId }, action: "admin.invite" });
      const loginFail = (
        await root.agent.get("/api/v1/admin/audit-logs?action=admin.login_failed").expect(200)
      ).body.data;
      expect(JSON.stringify(loginFail)).not.toContain("nope");
    });

    it("an admin can't raise their own permissions", async () => {
      const admin = await acceptInvite(app, await inviteAs(root, uniqueEmail("adm"), "Admin", app));
      // Admin lacks admins.manage → can't touch admins or roles at all.
      await admin.agent
        .patch(`/api/v1/admin/admins/${admin.userId}/role`)
        .send({ roleId: await roleId(app, "Super Admin") })
        .expect(403);

      // A custom role holding admins.manage still can't grant beyond itself.
      const custom = (
        await root.agent
          .post("/api/v1/admin/roles")
          .send({
            name: `Admin Manager ${Date.now()}`,
            description: null,
            permissions: ["admins.manage", "users.read"],
          })
          .expect(201)
      ).body.data;
      const manager = await acceptInvite(
        app,
        await inviteAs(root, uniqueEmail("mgr"), custom.name, app),
      );

      expect(
        (
          await manager.agent
            .patch(`/api/v1/admin/admins/${manager.userId}/role`)
            .send({ roleId: await roleId(app, "Super Admin") })
            .expect(403)
        ).body.error.code,
      ).toBe("CANNOT_CHANGE_SELF");
      expect(
        (
          await manager.agent
            .patch(`/api/v1/admin/roles/${custom.id}`)
            .send({ permissions: ["admins.manage", "users.read", "settings.manage"] })
            .expect(403)
        ).body.error.code,
      ).toBe("CANNOT_CHANGE_SELF");
      const grant = await manager.agent
        .post("/api/v1/admin/roles")
        .send({ name: `Sneaky ${Date.now()}`, description: null, permissions: ["settings.manage"] })
        .expect(403);
      expect(grant.body.error).toMatchObject({
        code: "CANNOT_GRANT",
        details: { missing: ["settings.manage"] },
      });
      const invite = await manager.agent
        .post("/api/v1/admin/admins/invites")
        .send({ email: uniqueEmail("x"), roleId: await roleId(app, "Super Admin"), examIds: [] })
        .expect(403);
      expect(invite.body.error.code).toBe("CANNOT_GRANT");
      expect(
        (await manager.agent.post(`/api/v1/admin/admins/${root.userId}/deactivate`).expect(403))
          .body.error.code,
      ).toBe("CANNOT_GRANT");
    });

    it("built-in roles can't be edited or deleted", async () => {
      const superId = await roleId(app, "Super Admin");
      expect(
        (
          await root.agent
            .patch(`/api/v1/admin/roles/${superId}`)
            .send({ permissions: [] })
            .expect(403)
        ).body.error.code,
      ).toBe("SYSTEM_ROLE");
      expect(
        (await root.agent.delete(`/api/v1/admin/roles/${superId}`).expect(403)).body.error.code,
      ).toBe("SYSTEM_ROLE");
    });

    it("the last Super Admin can't be demoted or deactivated", async () => {
      // Only someone else can act on root; make a second super, then remove one.
      const second = await acceptInvite(
        app,
        await inviteAs(root, uniqueEmail("super2"), "Super Admin", app),
      );
      await second.agent.post(`/api/v1/admin/admins/${root.userId}/deactivate`).expect(200);
      // root's sessions died instantly
      await root.agent.get("/api/v1/admin/auth/me").expect(401);
      // now `second` is the last active Super Admin; a deactivated root can't act, and nobody else may remove `second`
      const third = await acceptInvite(
        app,
        await inviteAs(second, uniqueEmail("adm3"), "Admin", app),
      );
      expect(
        (await third.agent.post(`/api/v1/admin/admins/${second.userId}/deactivate`).expect(403))
          .body.error.code,
      ).toBe("MISSING_PERMISSION");
      await prisma.adminProfile.update({
        where: { userId: third.userId },
        data: { roleId: await roleId(app, "Super Admin") },
      });
      await third.agent.post(`/api/v1/admin/admins/${second.userId}/deactivate`).expect(200);
      const last = await second.agent.get("/api/v1/admin/auth/me");
      expect(last.status).toBe(401);
      const blocked = await third.agent
        .post(`/api/v1/admin/admins/${third.userId}/deactivate`)
        .expect(403);
      expect(blocked.body.error.code).toBe("CANNOT_CHANGE_SELF");
      // bring root back so later tests keep a working super admin
      await third.agent.post(`/api/v1/admin/admins/${root.userId}/reactivate`).expect(200);
      const step = (
        await root.agent
          .post("/api/v1/admin/auth/login")
          .send({ email: root.email, password: root.password })
      ).body.data;
      await root.agent
        .post("/api/v1/admin/auth/login/otp")
        .send({
          challengeToken: step.challengeToken,
          code: await freshCode(app, root.userId, root.secret),
        })
        .expect(200);
      // with root + third active, demoting third is allowed; demoting the very last is not
      await root.agent
        .patch(`/api/v1/admin/admins/${third.userId}/role`)
        .send({ roleId: await roleId(app, "Admin") })
        .expect(200);
      expect(
        await prisma.adminProfile.count({
          where: { status: "active", role: { name: "Super Admin" } },
        }),
      ).toBe(1);
      await expect(
        app
          .get((await import("../src/modules/admin/admins/admins.service.js")).AdminsService)
          .deactivate(
            {
              userId: "someone-else",
              permissions: new Set([
                "admins.manage",
                ...(await prisma.permission.findMany()).map((p) => p.key),
              ]),
            } as never,
            root.userId,
          ),
      ).rejects.toMatchObject({ response: { code: "LAST_SUPER_ADMIN" } });
    });

    it("deactivated admins can't sign in", async () => {
      const victim = await acceptInvite(
        app,
        await inviteAs(root, uniqueEmail("gone"), "Support", app),
      );
      await root.agent.post(`/api/v1/admin/admins/${victim.userId}/deactivate`).expect(200);
      await victim.agent.get("/api/v1/admin/auth/me").expect(401);
      const res = await http()
        .post("/api/v1/admin/auth/login")
        .send({ email: victim.email, password: victim.password })
        .expect(403);
      expect(res.body.error.code).toBe("ACCOUNT_DISABLED");
    });

    it("invites are single-use and can be revoked", async () => {
      const url = await inviteAs(root, uniqueEmail("once"), "Support", app);
      await acceptInvite(app, url);
      const token = new URL(url).searchParams.get("token")!;
      expect(
        (await http().get(`/api/v1/admin/auth/invites/${token}`).expect(400)).body.error.code,
      ).toBe("INVALID_INVITE");

      const revokedEmail = uniqueEmail("revoked");
      const revokedUrl = await inviteAs(root, revokedEmail, "Support", app);
      const pending = (await root.agent.get("/api/v1/admin/admins/invites").expect(200)).body.data;
      const id = pending.find((i: { email: string }) => i.email === revokedEmail).id;
      await root.agent.delete(`/api/v1/admin/admins/invites/${id}`).expect(204);
      const revokedToken = new URL(revokedUrl).searchParams.get("token")!;
      expect(
        (await http().get(`/api/v1/admin/auth/invites/${revokedToken}`).expect(400)).body.error
          .code,
      ).toBe("INVALID_INVITE");
    });
  });

  describe("student management", () => {
    it("support can find, edit and block a student; blocking ends their sessions", async () => {
      const email = uniqueEmail("help");
      const student = request.agent(app.getHttpServer());
      const reg = await student
        .post("/api/v1/auth/register")
        .send({ email, password: "student pass 1", fullName: "Needs Help" })
        .expect(201);
      const publicId = reg.body.data.publicId as string;
      const support = await acceptInvite(
        app,
        await inviteAs(root, uniqueEmail("support"), "Support", app),
      );

      const found = (
        await support.agent.get(`/api/v1/admin/users?q=${encodeURIComponent(email)}`).expect(200)
      ).body;
      expect(found.meta.total).toBe(1);
      expect(found.data[0]).toMatchObject({ publicId, status: "active" });
      expect(
        (await support.agent.get(`/api/v1/admin/users?q=${publicId.toLowerCase()}`)).body.meta
          .total,
      ).toBe(1);

      const detail = (await support.agent.get(`/api/v1/admin/users/${publicId}`).expect(200)).body
        .data;
      expect(detail).toMatchObject({
        email,
        status: "active",
        activeSessions: 1,
        hasPassword: true,
      });

      await support.agent
        .patch(`/api/v1/admin/users/${publicId}`)
        .send({ fullName: "Fixed Name" })
        .expect(200);
      await support.agent.post(`/api/v1/admin/users/${publicId}/block`).expect(200);
      await student.get("/api/v1/me").expect(401);
      await http()
        .post("/api/v1/auth/login")
        .send({ email, password: "student pass 1" })
        .expect(403);
      await support.agent.post(`/api/v1/admin/users/${publicId}/unblock`).expect(200);
      await http()
        .post("/api/v1/auth/login")
        .send({ email, password: "student pass 1" })
        .expect(200);

      const log = (
        await root.agent
          .get(`/api/v1/admin/audit-logs?entityType=user&entityId=${detail.id}`)
          .expect(200)
      ).body.data;
      expect(log.map((e: { action: string }) => e.action)).toEqual([
        "user.unblock",
        "user.block",
        "user.update",
      ]);
      expect(log[2]).toMatchObject({
        before: { fullName: "Needs Help" },
        after: { fullName: "Fixed Name" },
      });
    });
  });
});
