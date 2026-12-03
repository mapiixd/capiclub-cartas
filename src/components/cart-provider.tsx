"use client";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import Link from "next/link";
import { ShoppingBag } from "lucide-react";
import { z } from "zod";
import type { StockItem } from "@/lib/types";

const entrySchema = z.object({
  stockId: z.uuid(),
  name: z.string().max(200),
  code: z.string().max(80),
  setName: z.string().max(200),
  variant: z.string().max(80),
  language: z.string().max(30),
  condition: z.string().max(10),
  imageUrl: z.string().max(2000),
  quantity: z.number().int().min(1).max(1_000_000),
  expectedPrice: z.number().int().min(0).max(100_000_000),
});
export type CartEntry = z.infer<typeof entrySchema>;
const recentSchema = z
  .array(
    z.object({
      token: z.string().regex(/^[a-f0-9]{64}$/),
      number: z.number().int().positive(),
    }),
  )
  .max(10);
type Recent = z.infer<typeof recentSchema>;
const cartSchema = z
  .array(entrySchema)
  .max(100)
  .refine((rows) => new Set(rows.map((r) => r.stockId)).size === rows.length);
const cartKey = "capiclub-cart-v1",
  recentKey = "capiclub-reservations-v1";
interface CartValue {
  entries: CartEntry[];
  ready: boolean;
  recent: Recent;
  add: (item: StockItem) => void;
  update: (id: string, quantity: number) => void;
  refreshPrices: (items: StockItem[]) => void;
  finish: (token: string, number: number) => void;
}
const CartContext = createContext<CartValue | null>(null);
function restore<T>(key: string, schema: z.ZodType<T>, fallback: T): T {
  try {
    const value = localStorage.getItem(key);
    return value && value.length < 400_000
      ? schema.parse(JSON.parse(value))
      : fallback;
  } catch {
    return fallback;
  }
}
export function CartProvider({ children }: { children: ReactNode }) {
  const [entries, setEntries] = useState<CartEntry[]>([]);
  const [recent, setRecent] = useState<Recent>([]);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    function read() {
      setEntries(restore(cartKey, cartSchema, []));
      setRecent(restore(recentKey, recentSchema, []));
    }
    read();
    setReady(true);
    const sync = (event: StorageEvent) => {
      if (event.key === cartKey || event.key === recentKey) read();
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  useEffect(() => {
    if (ready)
      try {
        localStorage.setItem(cartKey, JSON.stringify(entries));
      } catch {}
  }, [entries, ready]);
  useEffect(() => {
    if (ready)
      try {
        localStorage.setItem(recentKey, JSON.stringify(recent));
      } catch {}
  }, [recent, ready]);
  function add(item: StockItem) {
    setEntries((previous) => {
      const existing = previous.find((row) => row.stockId === item.id);
      if (existing)
        return previous.map((row) =>
          row.stockId === item.id
            ? { ...row, quantity: Math.min(row.quantity + 1, item.quantity) }
            : row,
        );
      if (previous.length >= 100) return previous;
      return [
        ...previous,
        {
          stockId: item.id,
          name: item.name,
          code: item.code,
          setName: item.setName,
          variant: item.variant,
          language: item.language,
          condition: item.condition,
          imageUrl: item.imageUrl,
          quantity: 1,
          expectedPrice: item.price,
        },
      ];
    });
  }
  function update(id: string, quantity: number) {
    setEntries((previous) =>
      quantity <= 0
        ? previous.filter((row) => row.stockId !== id)
        : previous.map((row) =>
            row.stockId === id
              ? {
                  ...row,
                  quantity: Math.min(
                    Math.max(1, Math.floor(quantity)),
                    1_000_000,
                  ),
                }
              : row,
          ),
    );
  }
  function refreshPrices(items: StockItem[]) {
    setEntries((previous) =>
      previous.map((row) => {
        const item = items.find((i) => i.id === row.stockId);
        return item ? { ...row, expectedPrice: item.price } : row;
      }),
    );
  }
  function finish(token: string, number: number) {
    setEntries([]);
    setRecent((previous) =>
      [{ token, number }, ...previous.filter((r) => r.token !== token)].slice(
        0,
        10,
      ),
    );
    // Persist before navigation so the reservation remains accessible after a reload.
    try {
      localStorage.setItem(cartKey, "[]");
      localStorage.setItem(
        recentKey,
        JSON.stringify(
          [{ token, number }, ...recent.filter((r) => r.token !== token)].slice(
            0,
            10,
          ),
        ),
      );
    } catch {}
  }
  return (
    <CartContext.Provider
      value={{ entries, ready, recent, add, update, refreshPrices, finish }}
    >
      {children}
    </CartContext.Provider>
  );
}
export function useCart() {
  const context = useContext(CartContext);
  if (!context) throw new Error("Falta el carrito.");
  return context;
}
export function CartLink() {
  const { entries } = useCart();
  const count = entries.reduce((sum, row) => sum + row.quantity, 0);
  return (
    <Link href="/carrito" className="header-cart">
      <ShoppingBag size={18} />
      <span>Carrito{count > 0 ? ` (${count})` : ""}</span>
    </Link>
  );
}
