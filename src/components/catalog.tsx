"use client";
import { useState, useMemo } from "react";
import {
  Search,
  SlidersHorizontal,
  Layers3,
  Sparkles,
  Zap,
  Swords,
  RefreshCw,
  MessageCircle,
  X,
  PackageSearch,
  ShoppingBag,
} from "lucide-react";
import { useRouter } from "next/navigation";
import {
  gameNames,
  conditionNames,
  type StockItem,
  type Game,
} from "@/lib/types";
import { money } from "@/lib/format";
import { CardImage, Modal } from "./ui";
import { useCart } from "./cart-provider";
import Link from "next/link";

export function Catalog({
  items,
  whatsapp,
}: {
  items: StockItem[];
  whatsapp: string;
}) {
  const [query, setQuery] = useState("");
  const [game, setGame] = useState<Game | "all">("all");
  const [set, setSet] = useState("");
  const [language, setLanguage] = useState("");
  const [condition, setCondition] = useState("");
  const [sort, setSort] = useState("recent");
  const [filters, setFilters] = useState(false);
  const [selected, setSelected] = useState<StockItem | null>(null);
  const router = useRouter();
  const cart = useCart();
  const sets = [
    ...new Set(
      items
        .filter((i) => game === "all" || i.game === game)
        .map((i) => i.setName)
        .filter(Boolean),
    ),
  ].sort();
  const filtered = useMemo(() => {
    const term = query.toLocaleLowerCase();
    const result = items.filter(
      (i) =>
        (game === "all" || i.game === game) &&
        (!set || i.setName === set) &&
        (!language || i.language === language) &&
        (!condition || i.condition === condition) &&
        `${i.name} ${i.code} ${i.setName} ${i.variant}`
          .toLocaleLowerCase()
          .includes(term),
    );
    if (sort === "price-low") result.sort((a, b) => a.price - b.price);
    if (sort === "price-high") result.sort((a, b) => b.price - a.price);
    if (sort === "name") result.sort((a, b) => a.name.localeCompare(b.name));
    return result;
  }, [items, game, query, set, language, condition, sort]);
  const [visible, setVisible] = useState(24);
  function clear() {
    setQuery("");
    setGame("all");
    setSet("");
    setLanguage("");
    setCondition("");
    setVisible(24);
  }
  return (
    <main className="public-main">
      <section className="hero">
        <div className="hero-copy">
          <span className="eyebrow">
            <span className="tiny-line" />
            POKÉMON & ONE PIECE
          </span>
          <h1>
            La próxima pieza
            <br />
            de <em>tu colección.</em>
          </h1>
          <p>
            Explora nuestra carpeta de singles.
            <br />
            Encuentra esa carta que te falta para tu deck o colección.
          </p>
          <div className="hero-pills">
            <span>
              <Layers3 size={15} />
              {items.length} cartas disponibles
            </span>
            <span>
              <Sparkles size={15} />
              Stock de la tienda
            </span>
          </div>
        </div>
        <div className="hero-art" aria-hidden="true">
          <div className="art-orbit" />
          <div className="collect-card art-card-back">
            <span>ONE PIECE</span>
            <Swords size={66} strokeWidth={1} />
            <div className="art-lines" />
          </div>
          <div className="collect-card art-card-front">
            <span>POKÉMON</span>
            <div className="art-glow">
              <Zap size={78} strokeWidth={1.2} />
            </div>
            <div className="art-lines" />
            <small>ENCUENTRA TU FAVORITA</small>
          </div>
          <span className="art-spark spark-one">✦</span>
          <span className="art-spark spark-two">✧</span>
        </div>
      </section>
      <section className="catalog-section">
        <div className="section-heading">
          <div>
            <span className="eyebrow muted">LA CARPETA</span>
            <h2>Encuentra tu siguiente carta</h2>
          </div>
          <button className="text-button" onClick={() => router.refresh()}>
            <RefreshCw size={15} />
            Actualizar stock
          </button>
        </div>
        <div className="catalog-toolbar">
          <div
            className="game-tabs"
            role="group"
            aria-label="Filtrar por juego"
          >
            {(["all", "pokemon", "one-piece"] as const).map((g) => (
              <button
                key={g}
                aria-pressed={game === g}
                className={game === g ? "selected" : ""}
                onClick={() => {
                  setGame(g);
                  setSet("");
                  setVisible(24);
                }}
              >
                {g === "all" ? (
                  <Layers3 size={16} />
                ) : g === "pokemon" ? (
                  <Zap size={16} />
                ) : (
                  <Swords size={16} />
                )}
                <span>{g === "all" ? "Todas" : gameNames[g]}</span>
                <small>
                  {items.filter((i) => g === "all" || i.game === g).length}
                </small>
              </button>
            ))}
          </div>
          <div className="catalog-tools">
            <label className="search-field">
              <Search size={18} />
              <input
                aria-label="Buscar cartas"
                placeholder="Nombre, código o edición…"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setVisible(24);
                }}
              />
              {query && (
                <button
                  className="icon-button"
                  aria-label="Limpiar búsqueda"
                  onClick={() => setQuery("")}
                >
                  <X size={15} />
                </button>
              )}
            </label>
            <button
              className={`button button-outline filter-button ${filters ? "is-on" : ""}`}
              onClick={() => setFilters(!filters)}
              aria-expanded={filters}
            >
              <SlidersHorizontal size={17} />
              <span>Filtros</span>
            </button>
          </div>
        </div>
        {filters && (
          <div className="filter-panel">
            <label>
              Edición
              <select
                value={set}
                onChange={(e) => {
                  setSet(e.target.value);
                  setVisible(24);
                }}
              >
                <option value="">Todas las ediciones</option>
                {sets.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label>
              Idioma
              <select
                value={language}
                onChange={(e) => {
                  setLanguage(e.target.value);
                  setVisible(24);
                }}
              >
                <option value="">Todos los idiomas</option>
                {[...new Set(items.map((i) => i.language))].map((l) => (
                  <option key={l}>{l}</option>
                ))}
              </select>
            </label>
            <label>
              Condición
              <select
                value={condition}
                onChange={(e) => {
                  setCondition(e.target.value);
                  setVisible(24);
                }}
              >
                <option value="">Todas las condiciones</option>
                {Object.entries(conditionNames).map(([key, label]) => (
                  <option key={key} value={key}>
                    {key} · {label}
                  </option>
                ))}
              </select>
            </label>
            <button className="text-button" onClick={clear}>
              Limpiar filtros
            </button>
          </div>
        )}
        <div className="results-bar">
          <span>
            <strong>{filtered.length}</strong>{" "}
            {filtered.length === 1 ? "carta disponible" : "cartas disponibles"}
          </span>
          <label>
            Ordenar por
            <select
              aria-label="Ordenar cartas"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
            >
              <option value="recent">Más recientes</option>
              <option value="price-low">Menor precio</option>
              <option value="price-high">Mayor precio</option>
              <option value="name">Nombre A–Z</option>
            </select>
          </label>
        </div>
        {filtered.length ? (
          <>
            <div className="card-grid">
              {filtered.slice(0, visible).map((item) => (
                <button
                  className="product-card"
                  key={item.id}
                  onClick={() => setSelected(item)}
                >
                  <div className="product-image-wrap">
                    <span className={`game-label ${item.game}`}>
                      {gameNames[item.game]}
                    </span>
                    <CardImage src={item.imageUrl} name={item.name} />
                  </div>
                  <div className="product-info">
                    <span className="product-set">
                      {item.setName || item.code || "Single"}
                    </span>
                    <h3>{item.name}</h3>
                    <div className="product-meta">
                      <span>{item.code}</span>
                      <span>
                        {item.variant} · {item.language}
                      </span>
                    </div>
                    <div className="product-bottom">
                      <strong>{money(item.price)}</strong>
                      <span className="stock-label">
                        {item.quantity}{" "}
                        {item.quantity === 1 ? "disponible" : "disponibles"}
                      </span>
                    </div>
                    <span className="condition-label">
                      {item.condition} · {conditionNames[item.condition]}
                    </span>
                  </div>
                </button>
              ))}
            </div>
            {visible < filtered.length && (
              <div className="load-more">
                <button
                  className="button button-outline"
                  onClick={() => setVisible(visible + 24)}
                >
                  Ver más cartas
                </button>
              </div>
            )}
          </>
        ) : (
          <div className="empty-state catalog-empty">
            <div className="empty-icon">
              <PackageSearch size={33} strokeWidth={1.4} />
            </div>
            <h3>
              {items.length
                ? "No encontramos esas cartas"
                : "Estamos preparando la carpeta"}
            </h3>
            <p>
              {items.length
                ? "Prueba otro nombre o cambia los filtros para seguir explorando."
                : "Las cartas disponibles aparecerán aquí en cuanto la tienda las agregue."}
            </p>
            {items.length > 0 && (
              <button className="button button-outline" onClick={clear}>
                Limpiar búsqueda
              </button>
            )}
          </div>
        )}
      </section>
      <aside className="catalog-note">
        <MessageCircle size={22} />
        <div>
          <strong>¿Encontraste la carta que buscabas?</strong>
          <p>
            Agrégala al carrito y confirma tu reserva para retirarla y pagar en
            la tienda.
          </p>
        </div>
      </aside>
      {selected && (
        <Modal
          title="Detalle de la carta"
          onClose={() => setSelected(null)}
          wide
        >
          <div className="card-detail">
            <CardImage src={selected.imageUrl} name={selected.name} />
            <div>
              <span className={`game-label ${selected.game}`}>
                {gameNames[selected.game]}
              </span>
              <h2>{selected.name}</h2>
              <p className="muted">{selected.setName}</p>
              <dl className="detail-list">
                <div>
                  <dt>Código</dt>
                  <dd>{selected.code || "—"}</dd>
                </div>
                <div>
                  <dt>Variante</dt>
                  <dd>{selected.variant}</dd>
                </div>
                <div>
                  <dt>Idioma</dt>
                  <dd>{selected.language}</dd>
                </div>
                <div>
                  <dt>Condición</dt>
                  <dd>
                    {selected.condition} · {conditionNames[selected.condition]}
                  </dd>
                </div>
                <div>
                  <dt>Stock</dt>
                  <dd>{selected.quantity} unidades</dd>
                </div>
              </dl>
              <strong className="detail-price">{money(selected.price)}</strong>
              <button
                className="button button-primary full-width"
                disabled={
                  !cart.ready ||
                  (cart.entries.find((row) => row.stockId === selected.id)
                    ?.quantity ?? 0) >= selected.quantity ||
                  (cart.entries.length >= 100 &&
                    !cart.entries.some((row) => row.stockId === selected.id))
                }
                onClick={() => cart.add(selected)}
              >
                <ShoppingBag size={18} /> Añadir al carrito
              </button>
              <p className="helper cart-added" role="status">
                {cart.entries.find((row) => row.stockId === selected.id)
                  ?.quantity ?? 0}{" "}
                en tu carrito. El stock se reserva al confirmar el pedido.
              </p>
              <Link
                href="/carrito"
                className="button button-outline full-width"
              >
                Revisar carrito y reservar
              </Link>
              {/^\d{8,15}$/.test(whatsapp) ? (
                <a
                  className="button button-primary full-width"
                  href={`https://wa.me/${whatsapp}?text=${encodeURIComponent(`Hola, me interesa ${selected.name} (${selected.code}), ${selected.variant}, ${selected.language}, condición ${selected.condition}. ¿Está disponible?`)}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <MessageCircle size={18} />
                  Consultar por WhatsApp
                </a>
              ) : null}
            </div>
          </div>
        </Modal>
      )}
    </main>
  );
}
