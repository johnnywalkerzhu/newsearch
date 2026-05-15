"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarDays,
  ExternalLink,
  FileText,
  Loader2,
  Newspaper,
  RefreshCw,
  Save,
  Search,
  Share2,
  Sparkles,
  Square,
  Star,
  Trash2
} from "lucide-react";

type Combo = "A+B" | "A+C" | "B+D";
type Source = "all" | "news" | "social";
type ModelProvider = "gemini" | "qwen" | "openai";
type KeywordSection = "A" | "B" | "C" | "D";

type NewsResult = {
  id: string;
  title: string;
  titleZh: string;
  summaryZh: string;
  date: string;
  source: string;
  url: string;
  sourceUrl?: string;
  combo: Combo;
  matchedKeywords: string[];
  rawSnippet: string;
  sourceType: "news" | "social";
  translationStatus: "translated" | "missing_key" | "failed";
};

type FavoriteItem = NewsResult & {
  savedAt: string;
};

type ArticleDetail = {
  title: string;
  url: string;
  source: string;
  translationStatus: "translated" | "missing_key" | "failed";
  englishText: string;
  chineseText: string;
};

type UsedPair = {
  left: string;
  right: string;
};

type NoResultNotice = {
  pairs: UsedPair[];
  attempt: number;
};

type KeywordTexts = Record<KeywordSection, string>;

const AUTO_ADVANCE_LIMIT = 20;

const combos: Array<{ id: Combo; label: string; hint: string }> = [
  { id: "A+B", label: "A+B", hint: "AI 公司/模型 x 广告营销公司" },
  { id: "A+C", label: "A+C", hint: "AI 公司/模型 x 营销行业词" },
  { id: "B+D", label: "B+D", hint: "广告营销公司 x 新技术方向" }
];

const sourceOptions: Array<{ id: Source; label: string; icon: typeof Search }> = [
  { id: "all", label: "全部", icon: Search },
  { id: "news", label: "主流媒体", icon: Newspaper },
  { id: "social", label: "X / Facebook", icon: Share2 }
];

const modelOptions: Array<{ id: ModelProvider; label: string }> = [
  { id: "gemini", label: "Gemini" },
  { id: "qwen", label: "阿里千问" },
  { id: "openai", label: "OpenAI" }
];

const keywordSections: Array<{ id: KeywordSection; title: string; description: string }> = [
  { id: "A", title: "A 类关键词", description: "AI 公司、基础模型与 AI 应用层" },
  { id: "B", title: "B 类关键词", description: "广告、营销、媒体、平台、AdTech/MarTech 公司" },
  { id: "C", title: "C 类关键词", description: "广告与营销行业关键词" },
  { id: "D", title: "D 类关键词", description: "新兴技术方向" }
];

function highlight(text: string, keywords: string[]) {
  if (!keywords.length) {
    return text;
  }

  const escaped = keywords.map((keyword) => keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const pattern = new RegExp(`(${escaped.join("|")})`, "gi");
  return text.split(pattern).map((part, index) =>
    keywords.some((keyword) => keyword.toLowerCase() === part.toLowerCase()) ? (
      <mark key={`${part}-${index}`}>{part}</mark>
    ) : (
      part
    )
  );
}

function dateLabel(value: string) {
  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(value));
}

function textToLines(value: string) {
  return value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function keywordCount(value: string) {
  return textToLines(value).length;
}

export function NewsMonitor() {
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchAbortRef = useRef<AbortController | null>(null);
  const [combo, setCombo] = useState<Combo>("A+B");
  const [source, setSource] = useState<Source>("all");
  const [modelProvider, setModelProvider] = useState<ModelProvider>("gemini");
  const [pairLimit, setPairLimit] = useState(8);
  const [results, setResults] = useState<NewsResult[]>([]);
  const [usedPairs, setUsedPairs] = useState<UsedPair[]>([]);
  const [favorites, setFavorites] = useState<FavoriteItem[]>([]);
  const [isFavoritesOpen, setIsFavoritesOpen] = useState(false);
  const [selected, setSelected] = useState<NewsResult | null>(null);
  const [detail, setDetail] = useState<ArticleDetail | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [isLoadingArticle, setIsLoadingArticle] = useState(false);
  const [error, setError] = useState("");
  const [lastRun, setLastRun] = useState("");
  const [noResultNotice, setNoResultNotice] = useState<NoResultNotice | null>(null);
  const [keywordFilePath, setKeywordFilePath] = useState("");
  const [keywordTexts, setKeywordTexts] = useState<KeywordTexts>({ A: "", B: "", C: "", D: "" });
  const [isLoadingKeywords, setIsLoadingKeywords] = useState(false);
  const [isSavingKeywords, setIsSavingKeywords] = useState(false);
  const [keywordMessage, setKeywordMessage] = useState("");

  const stats = useMemo(() => {
    const news = results.filter((item) => item.sourceType === "news").length;
    const social = results.length - news;
    return { news, social };
  }, [results]);
  const favoriteIds = useMemo(() => new Set(favorites.map((item) => item.id)), [favorites]);

  useEffect(() => {
    void loadKeywords();
    return () => {
      clearPendingAutoSearch();
      searchAbortRef.current?.abort();
    };
  }, []);

  function clearPendingAutoSearch() {
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
  }

  function stopSearch() {
    clearPendingAutoSearch();
    searchAbortRef.current?.abort();
    searchAbortRef.current = null;
    setIsSearching(false);
    setNoResultNotice(null);
    setError("已停止搜索。");
  }

  async function loadKeywords() {
    setIsLoadingKeywords(true);
    setKeywordMessage("");

    try {
      const response = await fetch("/api/news/keywords");
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "读取关键词失败");
      }

      setKeywordFilePath(data.filePath || "");
      setKeywordTexts({
        A: (data.keywords?.A || []).join("\n"),
        B: (data.keywords?.B || []).join("\n"),
        C: (data.keywords?.C || []).join("\n"),
        D: (data.keywords?.D || []).join("\n")
      });
    } catch (keywordError) {
      setKeywordMessage(keywordError instanceof Error ? keywordError.message : "读取关键词失败");
    } finally {
      setIsLoadingKeywords(false);
    }
  }

  async function saveKeywords() {
    setIsSavingKeywords(true);
    setKeywordMessage("");

    try {
      const response = await fetch("/api/news/keywords", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          keywords: {
            A: textToLines(keywordTexts.A),
            B: textToLines(keywordTexts.B),
            C: textToLines(keywordTexts.C),
            D: textToLines(keywordTexts.D)
          }
        })
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "保存关键词失败");
      }

      setKeywordFilePath(data.filePath || keywordFilePath);
      setKeywordTexts({
        A: (data.keywords?.A || []).join("\n"),
        B: (data.keywords?.B || []).join("\n"),
        C: (data.keywords?.C || []).join("\n"),
        D: (data.keywords?.D || []).join("\n")
      });
      setKeywordMessage("关键词已保存，下一次搜索会使用新配置。");
    } catch (keywordError) {
      setKeywordMessage(keywordError instanceof Error ? keywordError.message : "保存关键词失败");
    } finally {
      setIsSavingKeywords(false);
    }
  }

  async function loadFavorites() {
    const response = await fetch("/api/news/favorites");
    const data = await response.json();
    setFavorites(data.favorites || []);
  }

  async function toggleFavorites() {
    if (!isFavoritesOpen) {
      await loadFavorites();
    }
    setIsFavoritesOpen((value) => !value);
  }

  async function addToFavorites(item: NewsResult) {
    const response = await fetch("/api/news/favorites", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ item })
    });
    const data = await response.json();
    setFavorites(data.favorites || []);
  }

  async function deleteFavorite(id: string) {
    const response = await fetch("/api/news/favorites", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id })
    });
    const data = await response.json();
    setFavorites(data.favorites || []);
  }

  async function clearFavorites() {
    const response = await fetch("/api/news/favorites", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({})
    });
    const data = await response.json();
    setFavorites(data.favorites || []);
  }

  async function runSearch(options: { autoAttempt?: number } = {}) {
    const autoAttempt = options.autoAttempt || 0;
    clearPendingAutoSearch();
    searchAbortRef.current?.abort();
    const controller = new AbortController();
    searchAbortRef.current = controller;
    setIsSearching(true);
    setError("");
    setDetail(null);
    setSelected(null);
    setUsedPairs([]);
    if (!autoAttempt) {
      setNoResultNotice(null);
    }

    try {
      const response = await fetch("/api/news/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ combo, source, pairLimit, modelProvider }),
        signal: controller.signal
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "搜索失败");
      }

      const nextResults = data.results || [];
      const nextPairs = data.usedPairs || [];
      setResults(nextResults);
      setUsedPairs(nextPairs);
      setLastRun(data.generatedAt);

      if (nextResults.length === 0 && nextPairs.length > 0) {
        const nextAttempt = autoAttempt + 1;
        setNoResultNotice({ pairs: nextPairs, attempt: nextAttempt });
        if (nextAttempt < AUTO_ADVANCE_LIMIT) {
          retryTimerRef.current = setTimeout(() => {
            void runSearch({ autoAttempt: nextAttempt });
          }, 2000);
        } else {
          setError(`已连续自动搜索 ${AUTO_ADVANCE_LIMIT} 批仍无结果，已暂停自动续搜。可以调整关键词、搜索范围或组合扫描量后再试。`);
        }
      } else {
        setNoResultNotice(null);
      }
    } catch (searchError) {
      if (searchError instanceof DOMException && searchError.name === "AbortError") {
        return;
      }
      setError(searchError instanceof Error ? searchError.message : "搜索失败");
    } finally {
      if (searchAbortRef.current === controller) {
        searchAbortRef.current = null;
        setIsSearching(false);
      }
    }
  }

  async function openDetail(item: NewsResult) {
    setSelected(item);
    setDetail(null);
    setIsLoadingArticle(true);
    setError("");

    try {
      const response = await fetch("/api/news/article", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: item.url,
          title: item.title,
          sourceUrl: item.sourceUrl,
          source: item.source,
          modelProvider
        })
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "正文抓取失败");
      }

      setDetail(data);
    } catch (articleError) {
      setError(articleError instanceof Error ? articleError.message : "正文抓取失败");
    } finally {
      setIsLoadingArticle(false);
    }
  }

  return (
    <main className="monitor-shell">
      <header className="monitor-header">
        <div>
          <p className="eyebrow">AI / Marketing Intelligence</p>
          <h1>海外新闻与社媒关键词监测</h1>
          <p className="header-copy">
            按 A+B、A+C、B+D 组合检索过去 3 天公开内容，聚合主流媒体、X 和 Facebook 的可访问结果。
          </p>
        </div>
        <div className="header-actions">
          <button className="button primary" onClick={() => runSearch()} disabled={isSearching}>
            {isSearching ? <Loader2 className="spin" size={18} /> : <RefreshCw size={18} />}
            {isSearching ? "搜索中" : "开始搜索"}
          </button>
          <button className="button secondary" onClick={stopSearch} disabled={!isSearching}>
            <Square size={16} />
            停止
          </button>
        </div>
      </header>

      <section className="control-band">
        <div>
          <span className="control-label">关键词组合</span>
          <div className="combo-grid">
            {combos.map((item) => (
              <button className={combo === item.id ? "combo-option active" : "combo-option"} key={item.id} onClick={() => setCombo(item.id)}>
                <strong>{item.label}</strong>
                <span>{item.hint}</span>
              </button>
            ))}
          </div>
        </div>

        <div>
          <span className="control-label">搜索范围</span>
          <div className="segmented">
            {sourceOptions.map((item) => {
              const Icon = item.icon;
              return (
                <button className={source === item.id ? "active" : ""} key={item.id} onClick={() => setSource(item.id)}>
                  <Icon size={16} />
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <span className="control-label">翻译模型</span>
          <div className="segmented">
            {modelOptions.map((item) => (
              <button className={modelProvider === item.id ? "active" : ""} key={item.id} onClick={() => setModelProvider(item.id)}>
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <label className="range-control">
          <span className="control-label">组合扫描量</span>
          <input min={4} max={40} step={4} type="range" value={pairLimit} onChange={(event) => setPairLimit(Number(event.target.value))} />
          <strong>{pairLimit} 组</strong>
        </label>
      </section>

      <section className="keyword-editor">
        <div className="keyword-editor-head">
          <div>
            <h2>编辑关键词</h2>
            <p>{keywordFilePath ? `当前文件：${keywordFilePath}` : "读取 search.md 后可编辑 A-D 类关键词。"}</p>
          </div>
          <div>
            <button className="button secondary" onClick={loadKeywords} disabled={isLoadingKeywords || isSavingKeywords}>
              {isLoadingKeywords ? <Loader2 className="spin" size={16} /> : <RefreshCw size={16} />}
              重新读取
            </button>
            <button className="button primary" onClick={saveKeywords} disabled={isLoadingKeywords || isSavingKeywords}>
              {isSavingKeywords ? <Loader2 className="spin" size={16} /> : <Save size={16} />}
              保存关键词
            </button>
          </div>
        </div>
        <div className="keyword-editor-grid">
          {keywordSections.map((section) => (
            <label className="keyword-card" key={section.id}>
              <span>
                <strong>{section.title}</strong>
                <small>
                  {section.description}，共 {keywordCount(keywordTexts[section.id])} 个
                </small>
              </span>
              <textarea
                value={keywordTexts[section.id]}
                onChange={(event) => setKeywordTexts((current) => ({ ...current, [section.id]: event.target.value }))}
                spellCheck={false}
              />
            </label>
          ))}
        </div>
        {keywordMessage ? <p className={keywordMessage.includes("已保存") ? "success-text" : "error-text"}>{keywordMessage}</p> : null}
      </section>

      <section className="status-strip">
        <span>
          <CalendarDays size={16} />
          时间范围：过去 3 天
        </span>
        <span>
          <Newspaper size={16} />
          主流媒体 {stats.news}
        </span>
        <span>
          <Share2 size={16} />
          社媒 {stats.social}
        </span>
        {lastRun ? <span>最近执行：{dateLabel(lastRun)}</span> : null}
      </section>

      {usedPairs.length ? (
        <section className="used-pairs">
          <div>
            <strong>本次搜索关键词组合</strong>
            <span>已记录到临时状态文件，24 小时内会自动跳过这些组合。</span>
          </div>
          <div className="used-pair-list">
            {usedPairs.map((pair) => (
              <mark key={`${pair.left}-${pair.right}`}>
                {pair.left} + {pair.right}
              </mark>
            ))}
          </div>
        </section>
      ) : null}

      {noResultNotice ? (
        <section className="no-result-notice">
          <div>
            <strong>本批关键词无结果</strong>
            <span>{noResultNotice.attempt < AUTO_ADVANCE_LIMIT ? "2 秒后自动搜索下一批关键词组合。" : "已暂停自动续搜。"}</span>
          </div>
          <div className="used-pair-list">
            {noResultNotice.pairs.map((pair) => (
              <mark key={`${pair.left}-${pair.right}`}>
                {pair.left} + {pair.right}
              </mark>
            ))}
          </div>
        </section>
      ) : null}

      {error ? <p className="error-text">{error}</p> : null}

      <section className="monitor-grid">
        <div className="results-pane">
          {isSearching ? (
            <div className="empty-monitor">
              <Loader2 className="spin" size={28} />
              <h2>正在搜索公开新闻与社媒线索</h2>
              <p>通常需要 10 到 30 秒；社媒公开搜索可能因访问限制被自动跳过。</p>
            </div>
          ) : results.length ? (
            results.map((item) => (
              <article className={selected?.id === item.id ? "result-row selected" : "result-row"} key={item.id} onClick={() => openDetail(item)}>
                <div className="result-meta">
                  <span>{item.sourceType === "news" ? "News" : "Social"}</span>
                  <time>{dateLabel(item.date)}</time>
                  <span>{item.source}</span>
                </div>
                <h2>{highlight(item.title, item.matchedKeywords)}</h2>
                <p className="zh-title">{item.titleZh}</p>
                <p>{item.summaryZh}</p>
                <div className="keyword-list">
                  {item.matchedKeywords.map((keyword) => (
                    <mark key={keyword}>{keyword}</mark>
                  ))}
                </div>
                <div className="result-actions" onClick={(event) => event.stopPropagation()}>
                  <a className="button secondary" href={item.url} target="_blank" rel="noreferrer">
                    <ExternalLink size={16} />
                    打开原文
                  </a>
                  <button className="button secondary" onClick={() => addToFavorites(item)} disabled={favoriteIds.has(item.id)}>
                    <Star size={16} />
                    {favoriteIds.has(item.id) ? "已收藏" : "添加到收藏夹"}
                  </button>
                </div>
              </article>
            ))
          ) : (
            <div className="empty-monitor">
              <Sparkles size={28} />
              <h2>{lastRun ? "本次没有找到命中结果" : "选择组合后执行搜索"}</h2>
              <p>
                {lastRun
                  ? "可以切换组合、搜索范围，或提高组合扫描量后再试。"
                  : "结果会显示原始标题、日期、出处、命中关键词、中文标题和 100 字内中文摘要。"}
              </p>
            </div>
          )}
        </div>

        <aside className="detail-pane">
          {selected ? (
            <>
              <div className="detail-head">
                <FileText size={20} />
                <div>
                  <h2>{selected.title}</h2>
                  <a href={selected.url} target="_blank" rel="noreferrer">
                    打开原文 <ExternalLink size={14} />
                  </a>
                </div>
              </div>

              {isLoadingArticle ? (
                <div className="loading-block">
                  <Loader2 className="spin" size={24} />
                  正在抓取正文
                </div>
              ) : detail ? (
                <div className="bilingual">
                  <section>
                    <h3>English Original</h3>
                    <p>{detail.englishText}</p>
                  </section>
                  <section>
                    <h3>中文对照</h3>
                    <p>{detail.chineseText}</p>
                  </section>
                </div>
              ) : (
                <p className="muted">点击左侧信息后展示可抓取的中英文对照正文。</p>
              )}
            </>
          ) : (
            <div className="empty-detail">
              <FileText size={28} />
              <h2>正文详情</h2>
              <p>选择一条命中信息，右侧会展示可抓取的全文和中文对照。</p>
            </div>
          )}
        </aside>
      </section>

      <section className="favorites-entry">
        <button className="button secondary" onClick={toggleFavorites}>
          <Star size={18} />
          {isFavoritesOpen ? "收起收藏夹" : "查看收藏夹"}
        </button>
      </section>

      {isFavoritesOpen ? (
        <section className="favorites-panel">
          <div className="favorites-head">
            <div>
              <h2>收藏夹</h2>
              <p>{favorites.length ? `共 ${favorites.length} 条收藏内容` : "还没有收藏内容"}</p>
            </div>
            <div>
              <button className="button secondary" onClick={clearFavorites} disabled={!favorites.length}>
                <Trash2 size={16} />
                批量删除
              </button>
            </div>
          </div>
          <div className="favorites-list">
            {favorites.map((item) => (
              <article className="favorite-row" key={item.id}>
                <div>
                  <div className="result-meta">
                    <span>{item.sourceType === "news" ? "News" : "Social"}</span>
                    <time>{dateLabel(item.date)}</time>
                    <span>{item.source}</span>
                  </div>
                  <h3>{item.title}</h3>
                  <p>{item.titleZh}</p>
                </div>
                <div className="favorite-actions">
                  <a className="button secondary" href={item.url} target="_blank" rel="noreferrer">
                    <ExternalLink size={16} />
                    打开原文
                  </a>
                  <button className="button secondary" onClick={() => deleteFavorite(item.id)}>
                    <Trash2 size={16} />
                    删除
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>
      ) : null}
    </main>
  );
}
