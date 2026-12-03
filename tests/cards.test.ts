import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let searchCards: typeof import("@/server/cards").searchCards;
let cardDetail: typeof import("@/server/cards").cardDetail;
beforeEach(async () => {
  vi.resetModules();
  ({ searchCards, cardDetail } = await import("@/server/cards"));
});

const collections = [{ id: "sv08.5", name: "Prismatic Evolutions" }];
const pocket = { id: "tcgp", sets: [{ id: "A1" }, { id: "P-A" }] };
function mockPokemon(cards: (url: URL) => unknown, sets = collections) {
  const mock = vi.fn(async (raw: string) => {
    const url = new URL(raw);
    if (url.pathname.endsWith("/sets")) return Response.json(sets);
    if (url.pathname.endsWith("/series/tcgp")) return Response.json(pocket);
    return Response.json(cards(url));
  });
  vi.stubGlobal("fetch", mock);
  return mock;
}
afterEach(() => vi.unstubAllGlobals());
describe("adaptadores de cartas", () => {
  it("completa la edición de cada resultado resumido y excluye sets y promos de Pocket", async () => {
    mockPokemon(() => [
      {
        id: "sv08.5-004",
        name: "Budew",
        localId: "004",
        image: "https://assets.tcgdex.net/en/sv/sv08.5/004",
      },
      { id: "A1-001", name: "Budew", localId: "001" },
      { id: "P-A-001", name: "Budew", localId: "001" },
      {
        id: "future-001",
        name: "Budew",
        image: "https://assets.tcgdex.net/en/tcgp/future/001",
      },
    ]);
    const { cards } = await searchCards("pokemon", "Budew");
    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({
      externalId: "sv08.5-004",
      setName: "Prismatic Evolutions",
      code: "004",
    });
  });

  it("muestra la edición en el idioma solicitado", async () => {
    const mock = mockPokemon(
      () => [{ id: "sv08.5-004", name: "Budew", localId: "004" }],
      [{ id: "sv08.5", name: "Evoluciones Prismáticas" }],
    );
    const { cards } = await searchCards("pokemon", "Budew", "es");
    expect(cards[0].setName).toBe("Evoluciones Prismáticas");
    expect(mock.mock.calls.some(([url]) => url.includes("/v2/es/sets"))).toBe(
      true,
    );
  });

  it("continúa a la siguiente página si Pocket ocupa todos los primeros resultados", async () => {
    const mock = mockPokemon((url) =>
      url.searchParams.get("pagination:page") === "1"
        ? Array.from({ length: 24 }, (_, i) => ({
            id: `A1-${i + 1}`,
            name: "Pikachu",
          }))
        : [{ id: "sv08.5-004", name: "Pikachu", localId: "004" }],
    );
    const { cards } = await searchCards("pokemon", "Pikachu");
    expect(cards.map((card) => card.externalId)).toEqual(["sv08.5-004"]);
    expect(
      mock.mock.calls.some(
        ([raw]) => new URL(raw).searchParams.get("pagination:page") === "2",
      ),
    ).toBe(true);
  });

  it("no permite buscar Pocket por código, incluidas sus promos con guiones", async () => {
    const mock = mockPokemon(() => {
      throw new Error("No debe consultar cartas Pocket");
    });
    expect((await searchCards("pokemon", "P-A-001")).cards).toEqual([]);
    expect(mock.mock.calls).toHaveLength(2);
  });

  it("bloquea también la consulta directa de una carta Pocket", async () => {
    mockPokemon(() => ({
      id: "A1-001",
      name: "Bulbasaur",
      set: { id: "A1", name: "Genetic Apex" },
    }));
    await expect(cardDetail("A1-001")).rejects.toThrow("Pokémon Pocket");
  });

  it("conserva los detalles de una carta física buscada por código", async () => {
    mockPokemon(() => ({
      id: "sv08.5-004",
      name: "Budew",
      localId: "004",
      rarity: "Common",
      set: { id: "sv08.5", name: "Prismatic Evolutions" },
    }));
    const { cards } = await searchCards("pokemon", "sv08.5-004");
    expect(cards[0]).toMatchObject({
      name: "Budew",
      setName: "Prismatic Evolutions",
      rarity: "Common",
    });
  });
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
