import { NextResponse } from "next/server";
import { getKeywordFilePath, loadKeywordPool, saveKeywordPool } from "@/lib/news/keywords";

export const runtime = "nodejs";

type EditableKeywordPool = {
  A?: string[];
  B?: string[];
  C?: string[];
  D?: string[];
};

function asLines(value: unknown) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.map((item) => String(item || "").trim()).filter(Boolean);
}

export async function GET() {
  const pool = loadKeywordPool();

  return NextResponse.json({
    filePath: getKeywordFilePath(),
    keywords: {
      A: pool.A,
      B: pool.B,
      C: pool.C,
      D: pool.D
    }
  });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { keywords?: EditableKeywordPool };
    const keywords = body.keywords || {};
    const saved = saveKeywordPool({
      A: asLines(keywords.A),
      B: asLines(keywords.B),
      C: asLines(keywords.C),
      D: asLines(keywords.D)
    });

    return NextResponse.json({
      filePath: getKeywordFilePath(),
      keywords: {
        A: saved.A,
        B: saved.B,
        C: saved.C,
        D: saved.D
      }
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Save keywords failed"
      },
      { status: 500 }
    );
  }
}
