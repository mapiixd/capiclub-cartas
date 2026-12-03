"use client";
import { useState } from "react";
import { ZoomIn, ZoomOut } from "lucide-react";
import type { CardReference } from "@/lib/types";
import { CardImage, Modal } from "./ui";

export function CardPreview({
  card,
  onClose,
}: {
  card: CardReference;
  onClose: () => void;
}) {
  const [zoomed, setZoomed] = useState(false);
  const image =
    card.game === "pokemon" &&
    card.source === "tcgdex" &&
    card.imageUrl.startsWith("https://assets.tcgdex.net/")
      ? card.imageUrl.replace(/\/low\.webp$/, "/high.webp")
      : card.source === "tcgcsv" &&
          card.imageUrl.startsWith("https://tcgplayer-cdn.tcgplayer.com/")
        ? card.imageUrl.replace(/_200w\.jpg$/, "_in_1000x1000.jpg")
        : card.imageUrl;
  return (
    <Modal title={card.name} onClose={onClose}>
      <div className="card-preview-meta">
        <strong>{card.setName || "Edición sin especificar"}</strong>
        <span>{card.code}</span>
      </div>
      <div
        className={`card-preview-stage ${zoomed ? "is-zoomed" : ""}`}
        tabIndex={0}
        role="region"
        aria-label={`Imagen ampliada de ${card.name}`}
      >
        <CardImage src={image} fallbackSrc={card.imageUrl} name={card.name} />
      </div>
      <div className="card-preview-actions">
        <button
          type="button"
          className="button button-outline"
          aria-pressed={zoomed}
          onClick={() => setZoomed(!zoomed)}
        >
          {zoomed ? <ZoomOut size={18} /> : <ZoomIn size={18} />}
          {zoomed ? "Reducir imagen" : "Acercar 2×"}
        </button>
        <span className="helper">
          {zoomed
            ? "Desplázate por la imagen para ver los detalles."
            : "Amplía la imagen para revisar la carta."}
        </span>
      </div>
    </Modal>
  );
}
