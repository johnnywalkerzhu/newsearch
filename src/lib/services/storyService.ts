import { aiService } from "@/lib/ai";
import { inputRepo, mediaRepo, pageRepo, projectRepo, timelineRepo } from "@/lib/repositories";
import { saveUpload } from "@/lib/storage/localStorage";
import type { InputType } from "@/types/story";

export async function createProcessedInput(params: {
  projectId: string;
  type: InputType;
  rawText?: string | null;
  file?: File | null;
  userNote?: string | null;
}) {
  let fileUrl: string | null = null;
  if (params.file) {
    fileUrl = await saveUpload(params.projectId, params.type, params.file);
  }

  const sourceValue = params.type === "text" ? params.rawText || "" : fileUrl || "";
  const processed = await aiService.processInput(params.type, sourceValue);
  const input = inputRepo.create({
    project_id: params.projectId,
    input_type: params.type,
    raw_text: params.type === "text" ? params.rawText || "" : null,
    file_url: fileUrl,
    ai_processed_text: processed.processedText,
    ai_tags: processed.tags,
    user_note: params.userNote,
    processing_status: "completed"
  });

  if (fileUrl) {
    mediaRepo.create({
      project_id: params.projectId,
      input_id: input.id,
      file_type: params.type,
      file_url: fileUrl,
      metadata_json: { originalName: params.file?.name, size: params.file?.size }
    });
  }

  await regenerateProjectStory(params.projectId);
  return input;
}

export async function regenerateProjectStory(projectId: string) {
  const project = projectRepo.get(projectId);
  if (!project) throw new Error("Project not found");

  const inputs = inputRepo.listCompleted(projectId).reverse();
  const generated = await aiService.generateStoryPage(project, inputs);

  if (!project.overview_user) {
    projectRepo.setAiOverview(projectId, generated.overview);
  } else {
    projectRepo.setAiOverview(projectId, generated.overview);
  }

  timelineRepo.replace(projectId, generated.timeline);
  const page = pageRepo.create({
    project_id: projectId,
    title: generated.title,
    content_json: generated.content,
    content_markdown: generated.markdown,
    generated_by_ai: true
  });
  inputRepo.markIncluded(projectId, generated.includedInputIds);
  return page;
}

export function getProjectBundle(projectId: string) {
  const project = projectRepo.get(projectId);
  if (!project) return null;
  return {
    project,
    inputs: inputRepo.list(projectId),
    pages: pageRepo.list(projectId),
    latestPage: pageRepo.latest(projectId),
    timeline: timelineRepo.list(projectId),
    media: mediaRepo.list(projectId)
  };
}
