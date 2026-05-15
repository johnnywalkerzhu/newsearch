import { NextResponse } from "next/server";
import { KeywordCombo } from "@/lib/news/keywords";
import { runSearch, SearchSource } from "@/lib/news/search";
import { ModelProvider } from "@/lib/news/llm";

export const runtime = "nodejs";

const combos: KeywordCombo[] = ["A+B", "A+C", "B+D"];
const sources: SearchSource[] = ["all", "news", "social"];
const modelProviders: ModelProvider[] = ["gemini", "qwen", "openai"];

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      combo?: KeywordCombo;
      source?: SearchSource;
      pairLimit?: number;
      modelProvider?: ModelProvider;
    };

    const combo = combos.includes(body.combo as KeywordCombo) ? (body.combo as KeywordCombo) : "A+B";
    const source = sources.includes(body.source as SearchSource) ? (body.source as SearchSource) : "all";
    const modelProvider = modelProviders.includes(body.modelProvider as ModelProvider) ? (body.modelProvider as ModelProvider) : "gemini";
    const pairLimit = Math.min(Math.max(Number(body.pairLimit || 8), 4), 40);
    const searchRun = await runSearch({ combo, source, pairLimit, modelProvider });

    return NextResponse.json({
      generatedAt: new Date().toISOString(),
      timeRangeDays: 3,
      combo,
      source,
      modelProvider,
      usedPairs: searchRun.usedPairs,
      results: searchRun.results
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Search failed"
      },
      { status: 500 }
    );
  }
}
