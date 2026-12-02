import { ConflictException, ForbiddenException } from "@nestjs/common";
import { type ContentStatus, type PermissionKey, type WorkflowAction } from "@repo/types";

/**
 * draft ──submit──▶ in_review ──publish──▶ published
 *   ▲                  │                      │
 *   └──────reject──────┘                      │
 *   └────────────────unpublish────────────────┘
 *
 * submit needs content.manage; publish/reject/unpublish need content.publish.
 * A publisher may also publish straight from draft (fixing a typo shouldn't
 * need a second person), but a Content Manager can never publish.
 */
const RULES: Record<
  WorkflowAction,
  { from: ContentStatus[]; to: ContentStatus; needs: PermissionKey }
> = {
  submit: { from: ["draft"], to: "in_review", needs: "content.manage" },
  publish: { from: ["draft", "in_review"], to: "published", needs: "content.publish" },
  reject: { from: ["in_review"], to: "draft", needs: "content.publish" },
  unpublish: { from: ["published"], to: "draft", needs: "content.publish" },
};

export function nextStatus(
  current: ContentStatus,
  action: WorkflowAction,
  permissions: ReadonlySet<PermissionKey>,
): ContentStatus {
  const rule = RULES[action];
  if (!permissions.has(rule.needs)) {
    throw new ForbiddenException({
      code: "MISSING_PERMISSION",
      message: `You need ${rule.needs} to ${action}`,
      details: { required: [rule.needs] },
    });
  }
  if (!rule.from.includes(current)) {
    throw new ConflictException({
      code: "INVALID_TRANSITION",
      message: `Can't ${action} content that is ${current.replace("_", " ")}`,
    });
  }
  return rule.to;
}

/** Editing is allowed in draft and in review; editing something in review sends it back to draft. */
export function statusAfterEdit(current: ContentStatus): ContentStatus {
  if (current === "published") {
    throw new ConflictException({
      code: "UNPUBLISH_FIRST",
      message: "Published content can't be edited. Unpublish it first.",
    });
  }
  return "draft";
}

/** Timestamps/people that go with a transition. */
export function transitionData(
  action: WorkflowAction,
  to: ContentStatus,
  adminId: string,
  note?: string,
) {
  const now = new Date();
  switch (action) {
    case "submit":
      return { status: to, submittedAt: now, reviewNote: null };
    case "publish":
      return { status: to, publishedAt: now, publishedById: adminId, reviewNote: null };
    case "reject":
      return { status: to, submittedAt: null, reviewNote: note ?? null };
    case "unpublish":
      return { status: to, publishedAt: null, publishedById: null, submittedAt: null };
  }
}
