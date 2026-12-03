import { randomUUID } from "node:crypto";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { createDatabase, type Database } from "@/server/db";
import {
  searchOnePieceCatalog,
  syncTcgcsv,
  tcgcsvCards,
} from "@/server/tcgcsv";

let db: Database;
const version1 = "2026-12-02T20:05:44+0000";
const version2 = "2026-12-03T20:05:44+0000";
const group = (groupId = 24833, modifiedOn = "v1") => ({
  groupId,
  categoryId: 68 as const,
  name: groupId === 24833 ? "OP18: The Dominance of God" : "Starter Deck",
  modifiedOn,
});
const product = (
  productId = 718690,
  name = "Saint Gunko",
  code = "OP18-060",
) => ({
  productId,
  name,
  imageUrl: `https://tcgplayer-cdn.tcgplayer.com/product/${productId}_200w.jpg`,
  extendedData: [
    { name: "Number", value: code },
    { name: "Rarity", value: "L" },
  ],
});
const pause = vi.fn(async () => {});
function upstream(
  options: {
    marker?: string;
    groups?: ReturnType<typeof group>[];
    products?: Record<number, unknown[] | number>;
  } = {},
) {
  return vi.fn<typeof fetch>(async (raw) => {
    const url = String(raw);
    if (url.endsWith("/last-updated.txt"))
      return new Response(options.marker ?? version1);
    if (url.endsWith("/groups"))
      return Response.json({
        success: true,
        results: options.groups ?? [group()],
      });
    const id = Number(url.split("/").at(-2));
    const products = options.products?.[id] ?? [product()];
    if (typeof products === "number")
      return new Response("Provider error", { status: products });
    return Response.json({ success: true, results: products });
  });
}
const bootstrap = (fetcher: typeof fetch = upstream()) =>
  syncTcgcsv(db, { fetcher, pause });
const nextDay = () =>
  db.query("UPDATE tcgcsv_catalog_sync SET checked_at=NOW()-INTERVAL '1 day'");

beforeAll(async () => {
  db = await createDatabase();
});
beforeEach(async () => {
  await db.query("TRUNCATE tcgcsv_catalog_groups,tcgcsv_catalog_sync");
  await db.query("DELETE FROM stock");
  vi.clearAllMocks();
});
afterAll(async () => {
  await db.close();
});

describe("catálogo externo de One Piece", () => {
  it("normaliza cartas y artes alternativas, descartando productos sellados", () => {
    const cards = tcgcsvCards(
      [
        product(),
        product(731746, "Saint Gunko (Alternate Art)"),
        { productId: 123, name: "Booster Box", imageUrl: null },
      ],
      group(),
    );
    expect(cards.map((card) => card.externalId)).toEqual(["718690", "731746"]);
    expect(cards[0]).toMatchObject({
      source: "tcgcsv",
      code: "OP18-060",
      rarity: "L",
      setName: "OP18: The Dominance of God",
    });
  });

  it("permite cartas sin imagen y rechaza URLs de imágenes inesperadas", () => {
    expect(
      tcgcsvCards([{ ...product(), imageUrl: null }], group())[0].imageUrl,
    ).toBe("");
    expect(() =>
      tcgcsvCards(
        [{ ...product(), imageUrl: "https://unexpected.example/card.png" }],
        group(),
      ),
    ).toThrow("Imagen inesperada");
  });

  it("descarga, publica y busca por nombre, set y código manteniendo las artes separadas", async () => {
    const fetcher = upstream({
      products: {
        24833: [product(), product(731746, "Saint Gunko (Alternate Art)")],
      },
    });
    expect(await bootstrap(fetcher)).toMatchObject({
      status: "updated",
      groups: 1,
      cards: 2,
      downloadedGroups: 1,
    });
    for (const query of ["gunko", "OP18", "op18-060"]) {
      const result = await searchOnePieceCatalog(db, query);
      expect(result.cards).toHaveLength(2);
      expect(result.updatedAt).toBeTruthy();
    }
    expect((await searchOnePieceCatalog(db, "OP99-999")).cards).toEqual([]);
    expect(
      (fetcher.mock.calls[0][1]?.headers as Record<string, string>)[
        "User-Agent"
      ],
    ).toContain("CapiClubCartas/");
    expect(pause).toHaveBeenCalledWith(150);
  });

  it("las búsquedas no hacen llamadas a TCGCSV", async () => {
    const fetcher = upstream();
    await bootstrap(fetcher);
    fetcher.mockClear();
    await searchOnePieceCatalog(db, "Gunko");
    await searchOnePieceCatalog(db, "OP18-060");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("no repite descargas durante el mismo día y comprueba solo la fecha si no hay cambios", async () => {
    await bootstrap();
    const fetcher = upstream();
    expect(await bootstrap(fetcher)).toMatchObject({
      status: "already-checked",
    });
    expect(fetcher).not.toHaveBeenCalled();
    await nextDay();
    expect(await bootstrap(fetcher)).toMatchObject({
      status: "unchanged",
      downloadedGroups: 0,
    });
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(String(fetcher.mock.calls[0][0])).toMatch(/\/last-updated\.txt$/);
  });

  it("descarga solamente colecciones nuevas o modificadas", async () => {
    await bootstrap(
      upstream({
        groups: [group(), group(2)],
        products: { 2: [product(2, "Luffy", "ST01-001")] },
      }),
    );
    await nextDay();
    const fetcher = upstream({
      marker: version2,
      groups: [group(), group(2, "v2")],
      products: { 2: [product(2, "Luffy actualizado", "ST01-001")] },
    });
    expect(await bootstrap(fetcher)).toMatchObject({
      status: "updated",
      downloadedGroups: 1,
    });
    expect(
      fetcher.mock.calls.filter(([url]) => String(url).endsWith("/products")),
    ).toHaveLength(1);
    expect((await searchOnePieceCatalog(db, "Luffy")).cards[0].name).toBe(
      "Luffy actualizado",
    );
  });

  it("conserva toda la versión anterior si una descarga falla y reanuda sin bajar archivos ya guardados", async () => {
    await bootstrap(
      upstream({
        groups: [group(), group(2)],
        products: { 2: [product(2, "Luffy original", "ST01-001")] },
      }),
    );
    await nextDay();
    const groups = [group(24833, "v2"), group(2, "v2")];
    await expect(
      bootstrap(
        upstream({
          marker: version2,
          groups,
          products: { 24833: [product(718690, "Gunko nuevo")], 2: 503 },
        }),
      ),
    ).rejects.toThrow("HTTP 503");
    const old = await searchOnePieceCatalog(db, "Gunko");
    expect(old.cards[0].name).toBe("Saint Gunko");
    expect(old.warning).toContain("última copia");
    const retry = upstream({
      marker: version2,
      groups,
      products: { 2: [product(2, "Luffy nuevo", "ST01-001")] },
    });
    expect(await bootstrap(retry)).toMatchObject({
      status: "updated",
      downloadedGroups: 1,
    });
    expect(retry.mock.calls.map(([url]) => String(url))).toEqual([
      "https://tcgcsv.com/tcgplayer/68/2/products",
    ]);
    expect((await searchOnePieceCatalog(db, "Gunko")).cards[0].name).toBe(
      "Gunko nuevo",
    );
    expect((await searchOnePieceCatalog(db, "Luffy")).cards[0].name).toBe(
      "Luffy nuevo",
    );
  });

  it("no publica una colección que se vació inesperadamente", async () => {
    await bootstrap();
    await nextDay();
    await expect(
      bootstrap(
        upstream({
          marker: version2,
          groups: [group(24833, "v2")],
          products: { 24833: [] },
        }),
      ),
    ).rejects.toThrow("quedó vacía");
    expect((await searchOnePieceCatalog(db, "Gunko")).cards).toHaveLength(1);
  });

  it("rechaza archivos incompletos aunque contengan algunas cartas válidas", async () => {
    await bootstrap();
    await nextDay();
    const regular = upstream({
      marker: version2,
      groups: [group(24833, "v2")],
    });
    const fetcher: typeof fetch = async (url, options) =>
      String(url).endsWith("/products")
        ? Response.json({ success: true, totalItems: 2, results: [product()] })
        : regular(url, options);
    await expect(bootstrap(fetcher)).rejects.toThrow("Respuesta inválida");
    expect((await searchOnePieceCatalog(db, "Gunko")).cards).toHaveLength(1);
  });

  it("un grupo nuevo vacío no impide publicar los grupos que sí tienen cartas", async () => {
    expect(
      await bootstrap(
        upstream({ groups: [group(), group(2)], products: { 2: 404 } }),
      ),
    ).toMatchObject({ status: "updated", groups: 2, cards: 1 });
  });

  it("desactiva colecciones eliminadas solo al completar una nueva versión", async () => {
    await bootstrap(
      upstream({
        groups: [group(), group(2)],
        products: { 2: [product(2, "Luffy", "ST01-001")] },
      }),
    );
    await nextDay();
    await bootstrap(upstream({ marker: version2, groups: [group()] }));
    expect((await searchOnePieceCatalog(db, "Luffy")).cards).toHaveLength(0);
    expect((await searchOnePieceCatalog(db, "Gunko")).cards).toHaveLength(1);
  });

  it("bloquea ejecuciones simultáneas y permite recuperar un bloqueo vencido", async () => {
    const token = randomUUID();
    await db.query(
      "INSERT INTO tcgcsv_catalog_sync(id,lease_token,lease_until) VALUES(1,$1,NOW()+INTERVAL '10 minutes')",
      [token],
    );
    const fetcher = upstream();
    expect(await bootstrap(fetcher)).toEqual({ status: "busy" });
    expect(fetcher).not.toHaveBeenCalled();
    await db.query(
      "UPDATE tcgcsv_catalog_sync SET lease_until=NOW()-INTERVAL '1 minute'",
    );
    expect(await bootstrap(fetcher)).toMatchObject({ status: "updated" });
  });

  it("las descargas no cambian las cantidades ni los precios del inventario existente", async () => {
    const id = randomUUID();
    await db.query(
      `INSERT INTO stock(id,game,source,external_id,name,variant,language,condition,price,quantity)
      VALUES($1,'one-piece','optcg','OP18-060','Gunko','Normal','Inglés','NM',3500,7)`,
      [id],
    );
    await bootstrap();
    const [item] = await db.query(
      "SELECT source,price,quantity FROM stock WHERE id=$1",
      [id],
    );
    expect(item).toEqual({ source: "optcg", price: 3500, quantity: 7 });
  });

  it("informa que falta la primera descarga sin intentar consultar el proveedor", async () => {
    await expect(searchOnePieceCatalog(db, "Gunko")).rejects.toThrow(
      "se está preparando",
    );
  });
});
