import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { z } from "zod";
import type { CardReference } from "@/lib/types";
import type { Database, Queryable } from "./db";
import { DomainError } from "./inventory";

const base = "https://tcgcsv.com";
const userAgent =
  "CapiClubCartas/0.1.0 (+https://github.com/mapiixd/capiclub-cartas)";
const groupSchema = z.object({
  groupId: z.number().int().positive(),
  name: z.string().min(1),
  modifiedOn: z.string().min(1),
  categoryId: z.literal(68),
});
type Group = z.infer<typeof groupSchema>;
const productSchema = z.object({
  productId: z.number().int().positive(),
  name: z.string().min(1),
  imageUrl: z.string().url().or(z.literal("")).nullable().optional(),
  extendedData: z
    .array(z.object({ name: z.string(), value: z.string().nullable() }))
    .default([]),
});

export function tcgcsvCards(
  products: unknown[],
  group: Pick<Group, "name">,
): CardReference[] {
  const cards: CardReference[] = [];
  for (const raw of products) {
    const numbered = z
      .object({
        extendedData: z
          .array(z.object({ name: z.string(), value: z.unknown() }))
          .optional()
          .nullable(),
      })
      .parse(raw);
    const number = numbered.extendedData?.find(
      (field) => field.name === "Number",
    )?.value;
    if (
      typeof number !== "string" ||
      !/^(?:(?:OP|ST|EB|PRB)\d{2}-\d{3}|P-\d{3}|DON!!)$/i.test(number.trim())
    )
      continue;
    const product = productSchema.parse(raw);
    const field = (name: string) =>
      product.extendedData.find((value) => value.name === name)?.value ?? "";
    const code = field("Number").trim();
    // Sealed products have no card number. Product IDs keep alternative arts separate.
    if (!/^(?:(?:OP|ST|EB|PRB)\d{2}-\d{3}|P-\d{3}|DON!!)$/i.test(code))
      continue;
    if (product.imageUrl) {
      const image = new URL(product.imageUrl);
      if (
        image.protocol !== "https:" ||
        image.hostname !== "tcgplayer-cdn.tcgplayer.com"
      )
        throw new Error("Imagen inesperada en el catálogo TCGCSV.");
    }
    cards.push({
      game: "one-piece",
      source: "tcgcsv",
      externalId: String(product.productId),
      name: product.name.slice(0, 200),
      code: code.toUpperCase(),
      setName: group.name.slice(0, 200),
      rarity: field("Rarity"),
      imageUrl: product.imageUrl ?? "",
    });
  }
  return [...new Map(cards.map((card) => [card.externalId, card])).values()];
}

type State = Record<string, unknown> & {
  source_version: string | null;
  checked_at: Date | string | null;
  completed_at: Date | string | null;
  pending_version: string | null;
  pending_groups: Group[] | null;
  last_error: string;
};
type CachedGroup = Record<string, unknown> & {
  group_id: number;
  modified_on: string;
  cards: CardReference[];
  pending_version: string | null;
  pending_modified_on: string | null;
};
export interface SyncOptions {
  fetcher?: typeof fetch;
  pause?: (milliseconds: number) => Promise<unknown>;
}

// Only the daily cron/explicit operator command calls upstream. Searches never do.
export async function syncTcgcsv(db: Database, options: SyncOptions = {}) {
  const token = randomUUID();
  await db.query(
    "INSERT INTO tcgcsv_catalog_sync(id) VALUES(1) ON CONFLICT DO NOTHING",
  );
  const [state] = await db.query<State>(
    `UPDATE tcgcsv_catalog_sync
    SET lease_token=$1,lease_until=NOW()+INTERVAL '10 minutes',attempted_at=NOW()
    WHERE id=1 AND (lease_until IS NULL OR lease_until<NOW()) RETURNING *`,
    [token],
  );
  if (!state) return { status: "busy" as const };
  const release = () =>
    db.query(
      "UPDATE tcgcsv_catalog_sync SET lease_token=NULL,lease_until=NULL WHERE id=1 AND lease_token=$1",
      [token],
    );
  const today = new Date().toISOString().slice(0, 10);
  const checkedToday =
    state.checked_at &&
    new Date(state.checked_at).toISOString().slice(0, 10) === today;
  let downloadedGroups = 0;
  let downloadedBytes = 0;
  const fetcher = options.fetcher ?? fetch;
  const pause = options.pause ?? delay;
  async function download(path: string, allowMissing = false) {
    await pause(150);
    const response = await fetcher(`${base}${path}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
      headers: {
        Accept: "application/json, text/plain",
        "User-Agent": userAgent,
      },
    });
    if (allowMissing && response.status === 404) return null;
    if (!response.ok)
      throw new Error(`TCGCSV respondió HTTP ${response.status} en ${path}.`);
    const text = await response.text();
    downloadedBytes += Buffer.byteLength(text);
    return text;
  }
  const jsonResults = (text: string | null): unknown[] => {
    if (text === null) return [];
    const value = JSON.parse(text);
    if (
      value.success !== true ||
      !Array.isArray(value.results) ||
      (typeof value.totalItems === "number" &&
        value.totalItems !== value.results.length)
    )
      throw new Error("Respuesta inválida de TCGCSV.");
    return value.results;
  };
  async function verifyLease(tx: Queryable) {
    const [row] = await tx.query(
      "SELECT lease_token FROM tcgcsv_catalog_sync WHERE id=1 FOR UPDATE",
    );
    if (row?.lease_token !== token)
      throw new Error("Otra actualización tomó el control de la descarga.");
  }
  try {
    if (
      checkedToday &&
      state.source_version &&
      !state.pending_version &&
      !state.last_error
    ) {
      await release();
      return {
        status: "already-checked" as const,
        downloadedGroups,
        downloadedBytes,
      };
    }
    let version: string;
    let groups: Group[];
    if (checkedToday && state.pending_version && state.pending_groups) {
      // Resume using yesterday's active copy plus the already downloaded staging files.
      version = state.pending_version;
      groups = z.array(groupSchema).min(1).max(500).parse(state.pending_groups);
    } else {
      const marker = (await download("/last-updated.txt"))?.trim();
      if (
        !marker ||
        marker.length > 100 ||
        !Number.isFinite(Date.parse(marker))
      )
        throw new Error("Fecha de actualización inválida de TCGCSV.");
      version = marker;
      if (version === state.source_version) {
        await db.query(
          `UPDATE tcgcsv_catalog_sync SET checked_at=NOW(),last_error='',
          pending_version=NULL,pending_groups=NULL,lease_token=NULL,lease_until=NULL
          WHERE id=1 AND lease_token=$1`,
          [token],
        );
        return {
          status: "unchanged" as const,
          downloadedGroups,
          downloadedBytes,
        };
      }
      groups = z
        .array(groupSchema)
        .min(1)
        .max(500)
        .parse(jsonResults(await download("/tcgplayer/68/groups")));
      if (new Set(groups.map((group) => group.groupId)).size !== groups.length)
        throw new Error("TCGCSV devolvió colecciones duplicadas.");
      await db.query(
        `UPDATE tcgcsv_catalog_sync SET checked_at=NOW(),pending_version=$1,pending_groups=$2::jsonb
        WHERE id=1 AND lease_token=$3`,
        [version, JSON.stringify(groups), token],
      );
    }
    const saved = new Map(
      (await db.query<CachedGroup>("SELECT * FROM tcgcsv_catalog_groups")).map(
        (group) => [group.group_id, group],
      ),
    );
    for (const group of groups) {
      const previous = saved.get(group.groupId);
      if (
        (previous?.pending_version === version &&
          previous.pending_modified_on === group.modifiedOn) ||
        previous?.modified_on === group.modifiedOn
      )
        continue;
      const products = jsonResults(
        await download(`/tcgplayer/68/${group.groupId}/products`, true),
      );
      const cards = tcgcsvCards(products, group);
      if (previous?.cards.length && cards.length === 0)
        throw new Error(
          `La colección ${group.groupId} quedó vacía. Conservamos el catálogo anterior.`,
        );
      await db.transaction(async (tx) => {
        await verifyLease(tx);
        await tx.query(
          `INSERT INTO tcgcsv_catalog_groups(group_id,name,pending_name,pending_cards,pending_modified_on,pending_version)
          VALUES($1,$2,$2,$3::jsonb,$4,$5) ON CONFLICT(group_id) DO UPDATE SET pending_name=$2,
          pending_cards=$3::jsonb,pending_modified_on=$4,pending_version=$5`,
          [
            group.groupId,
            group.name,
            JSON.stringify(cards),
            group.modifiedOn,
            version,
          ],
        );
      });
      downloadedGroups++;
    }
    const totals = await db.transaction(async (tx) => {
      await verifyLease(tx);
      const ids = groups.map((group) => group.groupId);
      const [ready] = await tx.query(
        `SELECT COUNT(*)::int AS groups FROM tcgcsv_catalog_groups
        WHERE group_id=ANY($1::int[]) AND (pending_version=$2 OR modified_on<>'')`,
        [ids, version],
      );
      if (Number(ready.groups) !== groups.length)
        throw new Error("La descarga del catálogo está incompleta.");
      await tx.query(
        `UPDATE tcgcsv_catalog_groups SET cards=pending_cards,name=pending_name,
        modified_on=pending_modified_on,updated_at=NOW(),pending_cards=NULL,pending_name=NULL,
        pending_modified_on=NULL,pending_version=NULL WHERE pending_version=$1`,
        [version],
      );
      await tx.query(
        "UPDATE tcgcsv_catalog_groups SET active=(group_id=ANY($1::int[]))",
        [ids],
      );
      const [counts] =
        await tx.query(`SELECT COUNT(*)::int AS groups,COALESCE(SUM(jsonb_array_length(cards)),0)::int AS cards
        FROM tcgcsv_catalog_groups WHERE active`);
      if (Number(counts.cards) === 0)
        throw new Error(
          "El catálogo no contiene cartas. Conservamos la última copia válida.",
        );
      await tx.query(
        `UPDATE tcgcsv_catalog_sync SET source_version=$1,completed_at=NOW(),
        pending_version=NULL,pending_groups=NULL,last_error='',group_count=$2,card_count=$3,
        lease_token=NULL,lease_until=NULL WHERE id=1 AND lease_token=$4`,
        [version, counts.groups, counts.cards, token],
      );
      return { groups: Number(counts.groups), cards: Number(counts.cards) };
    });
    return {
      status: "updated" as const,
      ...totals,
      downloadedGroups,
      downloadedBytes,
    };
  } catch (error) {
    await db.query(
      `UPDATE tcgcsv_catalog_sync SET last_error=$1,lease_token=NULL,lease_until=NULL
      WHERE id=1 AND lease_token=$2`,
      [
        (error instanceof Error ? error.message : "Error de descarga").slice(
          0,
          500,
        ),
        token,
      ],
    );
    throw error;
  }
}

export async function searchOnePieceCatalog(db: Queryable, query: string) {
  const [state] = await db.query<State>(
    "SELECT * FROM tcgcsv_catalog_sync WHERE id=1",
  );
  if (!state?.completed_at || !state.source_version)
    throw new DomainError(
      "El catálogo de One Piece se está preparando. Intenta nuevamente en unos minutos o ingresa la carta manualmente.",
      503,
    );
  const code = query.toUpperCase().replace(/\s/g, "");
  const exactCode = /^(?:(?:OP|ST|EB|PRB)\d{2}-\d{3}|P-\d{3})$/.test(code);
  const rows = await db.query<{ card: CardReference }>(
    `SELECT DISTINCT ON (card->>'externalId') card
    FROM tcgcsv_catalog_groups g CROSS JOIN LATERAL jsonb_array_elements(g.cards) AS card
    WHERE g.active AND (CASE WHEN $2::boolean THEN upper(card->>'code')=$3
      ELSE strpos(lower(card->>'name'),lower($1))>0 OR strpos(lower(card->>'code'),lower($1))>0
      OR strpos(lower(card->>'setName'),lower($1))>0 END)
    ORDER BY card->>'externalId' LIMIT 48`,
    [query.trim(), exactCode, code],
  );
  const updatedAt = new Date(state.completed_at).toISOString();
  const stale =
    Date.now() - new Date(state.completed_at).getTime() > 72 * 60 * 60 * 1000;
  return {
    cards: rows.map((row) => row.card),
    updatedAt,
    warning:
      state.last_error || stale
        ? "Estamos usando la última copia disponible del catálogo. La actualización más reciente está pendiente."
        : "",
  };
}
