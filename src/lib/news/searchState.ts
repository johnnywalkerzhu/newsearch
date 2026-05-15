import fs from "node:fs";
import path from "node:path";
import { KeywordCombo } from "./keywords";
import type { SearchSource } from "./search";

export type UsedKeywordPair = {
  combo: KeywordCombo;
  source: SearchSource;
  left: string;
  right: string;
  usedAt: string;
};

const STATE_FILE = path.join(process.cwd(), "data", "news-search-state.json");
const DEFAULT_TTL_HOURS = 24;

function ttlMs() {
  const hours = Number(process.env.NEWS_SEARCH_PAIR_TTL_HOURS || DEFAULT_TTL_HOURS);
  return Math.max(1, hours) * 60 * 60 * 1000;
}

function keyOf(pair: Pick<UsedKeywordPair, "combo" | "source" | "left" | "right">) {
  return [pair.combo, pair.source, pair.left.toLowerCase(), pair.right.toLowerCase()].join("\u0000");
}

function readState() {
  try {
    return JSON.parse(fs.readFileSync(STATE_FILE, "utf8")) as UsedKeywordPair[];
  } catch {
    return [];
  }
}

function writeState(items: UsedKeywordPair[]) {
  fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true });
  fs.writeFileSync(STATE_FILE, JSON.stringify(items, null, 2), "utf8");
}

export function getRecentlyUsedPairs(combo: KeywordCombo, source: SearchSource) {
  const cutoff = Date.now() - ttlMs();
  const fresh = readState().filter((item) => new Date(item.usedAt).getTime() >= cutoff);
  if (fresh.length !== readState().length) {
    writeState(fresh);
  }

  return new Set(
    fresh
      .filter((item) => item.combo === combo && item.source === source)
      .map(keyOf)
  );
}

export function rememberUsedPairs(pairs: Array<{ combo: KeywordCombo; source: SearchSource; left: string; right: string }>) {
  const cutoff = Date.now() - ttlMs();
  const fresh = readState().filter((item) => new Date(item.usedAt).getTime() >= cutoff);
  const next = new Map(fresh.map((item) => [keyOf(item), item]));
  const usedAt = new Date().toISOString();

  for (const pair of pairs) {
    next.set(keyOf(pair), { ...pair, usedAt });
  }

  writeState(Array.from(next.values()));
}

export function pairStateFilePath() {
  return STATE_FILE;
}
