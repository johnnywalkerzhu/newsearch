import { NextResponse } from "next/server";
import { inputRepo } from "@/lib/repositories";
import { createProcessedInput } from "@/lib/services/storyService";
import { inputTypeSchema } from "@/lib/validation";

interface Params {
  params: Promise<{ id: string }>;
}

export async function GET(_request: Request, { params }: Params) {
  const { id } = await params;
  return NextResponse.json({ inputs: inputRepo.list(id) });
}

export async function POST(request: Request, { params }: Params) {
  const { id } = await params;
  const formData = await request.formData();
  const typeResult = inputTypeSchema.safeParse(formData.get("input_type"));
  if (!typeResult.success) return NextResponse.json({ error: "Invalid input type" }, { status: 400 });

  const type = typeResult.data;
  const rawText = String(formData.get("raw_text") || "");
  const userNote = String(formData.get("user_note") || "");
  const fileValue = formData.get("file");
  const file = fileValue instanceof File && fileValue.size > 0 ? fileValue : null;

  if (type === "text" && !rawText.trim()) {
    return NextResponse.json({ error: "Text input is required" }, { status: 400 });
  }
  if (type !== "text" && !file) {
    return NextResponse.json({ error: "File upload is required" }, { status: 400 });
  }

  const input = await createProcessedInput({ projectId: id, type, rawText, file, userNote });
  return NextResponse.json({ input }, { status: 201 });
}
