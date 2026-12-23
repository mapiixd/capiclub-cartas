"use client";
import { useMemo, useState } from "react";
import { Swords, Zap } from "lucide-react";
import { gameNames, type Game, type StockItem } from "@/lib/types";
import { money } from "@/lib/format";
import { catalogGames } from "@/lib/catalog-games";
import { selectFeaturedCards } from "@/lib/featured-cards";

export function CatalogHero({
  items,
  onSelect,
}: {
  items: StockItem[];
  onSelect: (item: StockItem) => void;
}) {
  const featured = useMemo(() => selectFeaturedCards(items), [items]);
  return (
    <div
      className="hero-art"
      role="group"
      aria-label="Cartas destacadas del stock"
    >
      <div className="art-orbit" aria-hidden="true" />
      {catalogGames.includes("one-piece") && (
        <FeaturedCard
          game="one-piece"
          item={featured["one-piece"]}
          onSelect={onSelect}
        />
      )}
      <FeaturedCard
        game="pokemon"
        item={featured.pokemon}
        onSelect={onSelect}
      />
      <span className="art-spark spark-two" aria-hidden="true">
        ✧
      </span>
    </div>
  );
}

function FeaturedCard({
  game,
  item,
  onSelect,
}: {
  game: Game;
  item?: StockItem;
  onSelect: (item: StockItem) => void;
}) {
  const pokemon = game === "pokemon";
  const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null);
  const imageUrl = item?.imageUrl ?? "";
  const showImage = !!imageUrl && failedImageUrl !== imageUrl;
  const className = `collect-card ${pokemon ? "art-card-front" : "art-card-back"}${item ? " hero-featured-card" : ""}${showImage ? " hero-card-with-image" : ""}`;
  const content = (
    <>
      {!showImage && (
        <div className="hero-card-placeholder" aria-hidden="true">
          <span>{gameNames[game].toUpperCase()}</span>
          {pokemon ? (
            <div className="art-glow">
              <Zap size={78} strokeWidth={1.2} />
            </div>
          ) : (
            <Swords size={66} strokeWidth={1} />
          )}
          <div className="art-lines" />
          <small>{item ? item.name : "ENCUENTRA TU FAVORITA"}</small>
        </div>
      )}
      {showImage && (
        <img
          key={imageUrl}
          className="hero-card-image"
          src={imageUrl}
          alt=""
          width={166}
          height={232}
          loading="eager"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailedImageUrl(imageUrl)}
        />
      )}
    </>
  );
  if (!item)
    return (
      <div className={className} aria-hidden="true">
        {content}
      </div>
    );
  const label = `Ver ${item.name}, ${gameNames[game]}, ${item.code || item.setName}, ${money(item.price)}`;
  return (
    <button
      type="button"
      className={className}
      aria-label={label}
      title={label}
      onClick={() => onSelect(item)}
    >
      {content}
    </button>
  );
}
