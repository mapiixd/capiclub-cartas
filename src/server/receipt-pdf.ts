import { readFile } from "node:fs/promises";
import { join } from "node:path";
import PDFDocument from "pdfkit";
import type {
  ReservationDetail,
  ReservationLine,
  TicketLine,
} from "@/lib/types";
import { gameNames } from "@/lib/types";
import { dateTime, money, reservationNumber, ticketNumber } from "@/lib/format";

export interface ReceiptData {
  title: string;
  number: string;
  status: string;
  customer: string;
  phone?: string;
  date: string;
  total: number;
  notes: string;
  footer: string;
  lines: (TicketLine | ReservationLine)[];
}
export function reservationReceiptData({
  reservation: r,
  lines,
}: ReservationDetail): ReceiptData {
  return {
    title: "Ticket de reserva",
    number: reservationNumber(r.number),
    customer: r.customer,
    phone: r.phone,
    date: r.created_at,
    total: r.total,
    lines,
    status:
      r.status === "pending"
        ? "RESERVADO · PENDIENTE DE RETIRO Y PAGO"
        : r.status === "cancelled"
          ? "RESERVA CANCELADA"
          : r.ticket_status === "cancelled"
            ? "VENTA ANULADA"
            : "RETIRADO Y PAGADO",
    notes: [
      r.notes,
      r.cancel_reason ? `Cancelación: ${r.cancel_reason}` : "",
      r.ticket_number ? `Venta: ${ticketNumber(r.ticket_number)}` : "",
    ]
      .filter(Boolean)
      .join("\n"),
    footer:
      r.status === "pending"
        ? "Presenta este código o PDF al retirar en la tienda. El pedido está reservado y pendiente de pago. Para cancelar, contacta a la tienda. Este documento acredita la reserva; no acredita un pago."
        : "Consulta el estado actualizado de tu pedido en el enlace de tu reserva.",
  };
}
export async function receiptPdf(data: ReceiptData) {
  const logoBytes = await readFile(join(process.cwd(), "src/app/apple-icon.png"));
  const document = new PDFDocument({
    autoFirstPage: false,
    bufferPages: true,
    margin: 0,
    font: join(process.cwd(), "assets/fonts/NotoSansJP-Regular.otf"),
    info: {
      Title: `${data.title} ${data.number}`,
      Author: process.env.NEXT_PUBLIC_STORE_NAME || "CapiClub Cartas",
    },
  });
  const chunks: Buffer[] = [];
  const output = new Promise<Uint8Array>((resolve, reject) => {
    document.on("data", (chunk) => chunks.push(chunk));
    document.on("end", () => resolve(Buffer.concat(chunks)));
    document.on("error", reject);
  });
  const ink = "#202b40",
    muted = "#66758c",
    accent = "#e75f38",
    line = "#e3e8ef";
  let y = 0;
  const clean = (text: string) =>
    text.replace(/[\u0000-\u001f\u007f]/g, " ").normalize("NFC");
  const width = (text: string, size = 10) =>
    document.fontSize(size).widthOfString(clean(text));
  function text(value: string, x: number, top: number, size = 10, color = ink) {
    document
      .fontSize(size)
      .fillColor(color)
      .text(clean(value), x, 841.89 - top, { lineBreak: false });
  }
  function wrap(value: string, maxWidth: number, size = 10) {
    const result: string[] = [];
    for (const paragraph of value.split(/\r?\n/)) {
      let current = "";
      for (const char of clean(paragraph)) {
        if (current && width(current + char, size) > maxWidth) {
          const space = current.lastIndexOf(" ");
          if (space > 0) {
            result.push(current.slice(0, space).trimEnd());
            current = current.slice(space + 1) + char;
          } else {
            result.push(current.trimEnd());
            current = char.trimStart();
          }
        } else current += char;
      }
      result.push(current.trimEnd());
    }
    return result;
  }
  function newPage() {
    document.addPage({ size: [595.28, 841.89], margin: 0 });
    y = 800;
    document.image(logoBytes, 42, 43.89, { width: 52, height: 52 });
    text(process.env.NEXT_PUBLIC_STORE_NAME || "CapiClub Cartas", 108, y, 17);
    text(`${data.title} · ${data.number}`, 108, y - 27, 10, muted);
    document
      .moveTo(42, 111.89)
      .lineTo(553, 111.89)
      .lineWidth(2)
      .strokeColor(accent)
      .stroke();
    y = 709;
  }
  function ensure(height: number) {
    if (y - height < 66) newPage();
  }
  function paragraph(value: string, size = 10, color = ink) {
    for (const row of wrap(value, 511, size)) {
      ensure(size + 7);
      text(row, 42, y, size, color);
      y -= size + 6;
    }
  }
  function tableHeader() {
    ensure(35);
    document.rect(42, 841.89 - y, 511, 26).fill("#f5f7fa");
    text("CARTA / VARIANTE", 50, y - 7, 8, muted);
    text("CANT.", 347, y - 7, 8, muted);
    text("PRECIO UNIT.", 398, y - 7, 8, muted);
    text("SUBTOTAL", 489, y - 7, 8, muted);
    y -= 38;
  }
  newPage();
  paragraph(data.status, 12, accent);
  paragraph(`Fecha: ${dateTime(data.date)}`, 9, muted);
  paragraph(`Cliente: ${data.customer || "Venta en tienda"}`);
  if (data.phone) paragraph(`Contacto: ${data.phone}`);
  y -= 15;
  tableHeader();
  for (const item of data.lines) {
    const name = wrap(item.name, 280, 10);
    const metadata = [
      `${gameNames[item.game]} · ${item.code}`,
      ...("set_name" in item && item.set_name ? [item.set_name] : []),
      `${item.variant} · ${item.language} · ${item.condition}`,
    ].flatMap((v) => wrap(v, 280, 8));
    const height = name.length * 15 + metadata.length * 12 + 19;
    if (y - height < 66) {
      newPage();
      tableHeader();
    }
    let rowY = y;
    for (const row of name) {
      text(row, 50, rowY);
      rowY -= 15;
    }
    for (const row of metadata) {
      text(row, 50, rowY, 8, muted);
      rowY -= 12;
    }
    text(String(item.quantity), 358 - width(String(item.quantity), 10) / 2, y);
    text(money(item.unit_price), 472 - width(money(item.unit_price)), y);
    text(money(item.subtotal), 545 - width(money(item.subtotal)), y);
    y -= height;
    document
      .moveTo(42, 841.89 - y - 8)
      .lineTo(553, 841.89 - y - 8)
      .lineWidth(0.5)
      .strokeColor(line)
      .stroke();
  }
  ensure(66);
  y -= 16;
  text("TOTAL CLP", 347, y, 10, muted);
  text(money(data.total), 545 - width(money(data.total), 17), y, 17);
  y -= 48;
  if (data.notes) {
    paragraph("Notas", 9, muted);
    paragraph(data.notes, 9);
    y -= 14;
  }
  paragraph(data.footer, 9, muted);
  const pages = document.bufferedPageRange();
  for (let index = 0; index < pages.count; index++) {
    document.switchToPage(index);
    text("CapiClub · Comprobante interno", 42, 36, 8, muted);
    text(`${index + 1} / ${pages.count}`, 520, 36, 8, muted);
  }
  document.end();
  return output;
}

export function pdfResponse(bytes: Uint8Array, filename: string) {
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename}.pdf"`,
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}
