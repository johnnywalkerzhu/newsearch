import { NextResponse } from "next/server";
import { fetchArticleDetail } from "@/lib/news/search";
import { ModelProvider } from "@/lib/news/llm";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      url?: string;
      title?: string;
      sourceUrl?: string;
      source?: string;
      modelProvider?: ModelProvider;
    };
    if (!body.url) {
      return NextResponse.json({ error: "Missing url" }, { status: 400 });
    }

    const detail = await fetchArticleDetail({
      url: body.url,
      title: body.title,
      sourceUrl: body.sourceUrl,
      source: body.source,
      modelProvider: body.modelProvider
    });
    return NextResponse.json(detail);
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Article fetch failed"
      },
      { status: 500 }
    );
  }
}
