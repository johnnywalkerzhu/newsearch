import fs from "node:fs";
import path from "node:path";

export type FavoriteNewsItem = {
  id: string;
  title: string;
  titleZh: string;
  summaryZh: string;
  date: string;
  source: string;
  url: string;
  sourceUrl?: string;
  combo: string;
  matchedKeywords: string[];
  rawSnippet: string;
  sourceType: "news" | "social";
  translationStatus: "translated" | "missing_key" | "failed";
  savedAt: string;
};

const FAVORITES_FILE = path.join(process.cwd(), "data", "news-favorites.json");

function readFavorites() {
  try {
    return JSON.parse(fs.readFileSync(FAVORITES_FILE, "utf8")) as FavoriteNewsItem[];
  } catch {
    return [];
  }
}

function writeFavorites(items: FavoriteNewsItem[]) {
  fs.mkdirSync(path.dirname(FAVORITES_FILE), { recursive: true });
  fs.writeFileSync(FAVORITES_FILE, JSON.stringify(items, null, 2), "utf8");
}

export function listFavorites() {
  return readFavorites().sort((left, right) => new Date(right.savedAt).getTime() - new Date(left.savedAt).getTime());
}

export function addFavorite(item: Omit<FavoriteNewsItem, "savedAt">) {
  const favorites = readFavorites();
  const next = new Map(favorites.map((favorite) => [favorite.id, favorite]));
  const savedAt = next.get(item.id)?.savedAt || new Date().toISOString();
  next.set(item.id, { ...item, savedAt });
  const values = Array.from(next.values());
  writeFavorites(values);
  return values;
}

export function deleteFavorite(id: string) {
  const values = readFavorites().filter((item) => item.id !== id);
  writeFavorites(values);
  return values;
}

export function clearFavorites() {
  writeFavorites([]);
  return [];
}

