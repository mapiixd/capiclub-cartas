import type { Game, StockItem } from "./types";

/** Public catalog quantities represent units still available after reservations. */
export function selectFeaturedCards(items: readonly StockItem[]) {
  const featured: Partial<Record<Game, StockItem>> = {};
  for (const item of items) {
    if (!item.active || item.quantity <= 0) continue;
    const previous = featured[item.game];
    if (
      !previous ||
      item.price > previous.price ||
      (item.price === previous.price && item.id < previous.id)
    )
      featured[item.game] = item;
  }
  return featured;
}
