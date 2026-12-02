import { afterEach, describe, expect, it, vi } from "vitest";
import { searchCards } from "@/server/cards";
afterEach(() => vi.unstubAllGlobals());
describe("adaptadores de cartas", () => {
  it("busca códigos de One Piece en su endpoint y mantiene artes distintas", async () => {
    const mock = vi.fn(async (_url: string) =>
      Response.json([
        {
          card_name: "Carta normal",
          card_set_id: "OP09-999",
          card_image_id: "OP09-999",
          set_name: "Set",
          rarity: "R",
          card_image: "https://example.test/normal.jpg",
        },
        {
          card_name: "Carta alternativa",
          card_set_id: "OP09-999",
          card_image_id: "OP09-999_p1",
          set_name: "Set",
          rarity: "R",
          card_image: "https://example.test/parallel.jpg",
        },
      ]),
    );
    vi.stubGlobal("fetch", mock);
    const result = await searchCards("one-piece", "OP09-999");
    expect(mock.mock.calls[0]?.[0]).toBe(
      "https://www.optcgapi.com/api/sets/card/OP09-999/",
    );
    expect(result.cards.map((c) => c.externalId)).toEqual([
      "OP09-999",
      "OP09-999_p1",
    ]);
  });
  it("usa el endpoint de starter decks para códigos ST", async () => {
    const mock = vi.fn(async (_url: string) =>
      Response.json([
        {
          card_name: "Starter",
          card_set_id: "ST09-999",
          card_image_id: "ST09-999",
        },
      ]),
    );
    vi.stubGlobal("fetch", mock);
    expect((await searchCards("one-piece", "ST09-999")).cards).toHaveLength(1);
    expect(mock.mock.calls[0]?.[0]).toBe(
      "https://www.optcgapi.com/api/decks/card/ST09-999/",
    );
  });
  it("una carta inexistente devuelve cero resultados", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("Not found", { status: 404 })),
    );
    expect((await searchCards("one-piece", "OP99-998")).cards).toHaveLength(0);
  });
  it("un error TLS de Pokémon ofrece el ingreso manual sin desactivar la seguridad", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("CERT_HAS_EXPIRED");
      }),
    );
    await expect(
      searchCards("pokemon", "Pikachu-failure-test"),
    ).rejects.toThrow("ingresar la carta manualmente");
  });
});
