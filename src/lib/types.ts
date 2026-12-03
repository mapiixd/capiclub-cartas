export const games = ["pokemon", "one-piece"] as const;
export type Game = (typeof games)[number];
export const gameNames: Record<Game, string> = {
  pokemon: "Pokémon",
  "one-piece": "One Piece",
};
export const conditions = ["NM", "LP", "MP", "HP", "DMG"] as const;
export const conditionNames: Record<string, string> = {
  NM: "Near Mint",
  LP: "Lightly Played",
  MP: "Moderately Played",
  HP: "Heavily Played",
  DMG: "Damaged",
};
export type CardSource = "tcgdex" | "optcg" | "tcgcsv" | "manual";
export interface CardReference {
  game: Game;
  source: CardSource;
  externalId: string;
  name: string;
  code: string;
  setName: string;
  rarity: string;
  imageUrl: string;
}
export interface StockItem extends CardReference {
  id: string;
  variant: string;
  language: string;
  condition: string;
  price: number;
  quantity: number;
  active: boolean;
}
export interface Ticket {
  id: string;
  number: number;
  status: "confirmed" | "cancelled";
  customer: string;
  notes: string;
  total: number;
  created_at: string;
  cancelled_at: string | null;
  created_by: string;
}
export interface TicketLine {
  id: string;
  stock_id: string;
  name: string;
  code: string;
  game: Game;
  variant: string;
  language: string;
  condition: string;
  quantity: number;
  unit_price: number;
  subtotal: number;
}
export interface Admin {
  id: string;
  email: string;
  name: string;
}
