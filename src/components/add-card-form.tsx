"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  Search,
  Plus,
  Check,
  BookOpen,
  PencilLine,
  Zap,
  Swords,
  ZoomIn,
} from "lucide-react";
import {
  conditions,
  conditionNames,
  type CardReference,
  type Game,
} from "@/lib/types";
import { Alert, Busy, CardImage, adminRequest } from "./ui";
import { CardPreview } from "./card-preview";
import { dateTime } from "@/lib/format";

const emptyCard = (game: Game): CardReference => ({
  game,
  source: "manual",
  externalId: "",
  name: "",
  code: "",
  setName: "",
  rarity: "",
  imageUrl: "",
});
export function AddCardForm() {
  const [game, setGame] = useState<Game>("pokemon");
  const [manual, setManual] = useState(false);
  const [query, setQuery] = useState("");
  const [language, setLanguage] = useState("en");
  const [cards, setCards] = useState<CardReference[]>([]);
  const [selected, setSelected] = useState<CardReference | null>(null);
  const [preview, setPreview] = useState<CardReference | null>(null);
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [searchError, setSearchError] = useState("");
  const [warning, setWarning] = useState("");
  const [catalogUpdatedAt, setCatalogUpdatedAt] = useState<string | null>(null);
  const router = useRouter();
  function changeMode(value: boolean) {
    setManual(value);
    setSelected(value ? emptyCard(game) : null);
    setError("");
  }
  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSearching(true);
    setSearchError("");
    setWarning("");
    setCards([]);
    setSearched(false);
    try {
      const response = await fetch(
        `/api/cards?game=${game}&q=${encodeURIComponent(query.trim())}&language=${language}`,
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setCards(result.cards);
      setWarning(result.warning);
      setCatalogUpdatedAt(result.updatedAt ?? null);
      setSearched(true);
    } catch (e) {
      setSearchError((e as Error).message);
    } finally {
      setSearching(false);
    }
  }
  async function choose(card: CardReference) {
    setSelected(card);
    setError("");
    if (card.game === "pokemon") {
      setSearching(true);
      try {
        const response = await fetch(
          `/api/cards?game=pokemon&id=${encodeURIComponent(card.externalId)}&language=${language}`,
        );
        const result = await response.json();
        if (!response.ok) throw new Error(result.error);
        setSelected(result.card);
      } catch {
        setWarning(
          "Seleccionamos los datos básicos. Completa la edición y el código antes de guardar.",
        );
      } finally {
        setSearching(false);
      }
    }
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    setBusy(true);
    setError("");
    const form = Object.fromEntries(new FormData(event.currentTarget));
    try {
      await adminRequest("add-stock", {
        data: {
          ...selected,
          ...form,
          quantity: Number(form.quantity),
          price: Number(form.price),
        },
      });
      router.push("/admin");
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <div className="add-card-layout">
      <section className="panel card-search-panel">
        <div className="panel-heading">
          <div>
            <h2>Elige la carta</h2>
            <p>Consulta el catálogo de cada juego o ingrésala manualmente.</p>
          </div>
        </div>
        <div className="panel-body">
          <div className="game-selector">
            {(["pokemon", "one-piece"] as const).map((g) => (
              <button
                type="button"
                key={g}
                disabled={searching || busy}
                className={game === g ? "selected" : ""}
                onClick={() => {
                  setGame(g);
                  setSelected(manual ? emptyCard(g) : null);
                  setCards([]);
                  setSearched(false);
                  setSearchError("");
                  setWarning("");
                }}
              >
                {g === "pokemon" ? <Zap size={20} /> : <Swords size={20} />}
                <span>{g === "pokemon" ? "Pokémon" : "One Piece"}</span>
              </button>
            ))}
          </div>
          <div className="mode-tabs">
            <button
              type="button"
              disabled={busy || searching}
              className={!manual ? "selected" : ""}
              onClick={() => changeMode(false)}
            >
              <BookOpen size={16} />
              Buscar en catálogo
            </button>
            <button
              type="button"
              disabled={busy || searching}
              className={manual ? "selected" : ""}
              onClick={() => changeMode(true)}
            >
              <PencilLine size={16} />
              Ingreso manual
            </button>
          </div>
          {!manual ? (
            <>
              <form onSubmit={search} className="card-search-form">
                <label className="search-field">
                  <Search size={18} />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={
                      game === "pokemon"
                        ? "Ej.: Pikachu o sv03-25"
                        : "Ej.: Luffy u OP01-001"
                    }
                    minLength={2}
                    maxLength={80}
                    required
                    aria-label="Nombre o código de carta"
                  />
                </label>
                {game === "pokemon" && (
                  <select
                    aria-label="Idioma del catálogo"
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    disabled={searching}
                  >
                    <option value="en">Inglés</option>
                    <option value="es">Español</option>
                    <option value="ja">Japonés</option>
                  </select>
                )}
                <button
                  className="button button-primary"
                  disabled={searching || busy}
                >
                  {searching ? <Busy>Buscando…</Busy> : "Buscar"}
                </button>
              </form>
              {game === "pokemon" && (
                <p className="helper pokemon-catalog-scope">
                  Solo cartas del TCG físico · Pokémon Pocket excluido
                </p>
              )}
              {searchError && (
                <div className="search-feedback">
                  <Alert>{searchError}</Alert>
                  <button
                    className="text-button"
                    onClick={() => changeMode(true)}
                  >
                    Ingresar carta manualmente
                  </button>
                </div>
              )}
              {warning && (
                <p className="helper notice" role="status">
                  {warning}
                </p>
              )}
              {cards.length > 0 ? (
                <div className="search-results">
                  {cards.map((card) => (
                    <div
                      key={card.externalId}
                      className={`search-result ${selected?.externalId === card.externalId ? "selected" : ""}`}
                    >
                      <button
                        type="button"
                        className="search-result-preview"
                        disabled={!card.imageUrl}
                        onClick={() => setPreview(card)}
                        aria-label={`Ampliar ${card.name}, ${card.setName || card.code}`}
                      >
                        <CardImage src={card.imageUrl} name={card.name} />
                        <ZoomIn size={13} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="search-result-select"
                        disabled={searching || busy}
                        onClick={() => choose(card)}
                      >
                        <span>
                          <strong>{card.name}</strong>
                          <small>{card.code}</small>
                          <span className="search-result-set">
                            {card.setName || "Edición sin especificar"}
                          </span>
                        </span>
                        {selected?.externalId === card.externalId && (
                          <Check size={18} aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="search-placeholder">
                  <Search size={28} strokeWidth={1.3} />
                  <h3>
                    {searched
                      ? "No encontramos coincidencias"
                      : "La carta correcta, sin escribir todo"}
                  </h3>
                  <p>
                    {searched
                      ? "Prueba un nombre más corto, el código exacto o el ingreso manual."
                      : "Busca por nombre o código para recuperar su imagen y datos."}
                  </p>
                </div>
              )}
              <p className="provider-credit">
                Datos de {game === "pokemon" ? "TCGdex" : "TCGCSV / TCGplayer"}.
                {game === "one-piece" && catalogUpdatedAt && (
                  <> Catálogo actualizado: {dateTime(catalogUpdatedAt)}.</>
                )}{" "}
                Los precios y el stock los define tu tienda.
              </p>
            </>
          ) : (
            <div className="manual-note">
              <PencilLine size={28} />
              <h3>Ingresa los datos a tu manera</h3>
              <p>
                Completa el formulario de la derecha. Útil para promos,
                variantes o cartas que todavía no aparecen en el catálogo.
              </p>
            </div>
          )}
        </div>
      </section>
      <section className="panel stock-entry-panel">
        <div className="panel-heading">
          <div>
            <h2>Datos del ingreso</h2>
            <p>El stock se publica al guardar.</p>
          </div>
        </div>
        {selected ? (
          <form
            key={`${selected.source}-${selected.externalId}-${game}`}
            onSubmit={save}
            className="panel-body form-stack"
          >
            {!manual && (
              <div className="selected-card-mini">
                <button
                  type="button"
                  className="selected-card-preview"
                  disabled={!selected.imageUrl}
                  onClick={() => setPreview(selected)}
                  aria-label={`Ampliar ${selected.name}`}
                >
                  <CardImage src={selected.imageUrl} name={selected.name} />
                  <ZoomIn size={14} aria-hidden="true" />
                </button>
                <div>
                  <strong>{selected.name}</strong>
                  <span className="badge badge-green">
                    <Check size={12} />
                    Carta seleccionada
                  </span>
                </div>
              </div>
            )}
            {error && <Alert>{error}</Alert>}
            <label>
              Nombre de la carta
              <input
                name="name"
                required
                maxLength={200}
                defaultValue={selected.name}
              />
            </label>
            <div className="form-grid">
              <label>
                Código
                <input
                  name="code"
                  maxLength={80}
                  defaultValue={selected.code}
                  placeholder="OP01-001 / 025"
                />
              </label>
              <label>
                Rareza
                <input
                  name="rarity"
                  maxLength={80}
                  defaultValue={selected.rarity}
                  placeholder="SR, Rare…"
                />
              </label>
            </div>
            <label>
              Edición / set
              <input
                name="setName"
                maxLength={200}
                defaultValue={selected.setName}
                placeholder="Ej.: Romance Dawn"
              />
            </label>
            <label>
              Variante
              <input
                name="variant"
                maxLength={80}
                required
                defaultValue={
                  selected.externalId.includes("_p")
                    ? "Arte alternativo"
                    : "Normal"
                }
                placeholder="Normal, Holo, Reverse…"
              />
            </label>
            <div className="form-grid">
              <label>
                Idioma
                <select
                  name="language"
                  defaultValue={
                    game === "pokemon"
                      ? language === "es"
                        ? "Español"
                        : language === "ja"
                          ? "Japonés"
                          : "Inglés"
                      : "Inglés"
                  }
                >
                  {["Inglés", "Español", "Japonés", "Portugués", "Otro"].map(
                    (l) => (
                      <option key={l}>{l}</option>
                    ),
                  )}
                </select>
              </label>
              <label>
                Condición
                <select name="condition" defaultValue="NM">
                  {conditions.map((c) => (
                    <option key={c} value={c}>
                      {c} · {conditionNames[c]}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="form-grid">
              <label>
                Precio por unidad (CLP)
                <input
                  name="price"
                  type="number"
                  min={0}
                  max={100000000}
                  step={1}
                  required
                  placeholder="3500"
                />
              </label>
              <label>
                Unidades a ingresar
                <input
                  name="quantity"
                  type="number"
                  min={1}
                  max={1000000}
                  step={1}
                  required
                  defaultValue={1}
                />
              </label>
            </div>
            <label>
              URL de imagen (opcional)
              <input
                name="imageUrl"
                type="url"
                maxLength={2000}
                defaultValue={selected.imageUrl}
                placeholder="https://…"
              />
            </label>
            <p className="helper">
              Si ya existe la misma carta del catálogo con esta variante, idioma
              y condición, se sumarán las unidades y se actualizará su precio.
            </p>
            <button
              className="button button-primary full-width"
              disabled={busy || searching}
            >
              {busy ? (
                <Busy />
              ) : (
                <>
                  <Plus size={18} />
                  Guardar ingreso
                </>
              )}
            </button>
          </form>
        ) : (
          <div className="empty-state compact">
            <div className="empty-icon">
              <Plus size={28} />
            </div>
            <h3>Selecciona una carta</h3>
            <p>Sus datos aparecerán aquí para completar el ingreso de stock.</p>
          </div>
        )}
      </section>
      {preview && (
        <CardPreview card={preview} onClose={() => setPreview(null)} />
      )}
    </div>
  );
}
