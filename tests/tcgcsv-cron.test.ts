import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "@/app/api/cron/tcgcsv/route";

const mocks = vi.hoisted(() => ({ getDb: vi.fn(), sync: vi.fn() }));
vi.mock("@/server/db", () => ({ getDb: mocks.getDb }));
vi.mock("@/server/tcgcsv", () => ({ syncTcgcsv: mocks.sync }));
beforeEach(() => {
  vi.resetAllMocks();
});
afterEach(() => vi.unstubAllEnvs());
describe("autorización de la descarga diaria", () => {
  it("rechaza solicitudes si no se configuró un secreto", async () => {
    vi.stubEnv("CRON_SECRET", "");
    expect(
      (await GET(new NextRequest("https://example.test/api/cron/tcgcsv")))
        .status,
    ).toBe(401);
    expect(mocks.getDb).not.toHaveBeenCalled();
  });
  it("rechaza un secreto incorrecto sin consultar la base ni el proveedor", async () => {
    vi.stubEnv("CRON_SECRET", "test-only-cron-token");
    const result = await GET(
      new NextRequest("https://example.test/api/cron/tcgcsv", {
        headers: { authorization: "Bearer incorrecto" },
      }),
    );
    expect(result.status).toBe(401);
    expect(mocks.getDb).not.toHaveBeenCalled();
    expect(mocks.sync).not.toHaveBeenCalled();
  });
  it("acepta el secreto del cron y ejecuta la sincronización", async () => {
    vi.stubEnv("CRON_SECRET", "test-only-cron-token");
    mocks.getDb.mockResolvedValue({});
    mocks.sync.mockResolvedValue({ status: "updated", cards: 159 });
    const result = await GET(
      new NextRequest("https://example.test/api/cron/tcgcsv", {
        headers: { authorization: "Bearer test-only-cron-token" },
      }),
    );
    expect(result.status).toBe(200);
    expect(await result.json()).toEqual({ status: "updated", cards: 159 });
    expect(mocks.sync).toHaveBeenCalledTimes(1);
  });
});
