import fs from "node:fs";
import path from "node:path";

export type KeywordSection = "A" | "B" | "C" | "D" | "E";
export type KeywordCombo = "A+B" | "A+C" | "B+D";

export type KeywordPool = Record<KeywordSection, string[]>;

const DEFAULT_KEYWORD_FILE = "C:\\AItest\\germini\\海外信息收集项目\\search.md";

const fallbackPool: KeywordPool = {
  A: [
    "OpenAI",
    "Anthropic",
    "Google Gemini",
    "Meta AI",
    "Perplexity",
    "Runway",
    "Adobe Firefly",
    "Canva AI",
    "Figma AI",
    "GPT-5",
    "ChatGPT",
    "Claude",
    "Gemini",
    "Llama",
    "Sora",
    "AI agent",
    "multimodal AI"
  ],
  B: [
    "WPP",
    "Publicis Groupe",
    "Omnicom",
    "IPG",
    "Dentsu",
    "GroupM",
    "Google Ads",
    "Meta Ads",
    "Amazon Ads",
    "The Trade Desk",
    "Adobe Experience Cloud",
    "Salesforce Marketing Cloud",
    "Netflix Ads",
    "TikTok Ads",
    "LinkedIn Ads"
  ],
  C: [
    "advertising",
    "marketing",
    "digital marketing",
    "brand",
    "media buying",
    "retail media",
    "creator marketing",
    "programmatic advertising",
    "data clean room",
    "brand safety",
    "marketing analytics",
    "campaign performance"
  ],
  D: [
    "generative AI",
    "AI-generated content",
    "Generative Engine Optimization",
    "AI search optimization",
    "agentic AI",
    "AI workflow automation",
    "cookieless advertising",
    "identity resolution",
    "shoppable ads",
    "virtual try-on",
    "spatial computing"
  ],
  E: [
    "\"OpenAI\" AND \"advertising\"",
    "\"Anthropic\" AND \"marketing\"",
    "\"WPP\" AND \"AI\"",
    "\"The Trade Desk\" AND \"AI\"",
    "\"Generative Engine Optimization\" AND \"brand visibility\""
  ]
};

function normalizeKeyword(value: string) {
  return value
    .replace(/^["“”]+|["“”]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function getKeywordFilePath() {
  return process.env.SEARCH_KEYWORD_FILE || DEFAULT_KEYWORD_FILE;
}

export function parseKeywordMarkdown(markdown: string): KeywordPool {
  const pool: KeywordPool = { A: [], B: [], C: [], D: [], E: [] };
  let current: KeywordSection | null = null;

  for (const rawLine of markdown.split(/\r?\n/)) {
    const heading = rawLine.match(/^##\s+([A-E])\./);
    if (heading) {
      current = heading[1] as KeywordSection;
      continue;
    }

    const bullet = rawLine.match(/^\s*-\s+(.+?)\s*$/);
    if (!current || !bullet) {
      continue;
    }

    const keyword = normalizeKeyword(bullet[1]);
    if (keyword) {
      pool[current].push(keyword);
    }
  }

  return {
    A: pool.A.length ? Array.from(new Set(pool.A)) : fallbackPool.A,
    B: pool.B.length ? Array.from(new Set(pool.B)) : fallbackPool.B,
    C: pool.C.length ? Array.from(new Set(pool.C)) : fallbackPool.C,
    D: pool.D.length ? Array.from(new Set(pool.D)) : fallbackPool.D,
    E: pool.E.length ? Array.from(new Set(pool.E)) : fallbackPool.E
  };
}

export function loadKeywordPool(): KeywordPool {
  const keywordPath = getKeywordFilePath();
  try {
    const markdown = fs.readFileSync(path.resolve(keywordPath), "utf8");
    return parseKeywordMarkdown(markdown);
  } catch {
    return fallbackPool;
  }
}

export function saveKeywordPool(nextPool: Pick<KeywordPool, "A" | "B" | "C" | "D">) {
  const current = loadKeywordPool();
  const normalized: KeywordPool = {
    A: Array.from(new Set(nextPool.A.map(normalizeKeyword).filter(Boolean))),
    B: Array.from(new Set(nextPool.B.map(normalizeKeyword).filter(Boolean))),
    C: Array.from(new Set(nextPool.C.map(normalizeKeyword).filter(Boolean))),
    D: Array.from(new Set(nextPool.D.map(normalizeKeyword).filter(Boolean))),
    E: current.E
  };

  const sections: Array<[KeywordSection, string, string[]]> = [
    ["A", "AI Companies, Foundation Models, and AI Application Layer", normalized.A],
    ["B", "Advertising, Marketing, Media, Internet Platform, AdTech, MarTech, and Consulting Companies", normalized.B],
    ["C", "Advertising and Marketing Industry Keywords", normalized.C],
    ["D", "Emerging Technology Directions", normalized.D],
    ["E", "Suggested Boolean Search Patterns", normalized.E]
  ];

  const markdown = [
    "# News Monitoring Keyword Pool",
    "",
    ...sections.flatMap(([section, title, keywords]) => [
      `## ${section}. ${title}`,
      "",
      ...keywords.map((keyword) => `- ${keyword}`),
      ""
    ])
  ].join("\n");

  const keywordPath = path.resolve(getKeywordFilePath());
  fs.writeFileSync(keywordPath, markdown, "utf8");
  return normalized;
}

export function comboParts(combo: KeywordCombo): [KeywordSection, KeywordSection] {
  const [left, right] = combo.split("+") as [KeywordSection, KeywordSection];
  return [left, right];
}

export function buildBooleanQuery(left: string, right: string) {
  return `"${left}" "${right}"`;
}
