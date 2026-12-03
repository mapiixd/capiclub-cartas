import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "@/app/api/reservations/route";
import { GET as customerPdf } from "@/app/api/reservations/[token]/pdf/route";
import { GET as recover } from "@/app/api/reservations/[token]/route";
import { GET as adminPdf } from "@/app/api/admin/reservations/[id]/pdf/route";
import { GET as ticketPdf } from "@/app/api/tickets/[id]/pdf/route";
import { DomainError } from "@/server/inventory";
const mocks = vi.hoisted(() => ({
  getDb: vi.fn(),
  create: vi.fn(),
  get: vi.fn(),
  admin: vi.fn(),
  pdf: vi.fn(),
}));
vi.mock("@/server/db", () => ({ getDb: mocks.getDb }));
vi.mock("@/server/reservations", () => ({
  createReservation: mocks.create,
  getReservation: mocks.get,
}));
vi.mock("@/server/auth", () => ({ requireAdmin: mocks.admin }));
vi.mock("@/server/receipt-pdf", () => ({
  receiptPdf: mocks.pdf,
  pdfResponse: vi.fn(),
  reservationReceiptData: vi.fn(),
}));
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("APP_URL", "https://cartas.example.test");
});
afterEach(() => vi.unstubAllEnvs());
const body = {
  requestKey: "ed4f5d22-4035-4f13-b97d-43d96d6e9c45",
  accessToken: "a".repeat(64),
  customer: "Cliente QA",
  phone: "56912345678",
  notes: "",
  lines: [
    {
      stockId: "14329f58-6126-489e-b0e9-8a5396260dfb",
      quantity: 1,
      expectedPrice: 2500,
    },
  ],
};
describe("fronteras públicas de reservas y PDF", () => {
  it("recupera una confirmación interrumpida por su token privado sin exponer datos personales", async () => {
    mocks.getDb.mockResolvedValue({});
    mocks.get.mockResolvedValue({
      reservation: {
        number: 9,
        status: "pending",
        customer: "Privado",
        phone: "Privado",
      },
      lines: [],
    });
    const response = await recover(new Request("https://cartas.example.test"), {
      params: Promise.resolve({ token: body.accessToken }),
    });
    expect(await response.json()).toEqual({ number: 9, status: "pending" });
    expect(response.headers.get("cache-control")).toContain("no-store");
  });
  it("recuperar no crea pedidos ni acepta números de reserva en lugar del token", async () => {
    const response = await recover(new Request("https://cartas.example.test"), {
      params: Promise.resolve({ token: "RES-000009" }),
    });
    expect(response.status).toBe(404);
    expect(mocks.getDb).not.toHaveBeenCalled();
    expect(mocks.create).not.toHaveBeenCalled();
  });
  it("rechaza otros orígenes antes de consultar la base", async () => {
    const response = await POST(
      new NextRequest("https://cartas.example.test/api/reservations", {
        method: "POST",
        headers: { origin: "https://otro.example.test" },
        body: JSON.stringify(body),
      }),
    );
    expect(response.status).toBe(403);
    expect(mocks.getDb).not.toHaveBeenCalled();
  });
  it("rechaza teléfonos y tokens inválidos antes de apartar stock", async () => {
    for (const bad of [
      { ...body, phone: "123" },
      { ...body, accessToken: "predecible" },
    ]) {
      const response = await POST(
        new NextRequest("https://cartas.example.test/api/reservations", {
          method: "POST",
          headers: { origin: "https://cartas.example.test" },
          body: JSON.stringify(bad),
        }),
      );
      expect(response.status).toBe(400);
    }
    expect(mocks.getDb).not.toHaveBeenCalled();
  });
  it("crea una reserva sin login y devuelve solo su enlace privado y número", async () => {
    mocks.getDb.mockResolvedValue({});
    mocks.create.mockResolvedValue({ id: "private-admin-id", number: 7 });
    const response = await POST(
      new NextRequest("https://cartas.example.test/api/reservations", {
        method: "POST",
        headers: {
          origin: "https://cartas.example.test",
          "x-vercel-forwarded-for": "192.0.2.10",
        },
        body: JSON.stringify(body),
      }),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      number: 7,
      url: `/reservas/${body.accessToken}`,
    });
    expect(mocks.admin).not.toHaveBeenCalled();
    expect(response.headers.get("cache-control")).toContain("no-store");
  });
  it("no genera el PDF de un token que no corresponde a un pedido", async () => {
    mocks.getDb.mockResolvedValue({});
    mocks.get.mockResolvedValue(null);
    const response = await customerPdf(
      new Request("https://cartas.example.test"),
      { params: Promise.resolve({ token: "b".repeat(64) }) },
    );
    expect(response.status).toBe(404);
    expect(mocks.pdf).not.toHaveBeenCalled();
  });
  it("los PDF de administración y ventas exigen sesión antes de acceder a los datos", async () => {
    mocks.admin.mockRejectedValue(
      new DomainError("Inicia sesión para continuar.", 401),
    );
    const context = { params: Promise.resolve({ id: body.requestKey }) };
    expect(
      (await adminPdf(new Request("https://cartas.example.test"), context))
        .status,
    ).toBe(401);
    expect(
      (await ticketPdf(new Request("https://cartas.example.test"), context))
        .status,
    ).toBe(401);
    expect(mocks.getDb).not.toHaveBeenCalled();
    expect(mocks.pdf).not.toHaveBeenCalled();
  });
});
