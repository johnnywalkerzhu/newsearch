import type { InputType, StoryInput, StoryPageContent, StoryProject, TimelineItem } from "@/types/story";

export interface ProcessedInputResult {
  processedText: string;
  tags: string[];
}

export interface GeneratedProjectStory {
  overview: string;
  title: string;
  content: StoryPageContent;
  markdown: string;
  timeline: Array<Omit<TimelineItem, "id" | "project_id" | "created_at">>;
  includedInputIds: string[];
}

export interface AiService {
  processTextInput(text: string): Promise<ProcessedInputResult>;
  describeImage(fileUrl: string): Promise<ProcessedInputResult>;
  processInput(type: InputType, value: string): Promise<ProcessedInputResult>;
  generateProjectOverview(project: StoryProject, inputs: StoryInput[]): Promise<string>;
  generateStoryPage(project: StoryProject, inputs: StoryInput[]): Promise<GeneratedProjectStory>;
}
