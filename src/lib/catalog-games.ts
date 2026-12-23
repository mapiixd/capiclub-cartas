import { games, gameNames, type Game } from "./types";

export const catalogGames: readonly Game[] =
  process.env.NEXT_PUBLIC_ENABLE_ONE_PIECE === "true" ? games : ["pokemon"];

export const catalogTitle = catalogGames
  .map((game) => gameNames[game])
  .join(" & ");
