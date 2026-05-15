import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { buildBooleanQuery, comboParts, KeywordCombo, loadKeywordPool } from "./keywords";
import { ModelProvider, translateArticle, translateSearchResults, TranslationStatus } from "./llm";
import { getRecentlyUsedPairs, rememberUsedPairs } from "./searchState";

const execFileAsync = promisify(execFile);

export type SearchSource = "news" | "social" | "all";

export type NewsResult = {
  id: string;
  title: string;
  titleZh: string;
  summaryZh: string;
  date: string;
  source: string;
  url: string;
  sourceUrl?: string;
  combo: KeywordCombo;
  matchedKeywords: string[];
  rawSnippet: string;
  sourceType: "news" | "social";
  translationStatus: TranslationStatus;
};

export type ArticleDetail = {
  title: string;
  url: string;
  source: string;
  translationStatus: TranslationStatus;
  englishText: string;
  chineseText: string;
};

export type SearchRunPair = {
  left: string;
  right: string;
};

const socialDomains = ["x.com", "twitter.com", "facebook.com"];

function stripHtml(value: string) {
  return repairMojibake(value
    .replace(/<!\[CDATA\[(.*?)\]\]>/gs, "$1")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&quot;/g, "\"")
    .replace(/&amp;/g, "&")
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim());
}

function repairMojibake(value: string) {
  return value
    .replace(/â|â€œ/g, "“")
    .replace(/â|â€/g, "”")
    .replace(/â|â€™/g, "’")
    .replace(/â|â€˜/g, "‘")
    .replace(/â|â€“/g, "–")
    .replace(/â|â€”/g, "—")
    .replace(/â¦|â€¦/g, "…")
    .replace(/Â /g, " ")
    .replace(/Â/g, "");
}

function hostFromUrl(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "Unknown";
  }
}

function isHttpUrl(value?: string) {
  if (!value) {
    return false;
  }

  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function safeDecodeURIComponent(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function hash(value: string) {
  let output = 0;
  for (let index = 0; index < value.length; index += 1) {
    output = (output << 5) - output + value.charCodeAt(index);
    output |= 0;
  }
  return Math.abs(output).toString(36);
}

function quoted(value: string) {
  return value.includes(" ") ? `"${value}"` : value;
}

function makeGoogleNewsUrl(query: string) {
  const url = new URL("https://news.google.com/rss/search");
  url.searchParams.set("q", `${query} when:3d`);
  url.searchParams.set("hl", "en-US");
  url.searchParams.set("gl", "US");
  url.searchParams.set("ceid", "US:en");
  return url.toString();
}

function makeSocialSearchUrl(query: string) {
  const url = new URL("https://duckduckgo.com/html/");
  url.searchParams.set("q", `${query} (${socialDomains.map((domain) => `site:${domain}`).join(" OR ")})`);
  url.searchParams.set("df", "d");
  return url.toString();
}

function extractXmlTag(item: string, tag: string) {
  return stripHtml(item.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "i"))?.[1] || "");
}

function extractXmlAttribute(item: string, tag: string, attribute: string) {
  const openingTag = item.match(new RegExp(`<${tag}[^>]*>`, "i"))?.[0] || "";
  return stripHtml(openingTag.match(new RegExp(`${attribute}="([^"]+)"`, "i"))?.[1] || "");
}

export function fallbackChineseTitle(title: string, status: TranslationStatus) {
  const reason = status === "missing_key" ? "未配置模型翻译" : "模型翻译失败";
  return `${reason}：${title}`;
}

export function fallbackChineseSummary(title: string, snippet: string, keywords: string[], status: TranslationStatus) {
  const content = stripHtml(`${title}. ${snippet}`).slice(0, 180);
  const reason = status === "missing_key" ? "未配置 OPENAI_API_KEY" : "模型翻译失败";
  return `${reason}。命中：${keywords.join("、")}。英文要点：${content}`.slice(0, 100);
}

function makeBaseResult(args: {
  title: string;
  url: string;
  source: string;
  sourceUrl?: string;
  date: string;
  rawSnippet: string;
  combo: KeywordCombo;
  left: string;
  right: string;
  sourceType: "news" | "social";
}): NewsResult {
  const matchedKeywords = [args.left, args.right].filter((keyword) =>
    `${args.title} ${args.rawSnippet}`.toLowerCase().includes(keyword.toLowerCase())
  );

  return {
    id: hash(`${args.title}${args.url}`),
    title: args.title,
    titleZh: fallbackChineseTitle(args.title, "missing_key"),
    summaryZh: fallbackChineseSummary(args.title, args.rawSnippet, [args.left, args.right], "missing_key"),
    date: args.date,
    source: args.source,
    url: args.url,
    sourceUrl: args.sourceUrl,
    combo: args.combo,
    matchedKeywords,
    rawSnippet: args.rawSnippet,
    sourceType: args.sourceType,
    translationStatus: "missing_key"
  };
}

function parseGoogleNewsRss(xml: string, combo: KeywordCombo, left: string, right: string): NewsResult[] {
  const items = xml.match(/<item>[\s\S]*?<\/item>/gi) || [];
  return items.map((item) =>
    makeBaseResult({
      title: extractXmlTag(item, "title"),
      url: extractXmlTag(item, "link"),
      source: extractXmlTag(item, "source") || "Google News",
      sourceUrl: extractXmlAttribute(item, "source", "url"),
      date: new Date(extractXmlTag(item, "pubDate") || Date.now()).toISOString(),
      rawSnippet: extractXmlTag(item, "description"),
      combo,
      left,
      right,
      sourceType: "news"
    })
  );
}

function parseDuckDuckGoHtml(html: string, combo: KeywordCombo, left: string, right: string): NewsResult[] {
  const matches = Array.from(html.matchAll(/<a[^>]+class="result__a"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi));
  return matches.map((match) => {
    const url = stripHtml(match[1]).replace(/^\/l\/\?uddg=/, "");
    const decodedUrl = decodeURIComponent(url.split("&")[0] || url);
    return makeBaseResult({
      title: stripHtml(match[2]),
      url: decodedUrl,
      source: hostFromUrl(decodedUrl),
      date: new Date().toISOString(),
      rawSnippet: "",
      combo,
      left,
      right,
      sourceType: "social"
    });
  });
}

function isRecent(date: string, days: number) {
  const time = new Date(date).getTime();
  return Number.isNaN(time) || Date.now() - time <= days * 24 * 60 * 60 * 1000;
}

function matchesSourceScope(result: NewsResult) {
  if (result.sourceType === "social") {
    return socialDomains.some((domain) => result.url.includes(domain));
  }

  return true;
}

function pairKey(combo: KeywordCombo, source: SearchSource, left: string, right: string) {
  return [combo, source, left.toLowerCase(), right.toLowerCase()].join("\u0000");
}

function makePairs(combo: KeywordCombo, source: SearchSource, limit: number) {
  const pool = loadKeywordPool();
  const [leftSection, rightSection] = comboParts(combo);
  const explicitPatterns = pool.E.map((pattern) => pattern.match(/"([^"]+)"\s+AND\s+"([^"]+)"/i)?.slice(1, 3))
    .filter((parts): parts is [string, string] => Boolean(parts?.[0] && parts?.[1]));
  const pairs: Array<[string, string]> = [];

  for (const [left, right] of explicitPatterns) {
    const leftInSection = pool[leftSection].some((keyword) => keyword.toLowerCase() === left.toLowerCase());
    const rightInSection = pool[rightSection].some((keyword) => keyword.toLowerCase() === right.toLowerCase());
    if (leftInSection && rightInSection) {
      pairs.push([left, right]);
    }
  }

  for (const left of pool[leftSection].slice(0, 26)) {
    for (const right of pool[rightSection].slice(0, 20)) {
      pairs.push([left, right]);
    }
  }

  const unique = Array.from(new Map(pairs.map((pair) => [pair.join("\u0000"), pair])).values());
  const recentlyUsed = getRecentlyUsedPairs(combo, source);
  const unused = unique.filter(([left, right]) => !recentlyUsed.has(pairKey(combo, source, left, right)));
  return (unused.length ? unused : unique).slice(0, limit);
}

async function fetchWithTimeout(url: string, timeoutMs: number) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; AI-Marketing-News-Monitor/1.0)"
      },
      signal: controller.signal,
      next: { revalidate: 900 }
    });

    if (!response.ok) {
      throw new Error(`Fetch failed: ${response.status}`);
    }

    return response.text();
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchText(url: string) {
  if (!isHttpUrl(url)) {
    throw new Error(`Invalid URL: ${url || "(empty)"}`);
  }

  try {
    return await fetchWithTimeout(url, 9000);
  } catch {
    const { stdout } = await execFileAsync(
      "powershell.exe",
      [
        "-NoProfile",
        "-Command",
        "$ProgressPreference='SilentlyContinue'; $content=(Invoke-WebRequest -UseBasicParsing -Uri $env:NEWS_MONITOR_FETCH_URL -TimeoutSec 12).Content; [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($content))"
      ],
      {
        env: { ...process.env, NEWS_MONITOR_FETCH_URL: url },
        maxBuffer: 8 * 1024 * 1024,
        timeout: 15000,
        windowsHide: true
      }
    );
    return Buffer.from(stdout.trim(), "base64").toString("utf8");
  }
}

export async function runSearch(options: { combo: KeywordCombo; source: SearchSource; pairLimit?: number; modelProvider?: ModelProvider }) {
  const pairLimit = options.pairLimit || 8;
  const pairs = makePairs(options.combo, options.source, pairLimit);
  const tasks: Array<Promise<NewsResult[]>> = [];

  for (const [left, right] of pairs) {
    const query = buildBooleanQuery(left, right);

    if (options.source === "news" || options.source === "all") {
      tasks.push(fetchText(makeGoogleNewsUrl(query)).then((xml) => parseGoogleNewsRss(xml, options.combo, left, right)).catch(() => []));
    }

    if (options.source === "social" || options.source === "all") {
      tasks.push(fetchText(makeSocialSearchUrl(`${quoted(left)} ${quoted(right)}`)).then((html) => parseDuckDuckGoHtml(html, options.combo, left, right)).catch(() => []));
    }
  }

  const results = (await Promise.all(tasks))
    .flat()
    .filter((result) => result.title && result.url)
    .filter((result) => result.matchedKeywords.length >= 2)
    .filter((result) => isRecent(result.date, 3))
    .filter(matchesSourceScope);
  rememberUsedPairs(pairs.map(([left, right]) => ({ combo: options.combo, source: options.source, left, right })));
  const deduped = Array.from(new Map(results.map((result) => [result.url, result])).values())
    .sort((left, right) => new Date(right.date).getTime() - new Date(left.date).getTime())
    .slice(0, 80);
  const translation = await translateSearchResults(
    deduped.map((result) => ({
      id: result.id,
      title: result.title,
      snippet: result.rawSnippet,
      keywords: result.matchedKeywords
    })),
    options.modelProvider || "gemini"
  );
  const translations = new Map(translation.translations.map((item) => [item.id, item]));

  const translatedResults = deduped.map((result) => {
    const translated = translations.get(result.id);
    const itemStatus = translated ? ("translated" as const) : translation.status === "translated" ? ("failed" as const) : translation.status;
    return {
      ...result,
      titleZh: translated?.titleZh || fallbackChineseTitle(result.title, itemStatus),
      summaryZh: translated?.summaryZh || fallbackChineseSummary(result.title, result.rawSnippet, result.matchedKeywords, itemStatus),
      translationStatus: itemStatus
    };
  });

  return {
    results: translatedResults,
    usedPairs: pairs.map(([left, right]) => ({ left, right }))
  };
}

function isGoogleNewsUrl(url: string) {
  return /(^|\.)news\.google\.com$/i.test(hostFromUrl(url));
}

function domainFromSourceUrl(sourceUrl?: string) {
  return sourceUrl ? hostFromUrl(sourceUrl).replace(/^www\./, "") : "";
}

async function resolveArticleUrl(input: { url: string; title?: string; sourceUrl?: string }) {
  if (!isGoogleNewsUrl(input.url)) {
    return input.url;
  }

  const domain = domainFromSourceUrl(input.sourceUrl);
  const sourceHomeUrl = isHttpUrl(input.sourceUrl) ? input.sourceUrl : "";
  if (!input.title || !domain) {
    return sourceHomeUrl || input.url;
  }

  const searchUrl = new URL("https://duckduckgo.com/html/");
  searchUrl.searchParams.set("q", `"${input.title.replace(/\s+-\s+[^-]+$/, "")}" site:${domain}`);
  const html = await fetchText(searchUrl.toString()).catch(() => "");
  const matches = Array.from(html.matchAll(/<a[^>]+class="result__a"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi));

  for (const match of matches) {
    const rawUrl = stripHtml(match[1]).replace(/^\/l\/\?uddg=/, "");
    const decodedUrl = safeDecodeURIComponent(rawUrl.split("&")[0] || rawUrl);
    if (isHttpUrl(decodedUrl) && decodedUrl.includes(domain)) {
      return decodedUrl;
    }
  }

  return sourceHomeUrl || input.url;
}

function extractArticleText(html: string) {
  const withoutScripts = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ");
  const articleBlock =
    withoutScripts.match(/<article[^>]*>([\s\S]*?)<\/article>/i)?.[1] ||
    withoutScripts.match(/<main[^>]*>([\s\S]*?)<\/main>/i)?.[1] ||
    withoutScripts;
  const paragraphs = Array.from(articleBlock.matchAll(/<(?:p|h2|h3)[^>]*>([\s\S]*?)<\/(?:p|h2|h3)>/gi))
    .map((match) => stripHtml(match[1]))
    .filter((text) => text.length > 50)
    .filter((text) => !/subscribe|cookie|newsletter|privacy settings|sign up|advertisement/i.test(text));

  return Array.from(new Set(paragraphs)).slice(0, 30).join("\n\n");
}

export async function fetchArticleDetail(input: string | { url: string; title?: string; sourceUrl?: string; source?: string; modelProvider?: ModelProvider }): Promise<ArticleDetail> {
  const request = typeof input === "string" ? { url: input } : input;
  const resolvedUrl = await resolveArticleUrl(request);
  if (!isHttpUrl(resolvedUrl)) {
    throw new Error("无法解析正文链接：来源没有提供有效 URL");
  }
  const html = await fetchText(resolvedUrl);
  const title = stripHtml(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || request.title || resolvedUrl);
  const source = request.source || hostFromUrl(resolvedUrl);
  const englishText =
    extractArticleText(html) ||
    "The full article body could not be extracted from the public page. This may be caused by a paywall, login wall, anti-bot protection, or a Google News redirect. Open the source link to read the original article.";
  const translation = await translateArticle(englishText, request.modelProvider || "gemini");

  return {
    title,
    url: resolvedUrl,
    source,
    translationStatus: translation.status,
    englishText,
    chineseText: translation.chineseText
  };
}
