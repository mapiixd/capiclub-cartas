import { beforeEach, describe, expect, it, vi } from "vitest";
import { openRemoteDatabase } from "@/server/db-remote";
import { createDatabase } from "@/server/db";

const driver = vi.hoisted(() => ({
  options: vi.fn(),
  query: vi.fn(),
  release: vi.fn(),
  connect: vi.fn(),
  poolQuery: vi.fn(),
  end: vi.fn(),
}));
vi.mock("pg", () => ({
  Pool: class {
    constructor(options: unknown) {
      driver.options(options);
    }
    on() {}
    connect = driver.connect;
    query = driver.poolQuery;
    end = driver.end;
  },
}));

beforeEach(() => {
  vi.resetAllMocks();
  driver.connect.mockResolvedValue({
    query: driver.query,
    release: driver.release,
  });
  driver.query.mockResolvedValue({ rows: [] });
  driver.poolQuery.mockResolvedValue({ rows: [] });
  driver.end.mockResolvedValue(undefined);
});

describe("conexión remota y transacciones", () => {
  it("conserva la CA y verifica el servidor aunque la URI contenga sslmode", async () => {
    openRemoteDatabase(
      "postgresql://cards:example@pooler.example.test:6543/postgres?sslmode=verify-full&application_name=cartas",
      "public-root-ca",
    );
    const options = driver.options.mock.calls[0][0];
    const { Client } = await vi.importActual<typeof import("pg")>("pg");
    const client = new Client(options);
    expect(client.ssl).toEqual({
      ca: "public-root-ca",
      rejectUnauthorized: true,
    });
    expect(
      new URL(options.connectionString).searchParams.get("application_name"),
    ).toBe("cartas");
    expect(options.max).toBe(1);
  });
  it("mantiene una venta en el mismo cliente y entrega su resultado después de confirmar", async () => {
    const db = openRemoteDatabase("postgresql://unused");
    driver.query.mockImplementation(async (sql: string) => ({
      rows: sql.startsWith("UPDATE") ? [{ quantity: 2 }] : [],
    }));
    const result = await db.transaction(async (tx) => {
      const rows = await tx.query(
        "UPDATE stock SET quantity=quantity-$1 RETURNING quantity",
        [1],
      );
      await tx.query("INSERT INTO tickets(total) VALUES($1)", [2500]);
      return rows[0].quantity;
    });
    expect(result).toBe(2);
    expect(driver.poolQuery).not.toHaveBeenCalled();
    expect(driver.query.mock.calls.map(([sql]) => sql)).toEqual([
      "BEGIN",
      "UPDATE stock SET quantity=quantity-$1 RETURNING quantity",
      "INSERT INTO tickets(total) VALUES($1)",
      "COMMIT",
    ]);
    expect(driver.release).toHaveBeenCalledExactlyOnceWith(false);
  });

  it("revierte una venta fallida y libera la conexión para la siguiente solicitud", async () => {
    const db = openRemoteDatabase("postgresql://unused");
    const failure = new Error("Stock insuficiente");
    await expect(
      db.transaction(async (tx) => {
        await tx.query("UPDATE stock SET quantity=quantity-$1", [1]);
        throw failure;
      }),
    ).rejects.toBe(failure);
    expect(driver.query).toHaveBeenLastCalledWith("ROLLBACK");
    expect(driver.release).toHaveBeenCalledWith(false);
    expect(await db.transaction(async () => "siguiente venta")).toBe(
      "siguiente venta",
    );
    expect(driver.release).toHaveBeenCalledTimes(2);
  });

  it("descarta una conexión rota si tampoco puede revertir, conservando el error original", async () => {
    const db = openRemoteDatabase("postgresql://unused");
    const failure = new Error("Conexión perdida durante la venta");
    driver.query.mockImplementation(async (sql: string) => {
      if (sql === "ROLLBACK") throw new Error("Socket cerrado");
      return { rows: [] };
    });
    await expect(
      db.transaction(async () => {
        throw failure;
      }),
    ).rejects.toBe(failure);
    expect(driver.release).toHaveBeenCalledExactlyOnceWith(true);
  });

  it("cierra el pool cuando falla la preparación inicial para permitir un reintento limpio", async () => {
    const failure = new Error("Base no disponible");
    driver.connect.mockRejectedValue(failure);
    await expect(createDatabase("postgresql://unused")).rejects.toBe(failure);
    expect(driver.end).toHaveBeenCalledTimes(1);
  });
});
