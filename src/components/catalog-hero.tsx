"use client";
import { useMemo } from "react";
import { Swords, Zap } from "lucide-react";
import { gameNames, type Game, type StockItem } from "@/lib/types";
import { money } from "@/lib/format";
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
      <FeaturedCard
        game="one-piece"
        item={featured["one-piece"]}
        onSelect={onSelect}
      />
      <FeaturedCard
        game="pokemon"
        item={featured.pokemon}
        onSelect={onSelect}
      />
      <span className="art-spark spark-one" aria-hidden="true">
        ✦
      </span>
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
  const className = `collect-card ${pokemon ? "art-card-front" : "art-card-back"}${item ? " hero-featured-card" : ""}${item?.imageUrl ? " hero-card-with-image" : ""}`;
  const content = (
    <>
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
      {item?.imageUrl && (
        <img
          key={item.imageUrl}
          className="hero-card-image"
          src={item.imageUrl}
          alt=""
          loading="eager"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={(event) => {
            event.currentTarget.style.display = "none";
          }}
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
