export const schemaSql = `
CREATE TABLE IF NOT EXISTS story_projects (
  id TEXT PRIMARY KEY,
  theme TEXT NOT NULL CHECK (length(theme) <= 60),
  year_start INTEGER NOT NULL,
  year_end INTEGER NOT NULL,
  overview_user TEXT,
  overview_ai TEXT,
  status TEXT NOT NULL DEFAULT 'open',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS story_inputs (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  input_type TEXT NOT NULL CHECK (input_type IN ('text', 'image')),
  raw_text TEXT,
  file_url TEXT,
  ai_processed_text TEXT,
  ai_tags TEXT NOT NULL DEFAULT '[]',
  user_note TEXT,
  processing_status TEXT NOT NULL DEFAULT 'pending',
  included_in_latest_story INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (project_id) REFERENCES story_projects(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS story_pages (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  version_number INTEGER NOT NULL,
  title TEXT NOT NULL,
  content_json TEXT NOT NULL,
  content_markdown TEXT NOT NULL,
  generated_by_ai INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (project_id) REFERENCES story_projects(id) ON DELETE CASCADE,
  UNIQUE(project_id, version_number)
);

CREATE TABLE IF NOT EXISTS story_timeline_items (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  related_input_ids TEXT NOT NULL DEFAULT '[]',
  date_label TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (project_id) REFERENCES story_projects(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS media_assets (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  input_id TEXT NOT NULL,
  file_type TEXT NOT NULL,
  file_url TEXT NOT NULL,
  thumbnail_url TEXT,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  FOREIGN KEY (project_id) REFERENCES story_projects(id) ON DELETE CASCADE,
  FOREIGN KEY (input_id) REFERENCES story_inputs(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_story_inputs_project ON story_inputs(project_id);
CREATE INDEX IF NOT EXISTS idx_story_pages_project ON story_pages(project_id, version_number DESC);
CREATE INDEX IF NOT EXISTS idx_timeline_project ON story_timeline_items(project_id);
CREATE INDEX IF NOT EXISTS idx_media_project ON media_assets(project_id);
`;
