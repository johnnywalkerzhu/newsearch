import { NextResponse } from "next/server";
import { regenerateProjectStory } from "@/lib/services/storyService";

interface Params {
  params: Promise<{ id: string }>;
}

export async function POST(_request: Request, { params }: Params) {
  const { id } = await params;
  const page = await regenerateProjectStory(id);
  return NextResponse.json({ page }, { status: 201 });
}
