import type { CardReference, Game } from "@/lib/types";
import { DomainError } from "./inventory";

const cache = new Map<string, { until: number; value: unknown }>();
class ProviderError extends Error {
  constructor(public status: number) {
    super(`Card provider returned ${status}`);
  }
}
async function cachedJson(url: string): Promise<any> {
  const saved = cache.get(url);
  if (saved && saved.until > Date.now()) return saved.value;
  const response = await fetch(url, {
    signal: AbortSignal.timeout(10000),
    cache: "no-store",
    headers: { Accept: "application/json" },
  });
  if (!response.ok) throw new ProviderError(response.status);
  const value = await response.json();
  if (cache.size >= 300) cache.delete(cache.keys().next().value!);
  cache.set(url, { until: Date.now() + 15 * 60 * 1000, value });
  return value;
}
function pokemonCard(card: any): CardReference {
  return {
    game: "pokemon",
    source: "tcgdex",
    externalId: String(card.id),
    name: String(card.name),
    code: String(card.localId ?? ""),
    setName: String(card.set?.name ?? ""),
    rarity: String(card.rarity ?? ""),
    imageUrl: card.image ? `${card.image}/low.webp` : "",
  };
}
function pokemonSetId(cardId: string) {
  const separator = cardId.lastIndexOf("-");
  return separator < 0 ? "" : cardId.slice(0, separator);
}
async function pokemonCatalog(language: string) {
  const [sets, pocket] = await Promise.all([
    cachedJson(`https://api.tcgdex.net/v2/${language}/sets`),
    cachedJson("https://api.tcgdex.net/v2/en/series/tcgp"),
  ]);
  if (
    !Array.isArray(sets) ||
    pocket?.id !== "tcgp" ||
    !Array.isArray(pocket.sets)
  )
    throw new Error("Invalid Pokémon collections response");
  return {
    sets: new Map<string, string>(
      sets.map((set: any) => [String(set.id), String(set.name)]),
    ),
    pocketSets: new Set<string>(pocket.sets.map((set: any) => String(set.id))),
  };
}
function isPocket(card: any, pocketSets: Set<string>) {
  return (
    pocketSets.has(String(card.set?.id ?? pokemonSetId(String(card.id)))) ||
    (typeof card.image === "string" && card.image.includes("/tcgp/"))
  );
}
function onePieceCard(card: any): CardReference {
  return {
    game: "one-piece",
    source: "optcg",
    externalId: String(card.card_image_id ?? card.card_set_id),
    name: String(card.card_name),
    code: String(card.card_set_id ?? ""),
    setName: String(card.set_name ?? "Starter / Promo"),
    rarity: String(card.rarity ?? ""),
    imageUrl: String(card.card_image ?? ""),
  };
}
export async function cardDetail(id: string, language = "en") {
  if (
    !/^[a-zA-Z0-9.\-]+$/.test(id) ||
    id.length > 100 ||
    !["en", "es", "ja"].includes(language)
  )
    throw new DomainError("Identificador de carta inválido.");
  try {
    const [card, catalog] = await Promise.all([
      cachedJson(
        `https://api.tcgdex.net/v2/${language}/cards/${encodeURIComponent(id)}`,
      ),
      pokemonCatalog(language),
    ]);
    if (isPocket(card, catalog.pocketSets))
      throw new DomainError(
        "Esta carta pertenece a Pokémon Pocket. El catálogo admite solo cartas del TCG físico.",
      );
    return pokemonCard(card);
  } catch (error) {
    if (error instanceof DomainError) throw error;
    throw new DomainError(
      "No pudimos consultar Pokémon en este momento. Puedes ingresar la carta manualmente.",
      503,
    );
  }
}
export async function searchCards(game: Game, query: string, language = "en") {
  if (query.length < 2 || query.length > 80)
    throw new DomainError("Escribe entre 2 y 80 caracteres.");
  if (!["en", "es", "ja"].includes(language))
    throw new DomainError("Idioma inválido.");
  if (game === "pokemon") {
    try {
      const catalog = await pokemonCatalog(language);
      const setId = pokemonSetId(query);
      if (catalog.pocketSets.has(setId)) return { cards: [], warning: "" };
      if (catalog.sets.has(setId))
        return { cards: [await cardDetail(query, language)], warning: "" };
      const url = new URL(`https://api.tcgdex.net/v2/${language}/cards`);
      url.searchParams.set("name", query);
      url.searchParams.set("pagination:itemsPerPage", "24");
      const cards: CardReference[] = [];
      let more = true;
      // Pocket results must not consume the entire first page of physical cards.
      for (let page = 1; page <= 5 && cards.length < 24 && more; page++) {
        url.searchParams.set("pagination:page", String(page));
        const data = await cachedJson(url.toString());
        if (!Array.isArray(data)) throw new Error("Invalid provider response");
        for (const card of data) {
          if (isPocket(card, catalog.pocketSets)) continue;
          const setId = String(card.set?.id ?? pokemonSetId(String(card.id)));
          cards.push(
            pokemonCard({
              ...card,
              set: {
                ...card.set,
                name: card.set?.name ?? catalog.sets.get(setId) ?? setId,
              },
            }),
          );
        }
        more = data.length === 24;
      }
      return {
        cards: cards.slice(0, 24),
        warning:
          more && cards.length < 24
            ? "La búsqueda es parcial. Usa un nombre más preciso o el código de la carta para ver más resultados."
            : "",
      };
    } catch {
      throw new DomainError(
        "El catálogo de Pokémon no está disponible ahora. Puedes ingresar la carta manualmente e intentar la búsqueda más tarde.",
        503,
      );
    }
  }
  const codeMatch = query
    .toUpperCase()
    .replace(/\s/g, "")
    .match(/^((?:OP|ST|EB|PRB)\d{2}-\d{3}|P-\d{3})(_[A-Z0-9]+)?$/);
  if (codeMatch) {
    try {
      const code = codeMatch[1];
      const endpoint = code.startsWith("P-")
        ? "allPromoCards/"
        : `${code.startsWith("ST") ? "decks" : "sets"}/card/${encodeURIComponent(code)}/`;
      const data = await cachedJson(`https://www.optcgapi.com/api/${endpoint}`);
      if (!Array.isArray(data)) throw new Error("Invalid provider response");
      const cards = data
        .filter((card) => String(card.card_set_id).toUpperCase() === code)
        .map(onePieceCard)
        .filter(
          (card) =>
            !codeMatch[2] ||
            card.externalId.toUpperCase() === `${code}${codeMatch[2]}`,
        )
        .slice(0, 48);
      return { cards, warning: "" };
    } catch (error) {
      if (error instanceof ProviderError && error.status === 404)
        return { cards: [], warning: "" };
      throw new DomainError(
        "El catálogo de One Piece no está disponible ahora. Puedes ingresar la carta manualmente.",
        503,
      );
    }
  }
  const results = await Promise.allSettled(
    ["sets", "decks", "promos"].map(async (group) => {
      const url = new URL(`https://www.optcgapi.com/api/${group}/filtered/`);
      url.searchParams.set("card_name", query);
      const data = await cachedJson(url.toString());
      if (!Array.isArray(data)) throw new Error("Invalid provider response");
      return data.map(onePieceCard);
    }),
  );
  const success = results.filter((r) => r.status === "fulfilled");
  if (!success.length)
    throw new DomainError(
      "El catálogo de One Piece no está disponible ahora. Puedes ingresar la carta manualmente.",
      503,
    );
  const cards = [
    ...new Map(
      success.flatMap((r) => r.value).map((card) => [card.externalId, card]),
    ).values(),
  ].slice(0, 48);
  return {
    cards,
    warning:
      success.length < results.length
        ? "Algunas colecciones no respondieron. Los resultados pueden estar incompletos."
        : "",
  };
}
