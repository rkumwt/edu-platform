import { type PermissionKey } from "@repo/types";
import { nextStatus, statusAfterEdit } from "./workflow.js";

const manager = new Set<PermissionKey>(["content.manage"]);
const publisher = new Set<PermissionKey>(["content.manage", "content.publish"]);
const code = (fn: () => unknown) => {
  try {
    fn();
    return "ok";
  } catch (e) {
    return (e as { getResponse: () => { code: string } }).getResponse().code;
  }
};

describe("content workflow", () => {
  it("Content Manager can submit drafts but never publish", () => {
    expect(nextStatus("draft", "submit", manager)).toBe("in_review");
    expect(code(() => nextStatus("in_review", "publish", manager))).toBe("MISSING_PERMISSION");
    expect(code(() => nextStatus("in_review", "reject", manager))).toBe("MISSING_PERMISSION");
  });

  it("publisher publishes, rejects and unpublishes", () => {
    expect(nextStatus("in_review", "publish", publisher)).toBe("published");
    expect(nextStatus("draft", "publish", publisher)).toBe("published");
    expect(nextStatus("in_review", "reject", publisher)).toBe("draft");
    expect(nextStatus("published", "unpublish", publisher)).toBe("draft");
  });

  it("rejects impossible transitions", () => {
    expect(code(() => nextStatus("published", "submit", publisher))).toBe("INVALID_TRANSITION");
    expect(code(() => nextStatus("draft", "reject", publisher))).toBe("INVALID_TRANSITION");
    expect(code(() => nextStatus("in_review", "submit", manager))).toBe("INVALID_TRANSITION");
  });

  it("edits send content back to draft, except published", () => {
    expect(statusAfterEdit("in_review")).toBe("draft");
    expect(code(() => statusAfterEdit("published"))).toBe("UNPUBLISH_FIRST");
  });
});
