import { describe, expect, it } from "vitest";
import type { StockItem } from "@/lib/types";
import { selectFeaturedCards } from "@/lib/featured-cards";

const card = (
  id: string,
  game: StockItem["game"],
  price: number,
  extra: Partial<StockItem> = {},
): StockItem => ({
  id,
  game,
  price,
  name: id,
  source: "manual",
  externalId: "",
  code: "",
  setName: "",
  rarity: "",
  imageUrl: "",
  variant: "Normal",
  language: "Inglés",
  condition: "NM",
  quantity: 1,
  active: true,
  ...extra,
});
describe("cartas destacadas de la portada", () => {
  it("elige el precio unitario más alto por juego y excluye cartas agotadas, reservadas por completo u ocultas", () => {
    const pokemon = card("pokemon-expensive", "pokemon", 25000);
    const onePiece = card("one-piece-expensive", "one-piece", 40000);
    const rows = [
      card("cheap-lot", "pokemon", 1000, { quantity: 1000 }),
      pokemon,
      onePiece,
      card("hidden", "pokemon", 90000, { active: false }),
      card("sold-out", "one-piece", 100000, { quantity: 0 }),
      card("all-reserved", "pokemon", 200000, { quantity: 0 }),
    ];
    expect(selectFeaturedCards(rows)).toEqual({
      pokemon,
      "one-piece": onePiece,
    });
    expect(rows[0].id).toBe("cheap-lot");
  });
  it("actualiza la selección al cambiar precios o disponibilidad, sin depender de los filtros de búsqueda", () => {
    const a = card("a", "pokemon", 1000),
      b = card("b", "pokemon", 2000);
    expect(selectFeaturedCards([a, b]).pokemon?.id).toBe("b");
    expect(selectFeaturedCards([{ ...a, price: 3000 }, b]).pokemon?.id).toBe(
      "a",
    );
    expect(selectFeaturedCards([a, { ...b, quantity: 0 }]).pokemon?.id).toBe(
      "a",
    );
  });
  it("mantiene la selección de empates estable y no sustituye la carta más cara por otra solo porque le falta imagen", () => {
    const a = card("a", "one-piece", 15000),
      b = card("b", "one-piece", 15000, {
        imageUrl: "https://example.test/card.jpg",
      });
    expect(selectFeaturedCards([b, a])["one-piece"]).toBe(a);
    expect(selectFeaturedCards([a, b])["one-piece"]).toBe(a);
    expect(selectFeaturedCards([])).toEqual({});
  });
});
