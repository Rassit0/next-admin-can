import { getNews } from "../actions/get";
import { api } from "@/utils/api";

jest.mock("@/utils/api", () => ({
  api: {
    get: jest.fn(),
  },
}));

jest.mock("@/utils", () => ({
  handleServerAction: (fn: () => Promise<any>) => fn(),
}));

describe("getNews sorting query construction", () => {
  const mockedGet = api.get as jest.Mock;

  beforeEach(() => {
    mockedGet.mockReset();
    mockedGet.mockResolvedValue([]);
  });

  it("calls base endpoint without query params when called with no arguments", async () => {
    const res = await getNews();

    expect(res.error).toBe(false);
    expect(mockedGet).toHaveBeenCalledWith(
      "news",
      expect.objectContaining({
        next: expect.objectContaining({
          tags: ["admin-news"],
        }),
      }),
    );
  });

  it.each([
    ["title", "asc"],
    ["category", "desc"],
    ["status", "asc"],
    ["publishedAt", "desc"],
  ] as const)(
    "forwards valid sortField=%s and orderBy=%s",
    async (sortField, orderBy) => {
      await getNews({ sortField, orderBy });

      expect(mockedGet).toHaveBeenCalledWith(
        `news?sortField=${sortField}&orderBy=${orderBy}`,
        expect.anything(),
      );
    },
  );

  it("ignores unwhitelisted sortField and invalid orderBy values", async () => {
    await getNews({
      sortField: "passwordHash",
      orderBy: "sideways",
    });

    expect(mockedGet).toHaveBeenCalledWith("news", expect.anything());
  });
});
