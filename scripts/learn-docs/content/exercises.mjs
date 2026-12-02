// Exercises for docs/learn/exercises.html. Each item:
//   title, task (markdown), hints[], solution (markdown),
//   solutionCode: [{ path, symbol }]  ("Class.method" for methods), pulled from the repo at build time.

export const EXERCISES = [
  {
    id: "p0",
    phase: 0,
    title: "Phase 0: Monorepo and storage",
    intro:
      "Goal: be able to create the workspace and the first shared building blocks without looking.",
    items: [
      {
        title: "Wire a new shared package into the monorepo",
        task: "Create `packages/hello` exporting `greet(name: string): string`, build it to `dist/` like `@repo/types`, and use it from `apps/api` (log the greeting at startup). `pnpm build` must build `hello` before `api` without you telling it to.",
        hints: [
          'The package needs `name`, `type: "module"`, an `exports` field pointing at `dist/index.js` and a `build` script.',
          'Add `"@repo/hello": "workspace:*"` to the API\'s dependencies and run `pnpm install`.',
          'Turbo\'s `"dependsOn": ["^build"]` is what orders the builds.',
        ],
        solution:
          "Copy the shape of `packages/types/package.json` (name, `exports`, `files`, `build: tsc -p tsconfig.build.json`) and its `tsconfig.build.json`. Because `turbo.json` says `build` depends on `^build`, Turbo sees the workspace dependency and builds `@repo/hello` first. Check with `pnpm build --dry=json` or just `pnpm --filter @repo/api build`, which builds dependencies too.",
      },
      {
        title: "Reject unsafe storage keys",
        task: "Write `assertValidKey(key)` that throws for keys that could escape the storage folder or behave differently on disk and S3: empty, longer than 512 chars, containing `\\`, control characters, or segments that are empty, `.` or `..`. Then run `pnpm --filter @repo/api test -- local-disk`.",
        hints: [
          "Split on `/` and inspect each segment.",
          "`a//b` has an empty segment; `/abs` too.",
        ],
        solution:
          "Splitting on `/` turns every rule about paths into a rule about segments, so `../x`, `a/./b`, `/abs` and `a//b` are all caught the same way. Both drivers call this same function, which keeps keys portable between local disk and S3.",
        solutionCode: [{ path: "apps/api/src/storage/storage.types.ts", symbol: "assertValidKey" }],
      },
      {
        title: "Signed, expiring file links",
        task: "Design the local driver's signed URL: `/files/<key>?exp=<unix seconds>&sig=<hmac>`. Write `sign(key, exp)` and `verify(key, exp, sig, now)` with Node's `crypto`. A link must stop working after `exp`, and changing the key or `exp` must break the signature.",
        hints: [
          "HMAC-SHA256 over `${key}:${exp}` with `STORAGE_SIGNING_SECRET`.",
          "Compare with `timingSafeEqual`, not `===`.",
        ],
        solution:
          "Sign both the key and the expiry so neither can be edited. Verify by recomputing the HMAC and comparing in constant time (a plain `===` leaks how many leading characters matched), then check `exp > now`. Read `apps/api/src/storage/adapters/local-disk.adapter.ts` and `files.controller.ts` for the real version.",
      },
    ],
  },
  {
    id: "p1",
    phase: 1,
    title: "Phase 1: API foundation",
    intro:
      "Goal: the request lifecycle (config → pipes → filters → interceptors) and Prisma workflow.",
    items: [
      {
        title: "Fail-fast environment validation",
        task: "Write `validateEnv(raw)` that runs the Zod schema on `process.env`, treats blank `KEY=` values as unset (so defaults apply), and throws one error listing every problem. Run `pnpm --filter @repo/api test -- env.schema`.",
        hints: [
          "Filter out entries whose value is a whitespace-only string before parsing.",
          "`z.prettifyError` formats all issues.",
        ],
        solution:
          "Blank values are removed first, otherwise `PORT=` would fail the number check instead of using the default. `safeParse` collects every issue, so the developer fixes everything in one go.",
        solutionCode: [{ path: "apps/api/src/config/env.schema.ts", symbol: "validateEnv" }],
      },
      {
        title: "Validate bodies with shared Zod schemas",
        task: "Write `createZodDto(schema)` so a controller can write `class LoginDto extends createZodDto(loginSchema) {}` and a global pipe validates `@Body() body: LoginDto` with that schema.",
        hints: [
          "The class needs a static reference to the schema that the pipe can find via `metadata.metatype`.",
        ],
        solution:
          "The DTO class only carries the schema as a static property; the global `ZodValidationPipe` reads `metadata.metatype.schema` and parses the value, turning Zod issues into a 400 with `details`. The same schema is used by the web form.",
        solutionCode: [
          { path: "apps/api/src/common/pipes/zod-validation.pipe.ts", symbol: "createZodDto" },
        ],
      },
      {
        title: "One error format for everything",
        task: "Write an exception filter that returns `{ error: { code, message, details?, requestId } }` for every error: `HttpException`s keep their status; Prisma P2002 becomes 409 and P2025 404; anything else becomes 500 **without** leaking the message. Run `pnpm --filter @repo/api test -- all-exceptions`.",
        hints: [
          "`@Catch()` with no arguments catches everything.",
          "Log the real error for 500s; send a generic message.",
        ],
        solution:
          "Map known error types to status + code, default to 500. The request id ties the response to the log line, which is how you debug a 500 the user reports.",
        solutionCode: [
          {
            path: "apps/api/src/common/filters/all-exceptions.filter.ts",
            symbol: "AllExceptionsFilter",
          },
        ],
      },
      {
        title: "Pagination helper",
        task: "Write `toSkipTake({ page, pageSize })` for Prisma (`page` starts at 1).",
        solution:
          "`skip = (page - 1) * pageSize`, `take = pageSize`. The query schema in `@repo/types` already clamps `pageSize`.",
        solutionCode: [
          { path: "apps/api/src/common/pagination/pagination.ts", symbol: "toSkipTake" },
        ],
      },
      {
        title: "Your first migration, the right way",
        task: "Add a model `Announcement { id, title, body, createdAt, updatedAt }` mapped to `announcements`. Create the migration with `db:migrate:create --name add_announcements`, read the SQL, apply it with `db:migrate`, regenerate the client. Then delete your work: `git restore`, drop the table, and remove the migration folder.",
        hints: [
          "Copy conventions from `prisma/schema/system.prisma` (UUID v7 id, `@map`, `@@map`).",
        ],
        solution:
          "The point is the workflow: `--create-only` gives you a chance to review or hand-edit SQL before it touches any database. Applied migrations are history; you never edit them, you add new ones.",
      },
    ],
  },
  {
    id: "p2",
    phase: 2,
    title: "Phase 2: Authentication",
    intro:
      "Goal: understand sessions as refresh-token families, and the small pure helpers around users.",
    items: [
      {
        title: "Refresh-token rotation with reuse detection",
        task: "Implement `SessionService.rotate(rawToken, meta)`: look the token up by its SHA-256 hash; refuse revoked/expired/wrong-audience tokens; if it was **already rotated**, revoke the whole session (unless it was rotated within a short grace window, for two tabs refreshing together); otherwise claim it atomically and issue a new pair in the same family. Run `pnpm --filter @repo/api test -- session.service`.",
        hints: [
          '"Claim atomically" = `updateMany({ where: { id, rotatedAt: null } , data: { rotatedAt: now } })` and check `count === 1`.',
          "The family id is the session id; revoking a session revokes all tokens in the family.",
        ],
        solution:
          "A refresh token can be used once. If an old one comes back, either the user or a thief has a copy, and you can't tell which, so the safe move is to end the session. The conditional `updateMany` closes the race where two requests use the same token at the same moment.",
        solutionCode: [
          { path: "apps/api/src/modules/auth/session.service.ts", symbol: "SessionService.rotate" },
        ],
      },
      {
        title: "Default usernames",
        task: "Write `generateUsername(fullName, email, attempt)`: lowercase letters from the name (fall back to the email's local part, then `user`), plus random digits; longer random part on later attempts. Must always match the username rules in `@repo/types`. Run `pnpm --filter @repo/api test -- identifiers`.",
        solution:
          "Normalise, strip to `[a-z0-9]`, trim length, append digits. Retries add digits so collisions become rare.",
        solutionCode: [
          { path: "apps/api/src/modules/users/identifiers.ts", symbol: "generateUsername" },
        ],
      },
      {
        title: "Profile completion",
        task: "Write `profileCompletion(profile)` returning 0–100 over ten equally weighted items; whitespace-only text counts as empty. Run `pnpm --filter @repo/api test -- profile-completion`.",
        solutionCode: [
          { path: "apps/api/src/modules/users/profile-completion.ts", symbol: "profileCompletion" },
        ],
        solution:
          "Count filled items, `Math.round(filled / total * 100)`. Keeping it pure makes it trivial to test.",
      },
      {
        title: "Deny by default",
        task: "Explain (or rebuild) how every route requires a signed-in user unless marked `@Public()`. Which file registers the guard globally, and how does the guard read the decorator?",
        solution:
          "`JwtAuthGuard` is registered as an `APP_GUARD` provider, so it runs for every route. `@Public()` is `SetMetadata(IS_PUBLIC, true)`; the guard asks the `Reflector` for that metadata on the handler and class and skips authentication if it is set. Forgetting a decorator therefore fails closed (401), never open.",
      },
    ],
  },
  {
    id: "p3",
    phase: 3,
    title: "Phase 3: Web foundation",
    items: [
      {
        title: "Route access decisions",
        task: "Write `decideAccess(pathname, search, { access, sessionHint })` for the proxy: protected page without an access cookie → `/refresh?next=…` if the session hint exists, else `/login?next=…`; login/register while signed in → dashboard; keep the locale prefix. Run `pnpm --filter @repo/web test -- route-access`.",
        hints: [
          "First split `/hi/dashboard/x` into `hi` and `/dashboard/x`.",
          "Encode `next` with `encodeURIComponent`.",
        ],
        solution:
          "Making it a pure function (no Next.js objects) means every branch can be unit tested. It is only optimistic: the API still enforces everything.",
        solutionCode: [{ path: "apps/web/lib/route-access.ts", symbol: "decideAccess" }],
      },
      {
        title: "Safe redirects after login",
        task: "Write `safeNext(value, fallback)` that only allows same-site paths (starts with one `/`, not `//`, no backslashes) to prevent open redirects.",
        solutionCode: [{ path: "apps/web/lib/safe-path.ts", symbol: "safeNext" }],
        solution:
          "`//evil.com` and `/\\evil.com` are treated by browsers as other hosts, which is why they are rejected.",
      },
      {
        title: "One shared silent refresh",
        task: "In a fetch wrapper, when several requests get 401 at once, only **one** `POST /auth/refresh` may run; the others wait for it and then retry once. Sketch it, then compare with `apps/web/lib/api/client.ts`.",
        hints: [
          "Keep a module-level `let refreshing: Promise<boolean> | null`.",
          "Clear it when the promise settles, not on a timer.",
        ],
        solution:
          "Store the in-flight refresh promise; every 401 awaits the same promise. After it resolves, retry the original request once; if refresh failed, send the user to login. Running several refreshes in parallel would trip reuse detection from exercise 2.1 and log the user out.",
      },
    ],
  },
  {
    id: "p4",
    phase: 4,
    title: "Phase 4: Admin access control",
    items: [
      {
        title: "Permission guard",
        task: 'Write a guard that reads `@RequirePermissions("a", "b")` metadata and allows the request only if the current admin\'s permission set contains all of them; respond 403 with `details.required`.',
        solutionCode: [
          {
            path: "apps/api/src/modules/admin/access/permissions.guard.ts",
            symbol: "PermissionsGuard",
          },
        ],
        solution:
          "Same `Reflector` pattern as `@Public()`. Permissions are loaded fresh per request by the admin JWT strategy, so a role change applies immediately.",
      },
      {
        title: "TOTP codes that can't be replayed",
        task: "TOTP codes are valid for 30 s (±1 step drift). How do you stop the same code being used twice? Write the update that accepts a code only if its time step is greater than the last one used.",
        solution:
          "Store `last_totp_step` on the admin. Accept the code only with a conditional update: `updateMany({ where: { id, OR: [{ lastTotpStep: null }, { lastTotpStep: { lt: step } }] }, data: { lastTotpStep: step } })` and `count === 1`. Two parallel logins with the same code can't both win. See `apps/api/src/modules/admin/auth/`.",
      },
      {
        title: "Privilege escalation rules",
        task: "List the rules that stop an admin from giving themselves more power, then find where each is enforced in `apps/api/src/modules/admin/`.",
        solution:
          "You can't: change your own role/scopes/status; grant permissions you don't have (in roles, invites or role changes); edit a role you hold; act on an admin with more permissions; demote or deactivate the last active Super Admin; edit built-in roles. They live in the admins and roles services and are covered by `test/admin.e2e-spec.ts`.",
      },
    ],
  },
  {
    id: "p5",
    phase: 5,
    title: "Phase 5: Content and tests",
    items: [
      {
        title: "Content workflow as a table",
        task: "Implement `nextStatus(current, action, permissions)` for `submit`, `publish`, `reject`, `unpublish`: 403 if the permission is missing, 409 if the transition isn't allowed from the current status. Run `pnpm --filter @repo/api test -- workflow`.",
        solutionCode: [
          { path: "apps/api/src/modules/content/shared/workflow.ts", symbol: "nextStatus" },
        ],
        solution:
          "A rules table (`from`, `to`, `needs`) beats nested ifs: the whole state machine is visible at once and easy to test.",
      },
      {
        title: "Scoring without floating-point errors",
        task: "Write `scoreAttempt({ answerKey, answers, marksPerQuestion, negativeMarks })` returning score, max, correct, wrong, unanswered. 3 wrong answers at −0.33 must give exactly −0.99. Run `pnpm --filter @repo/api test -- scoring`.",
        hints: ["Convert marks to integer hundredths first."],
        solutionCode: [
          { path: "apps/api/src/modules/content/attempts/scoring.ts", symbol: "scoreAttempt" },
        ],
        solution:
          "Work in integers (hundredths) and divide once at the end. Iterating over the **answer key** ignores answers for questions that aren't in the test.",
      },
      {
        title: "Sanitise rich text",
        task: "Notes are written in a rich-text editor and rendered as HTML to students. Write `sanitizeNoteHtml(html)` with an allow-list so `<script>`, `onerror=`, `javascript:` links and inline styles disappear. Run `pnpm --filter @repo/api test -- sanitize`.",
        solutionCode: [
          { path: "apps/api/src/modules/content/shared/sanitize.ts", symbol: "sanitizeNoteHtml" },
        ],
        solution:
          "Allow-list (tags, attributes, URL schemes) rather than block-list: anything not explicitly allowed is removed. Sanitise on the server when saving, never trust the editor.",
      },
      {
        title: "Rank attempts in SQL",
        task: "Write the SQL that ranks first attempts of a test by score (desc), then time taken (asc), giving equal ranks for ties.",
        solution:
          "```\nSELECT user_id, score, time_taken_sec,\n       RANK() OVER (ORDER BY score DESC, time_taken_sec ASC) AS rank\nFROM test_attempts\nWHERE test_id = $1 AND is_ranked AND status = 'submitted';\n```\n`RANK()` gives ties the same rank and skips the next numbers (1, 1, 3). The real query is in `apps/api/src/modules/content/attempts/`.",
      },
    ],
  },
  {
    id: "p6",
    phase: 6,
    title: "Phase 6: Payments",
    items: [
      {
        title: "Verify a Razorpay checkout signature",
        task: "Razorpay sends `razorpay_order_id`, `razorpay_payment_id` and `razorpay_signature`. Compute the expected signature (HMAC-SHA256 of `order_id|payment_id` with the key secret) and compare it safely.",
        solutionCode: [
          {
            path: "apps/api/src/modules/payments/gateway/signatures.ts",
            symbol: "checkoutSignature",
          },
          { path: "apps/api/src/modules/payments/gateway/signatures.ts", symbol: "safeEqualHex" },
        ],
        solution:
          "Constant-time comparison avoids leaking how much of the signature matched. A valid signature is still not enough: the server also fetches the payment from Razorpay and checks the amount.",
      },
      {
        title: "Idempotent fulfilment",
        task: "The browser's verify call and the webhook can arrive at the same time, or twice. Write `fulfil(payment)` so the order is marked paid, the receipt number assigned and the subscription granted **exactly once**.",
        hints: [
          "Lock the order row: `SELECT … FOR UPDATE` inside a transaction.",
          "If it's already paid, return early.",
        ],
        solutionCode: [
          {
            path: "apps/api/src/modules/payments/payments.service.ts",
            symbol: "PaymentsService.fulfil",
          },
        ],
        solution:
          "The row lock serialises the two paths; the second one sees `paid` and does nothing. Webhook events are also deduplicated by their unique gateway event id.",
      },
    ],
  },
  {
    id: "p7",
    phase: 7,
    title: "Phase 7: Rewards",
    items: [
      {
        title: "How many points can be used?",
        task: "Write `usablePoints({ payablePaise, balance, pointValuePaise, maxRedeemPercent, minChargePaise })`: at most `maxRedeemPercent` of the order, never below the gateway's minimum charge, never more than the balance. Run `pnpm --filter @repo/types test -- rewards`.",
        solutionCode: [{ path: "packages/types/src/rewards.ts", symbol: "usablePoints" }],
        solution:
          "Compute the cap in paise, convert to points with `floor`, clamp to the balance and to ≥ 0. It lives in `@repo/types` so checkout UI and API agree.",
      },
      {
        title: "Spend points FIFO without overspending",
        task: "Write `debit(tx, { userId, points })`: lock the user, read unexpired lots with remaining points ordered by soonest expiry, take from each until done, record which lots were used, and fail with `INSUFFICIENT_POINTS` if there aren't enough.",
        hints: [
          "`pg_advisory_xact_lock(hashtextextended(userId, 7))` serialises writes per user until the transaction ends.",
        ],
        solutionCode: [
          { path: "apps/api/src/modules/rewards/points.service.ts", symbol: "PointsService.lock" },
          { path: "apps/api/src/modules/rewards/points.service.ts", symbol: "PointsService.debit" },
        ],
        solution:
          "Without the lock, two parallel checkouts both read 100 points and both spend 60. Recording allocations lets a refund put points back into the exact lots they came from.",
      },
    ],
  },
  {
    id: "p8",
    phase: 8,
    title: "Phase 8: Leaderboards",
    items: [
      {
        title: "Week and month boundaries in IST",
        task: "Write `periodStart(period, now)` returning the UTC instant of Monday 00:00 IST (weekly) or the 1st 00:00 IST (monthly). Run `pnpm --filter @repo/types test -- leaderboard`.",
        hints: ["IST is UTC+5:30 all year: shift by 330 minutes, use UTC getters, shift back."],
        solutionCode: [{ path: "packages/types/src/leaderboard.ts", symbol: "periodStart" }],
        solution:
          'Shifting into "IST wall-clock in UTC fields" avoids depending on the server\'s time zone.',
      },
      {
        title: "Rebuild a board in one statement",
        task: "Write the SQL that rebuilds one exam's weekly board: delete its rows, then insert `user_id, score, rank` from attempts in the period, summing percentage scores of first attempts, ranking ties by accuracy.",
        solution:
          "One transaction: `DELETE FROM leaderboard_entries WHERE …;` then `INSERT INTO leaderboard_entries (…) SELECT user_id, SUM(…) AS score, RANK() OVER (ORDER BY SUM(…) DESC, accuracy DESC) … GROUP BY user_id;`. Readers never see a half-built board. The real statements are in `apps/api/src/modules/leaderboards/leaderboard-compute.service.ts`.",
      },
    ],
  },
  {
    id: "p10",
    phase: 10,
    title: "Phase 10: Push and QR login",
    items: [
      {
        title: "Don't let push become SSRF",
        task: "The API POSTs to whatever push endpoint a browser sends. Write `isAllowedPushEndpoint(endpoint, production)`: in production only https on port 443 to the real push services (FCM, Mozilla, Apple, Windows) and their subdomains; no credentials in the URL.",
        solutionCode: [
          {
            path: "apps/api/src/modules/notifications/push-endpoint.ts",
            symbol: "isAllowedPushEndpoint",
          },
        ],
        solution:
          "Without the allow-list, an attacker could register `http://10.0.0.5/admin` as their endpoint and make the server call into the private network (server-side request forgery).",
      },
      {
        title: "Single-use QR approval",
        task: "Write `approve(id, userId)` for QR login so a code can be decided only once, even if two phones approve at the same moment.",
        hints: ["Redis `SET key value NX` only succeeds if the key doesn't exist."],
        solutionCode: [
          {
            path: "apps/api/src/modules/qr-login/qr-login.service.ts",
            symbol: "QrLoginService.approve",
          },
        ],
        solution:
          'The `NX` write is the atomic "first decision wins". The desktop then gets a short-lived one-time code over the socket and swaps it (`GETDEL`) for its own session.',
      },
    ],
  },
  {
    id: "p11",
    phase: 11,
    title: "Phase 11: Production",
    items: [
      {
        title: "Write the API Dockerfile",
        task: "Write a multi-stage Dockerfile for the API: prune the monorepo to the API's packages, install with the lockfile, build, produce production-only `node_modules` with `pnpm deploy --prod`, and run as the `node` user with only `/app/storage` writable. Compare with `apps/api/Dockerfile`.",
        hints: [
          "`turbo prune @repo/api --docker` splits `out/json` (for the install layer cache) and `out/full`.",
        ],
        solution:
          "Stages: base (Node + pnpm) → pruner → builder (install from `out/json`, copy `out/full`, `turbo run build`, `pnpm deploy --prod /out`) → runner (copy `/out/node_modules`, `dist`, create storage dir, `USER node`, healthcheck). A separate `migrate` target runs `prisma migrate deploy && node dist/cli.js seed` before the API starts.",
      },
      {
        title: "Prove your backups",
        task: "Run `./scripts/prod.sh backup`, then `verify-backup`, against a local production stack (see `docs/DEPLOYMENT.md`). Then delete a row, restore, and confirm it is back.",
        solution:
          "A backup you've never restored is a hope, not a backup. `restore.sh --verify` restores into a scratch database and checks it; the nightly job does this automatically.",
      },
    ],
  },
];
