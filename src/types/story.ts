export type ProjectStatus = "open" | "closed";
export type InputType = "text" | "image";
export type ProcessingStatus = "pending" | "processing" | "completed" | "failed";

export interface StoryProject {
  id: string;
  theme: string;
  year_start: number;
  year_end: number;
  overview_user: string | null;
  overview_ai: string | null;
  status: ProjectStatus;
  created_at: string;
  updated_at: string;
}

export interface StoryInput {
  id: string;
  project_id: string;
  input_type: InputType;
  raw_text: string | null;
  file_url: string | null;
  ai_processed_text: string | null;
  ai_tags: string[];
  user_note: string | null;
  processing_status: ProcessingStatus;
  included_in_latest_story: boolean;
  created_at: string;
  updated_at: string;
}

export interface StoryPageContent {
  sections: Array<{
    title: string;
    paragraphs: Array<{
      text: string;
      source_input_ids: string[];
    }>;
    media_input_ids?: string[];
  }>;
  highlights: string[];
}

export interface StoryPage {
  id: string;
  project_id: string;
  version_number: number;
  title: string;
  content_json: StoryPageContent;
  content_markdown: string;
  generated_by_ai: boolean;
  created_at: string;
  updated_at: string;
}

export interface TimelineItem {
  id: string;
  project_id: string;
  related_input_ids: string[];
  date_label: string;
  title: string;
  description: string;
  created_at: string;
}

export interface MediaAsset {
  id: string;
  project_id: string;
  input_id: string;
  file_type: InputType;
  file_url: string;
  thumbnail_url: string | null;
  metadata_json: Record<string, unknown>;
  created_at: string;
}
