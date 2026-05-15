import { NextResponse } from "next/server";
import { pageRepo } from "@/lib/repositories";

interface Params {
  params: Promise<{ id: string }>;
}

export async function PUT(request: Request, { params }: Params) {
  const { id } = await params;
  const body = await request.json();
  const markdown = typeof body.content_markdown === "string" ? body.content_markdown : "";
  if (!markdown.trim()) return NextResponse.json({ error: "Story content is required" }, { status: 400 });
  const page = pageRepo.updateMarkdown(id, markdown);
  if (!page) return NextResponse.json({ error: "Page not found" }, { status: 404 });
  return NextResponse.json({ page });
}
