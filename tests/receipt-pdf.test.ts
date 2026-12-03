import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import {
  receiptPdf,
  pdfResponse,
  type ReceiptData,
} from "@/server/receipt-pdf";
const example: ReceiptData = {
  title: "Ticket de reserva",
  number: "RES-000001",
  status: "RESERVADO · PENDIENTE DE RETIRO Y PAGO",
  customer: "María José Muñoz",
  phone: "56912345678",
  date: "2026-12-03T14:00:00Z",
  total: 5000,
  notes: "Retiro por la tarde.",
  footer: "Presenta este PDF al retirar. Reserva pendiente de pago.",
  lines: [
    {
      id: randomUUID(),
      stock_id: randomUUID(),
      name: "ピカチュウ · Pokémon ex",
      code: "016",
      set_name: "Edición especial",
      game: "pokemon",
      variant: "Holográfica",
      language: "Japonés",
      condition: "NM",
      quantity: 2,
      unit_price: 2500,
      subtotal: 5000,
    },
  ],
};
describe("tickets PDF", () => {
  it("genera un PDF real con español, nombres japoneses y fuente incrustada", async () => {
    const bytes = await receiptPdf(example);
    expect(Buffer.from(bytes).subarray(0, 5).toString()).toBe("%PDF-");
    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getPageCount()).toBe(1);
    expect(pdf.getTitle()).toContain("RES-000001");
    expect(bytes.length).toBeLessThan(150_000);
    const response = pdfResponse(bytes, "RES-000001");
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(response.headers.get("content-disposition")).toContain(
      'attachment; filename="RES-000001.pdf"',
    );
    expect(response.headers.get("cache-control")).toContain("no-store");
  });
  it("pagina pedidos largos y notas extensas sin perder líneas", async () => {
    const lines = Array.from({ length: 100 }, (_, i) => ({
      ...example.lines[0],
      id: randomUUID(),
      name: `${i + 1}. Saint Gunko - ${"Carta especial de colección ".repeat(6)}`,
      set_name:
        "The Dominance of God - edición alternativa especial para coleccionistas",
      variant: "Holy Knights of God Super Alternate Art",
    }));
    const bytes = await receiptPdf({
      ...example,
      total: 500000,
      lines,
      notes: "Notas de retiro. ".repeat(50),
    });
    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getPageCount()).toBeGreaterThan(10);
    expect(pdf.getPageCount()).toBeLessThan(30);
  });
});
