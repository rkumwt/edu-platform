import { Paginated, toSkipTake } from "./pagination.js";

describe("pagination", () => {
  it("computes skip/take", () => {
    expect(toSkipTake({ page: 1, pageSize: 20 })).toEqual({ skip: 0, take: 20 });
    expect(toSkipTake({ page: 3, pageSize: 25 })).toEqual({ skip: 50, take: 25 });
  });

  it("computes meta", () => {
    expect(new Paginated(["a"], 41, { page: 2, pageSize: 20 }).meta).toEqual({
      page: 2,
      pageSize: 20,
      total: 41,
      totalPages: 3,
    });
    expect(new Paginated([], 0, { page: 1, pageSize: 20 }).meta.totalPages).toBe(0);
  });
});
