import { z } from "zod";
import { conditions, games } from "./types";

const text = (max: number) => z.string().trim().max(max);
export const stockSchema = z.object({
  game: z.enum(games),
  source: z.enum(["tcgdex", "optcg", "tcgcsv", "manual"]),
  externalId: text(150).default(""),
  name: text(200).min(1, "Escribe el nombre de la carta."),
  code: text(80).default(""),
  setName: text(200).default(""),
  rarity: text(80).default(""),
  imageUrl: z
    .union([
      z.literal(""),
      z
        .url()
        .max(2000)
        .refine((v) => v.startsWith("https://"), "La imagen debe usar HTTPS."),
    ])
    .default(""),
  variant: text(80).min(1),
  language: z.enum(["Inglés", "Español", "Japonés", "Portugués", "Otro"]),
  condition: z.enum(conditions),
  price: z.number().int().min(0).max(100_000_000),
  quantity: z.number().int().min(1).max(1_000_000),
});
export const editStockSchema = z.object({
  price: z.number().int().min(0).max(100_000_000),
  quantity: z.number().int().min(0).max(1_000_000),
  expectedQuantity: z.number().int().min(0),
  active: z.boolean(),
  reason: text(300).min(3, "Indica el motivo del cambio."),
});
export const saleSchema = z.object({
  requestKey: z.uuid(),
  customer: text(150).default(""),
  notes: text(1000).default(""),
  lines: z
    .array(
      z.object({
        stockId: z.uuid(),
        quantity: z.number().int().min(1).max(1_000_000),
        expectedPrice: z.number().int().min(0).max(100_000_000),
      }),
    )
    .min(1)
    .max(100)
    .refine(
      (lines) => new Set(lines.map((l) => l.stockId)).size === lines.length,
      "Hay cartas repetidas en el ticket.",
    ),
});
export const loginSchema = z.object({
  email: z
    .email()
    .max(200)
    .transform((v) => v.toLowerCase()),
  password: z.string().min(1).max(200),
});
export const reservationSchema = saleSchema.extend({
  accessToken: z
    .string()
    .regex(/^[a-f0-9]{64}$/, "La solicitud de reserva no es válida."),
  customer: text(150).min(2, "Escribe tu nombre."),
  phone: z
    .string()
    .trim()
    .max(30)
    .regex(/^\+?[\d ()-]{8,30}$/, "Escribe un teléfono de contacto válido.")
    .transform((v) => v.replace(/\D/g, ""))
    .refine(
      (v) => v.length >= 8 && v.length <= 15,
      "Escribe un teléfono de contacto válido.",
    ),
  lines: saleSchema.shape.lines,
});
export const setupSchema = loginSchema.extend({
  name: text(100).min(2),
  password: z.string().min(12, "Usa al menos 12 caracteres.").max(200),
  token: z.string().max(200).default(""),
});
