import { NextResponse } from "next/server";
import { projectRepo } from "@/lib/repositories";
import { regenerateProjectStory } from "@/lib/services/storyService";
import { projectSchema } from "@/lib/validation";

export async function GET() {
  return NextResponse.json({ projects: projectRepo.list() });
}

export async function POST(request: Request) {
  const body = await request.json();
  const parsed = projectSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const project = projectRepo.create(parsed.data);
  await regenerateProjectStory(project.id);
  return NextResponse.json({ project }, { status: 201 });
}
