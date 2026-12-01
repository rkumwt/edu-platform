import { applySoftDeleteFilter, SOFT_DELETE_MODELS } from "./soft-delete.extension.js";

describe("applySoftDeleteFilter", () => {
  // The real set is empty until Phase 2; exercise the logic with a fake model.
  beforeAll(() => (SOFT_DELETE_MODELS as Set<string>).add("Widget"));
  afterAll(() => (SOFT_DELETE_MODELS as Set<string>).delete("Widget"));

  it("adds deletedAt: null to reads of soft-delete models", () => {
    expect(applySoftDeleteFilter("Widget", "findMany", { where: { name: "a" } })).toEqual({
      where: { name: "a", deletedAt: null },
    });
    expect(applySoftDeleteFilter("Widget", "count", {})).toEqual({ where: { deletedAt: null } });
    expect(applySoftDeleteFilter("Widget", "findUnique", { where: { id: "1" } })).toEqual({
      where: { id: "1", deletedAt: null },
    });
  });

  it("leaves writes alone", () => {
    const args = { where: { id: "1" }, data: { name: "b" } };
    expect(applySoftDeleteFilter("Widget", "update", args)).toBe(args);
    expect(applySoftDeleteFilter("Widget", "delete", args)).toBe(args);
  });

  it("leaves other models alone", () => {
    const args = { where: { id: "1" } };
    expect(applySoftDeleteFilter("SeedRun", "findMany", args)).toBe(args);
  });

  it("respects an explicit deletedAt condition (opt-out)", () => {
    const onlyDeleted = { where: { deletedAt: { not: null } } };
    expect(applySoftDeleteFilter("Widget", "findMany", onlyDeleted)).toBe(onlyDeleted);
    const all = { where: { deletedAt: undefined } };
    expect(applySoftDeleteFilter("Widget", "findMany", all)).toBe(all);
  });
});
