import { getDb, nowIso } from "@/lib/db/client";
import { createId } from "@/lib/ids";
import type { InputType, MediaAsset, StoryInput, StoryPage, StoryPageContent, StoryProject, TimelineItem } from "@/types/story";

type ProjectRow = Omit<StoryProject, "overview_user" | "overview_ai"> & {
  overview_user: string | null;
  overview_ai: string | null;
};

type InputRow = Omit<StoryInput, "ai_tags" | "included_in_latest_story"> & {
  ai_tags: string;
  included_in_latest_story: number;
};

type PageRow = Omit<StoryPage, "content_json" | "generated_by_ai"> & {
  content_json: string;
  generated_by_ai: number;
};

type TimelineRow = Omit<TimelineItem, "related_input_ids"> & {
  related_input_ids: string;
};

type MediaRow = Omit<MediaAsset, "metadata_json"> & {
  metadata_json: string;
};

function mapProject(row: ProjectRow): StoryProject {
  return { ...row };
}

function mapInput(row: InputRow): StoryInput {
  return {
    ...row,
    ai_tags: JSON.parse(row.ai_tags || "[]"),
    included_in_latest_story: Boolean(row.included_in_latest_story)
  };
}

function mapPage(row: PageRow): StoryPage {
  return {
    ...row,
    content_json: JSON.parse(row.content_json) as StoryPageContent,
    generated_by_ai: Boolean(row.generated_by_ai)
  };
}

function mapTimeline(row: TimelineRow): TimelineItem {
  return {
    ...row,
    related_input_ids: JSON.parse(row.related_input_ids || "[]")
  };
}

function mapMedia(row: MediaRow): MediaAsset {
  return {
    ...row,
    metadata_json: JSON.parse(row.metadata_json || "{}")
  };
}

export const projectRepo = {
  list(): StoryProject[] {
    const rows = getDb().prepare("SELECT * FROM story_projects ORDER BY updated_at DESC").all() as unknown as ProjectRow[];
    return rows.map(mapProject);
  },

  get(id: string): StoryProject | null {
    const row = getDb().prepare("SELECT * FROM story_projects WHERE id = ?").get(id) as ProjectRow | undefined;
    return row ? mapProject(row) : null;
  },

  create(input: { theme: string; year_start: number; year_end: number; overview_user?: string | null }): StoryProject {
    const timestamp = nowIso();
    const project: StoryProject = {
      id: createId("project"),
      theme: input.theme,
      year_start: input.year_start,
      year_end: input.year_end,
      overview_user: input.overview_user || null,
      overview_ai: null,
      status: "open",
      created_at: timestamp,
      updated_at: timestamp
    };

    getDb()
      .prepare(
        `INSERT INTO story_projects (id, theme, year_start, year_end, overview_user, overview_ai, status, created_at, updated_at)
         VALUES (@id, @theme, @year_start, @year_end, @overview_user, @overview_ai, @status, @created_at, @updated_at)`
      )
      .run(project as unknown as Record<string, string | number | null>);
    return project;
  },

  update(id: string, input: { theme: string; year_start: number; year_end: number; overview_user?: string | null }) {
    getDb()
      .prepare(
        `UPDATE story_projects
         SET theme = @theme, year_start = @year_start, year_end = @year_end, overview_user = @overview_user, updated_at = @updated_at
         WHERE id = @id`
      )
      .run({ id, ...input, overview_user: input.overview_user || null, updated_at: nowIso() });
    return this.get(id);
  },

  setAiOverview(id: string, overview_ai: string) {
    getDb().prepare("UPDATE story_projects SET overview_ai = ?, updated_at = ? WHERE id = ?").run(overview_ai, nowIso(), id);
  }
};

export const inputRepo = {
  list(projectId: string): StoryInput[] {
    const rows = getDb().prepare("SELECT * FROM story_inputs WHERE project_id = ? ORDER BY created_at DESC").all(projectId) as InputRow[];
    return rows.map(mapInput);
  },

  listCompleted(projectId: string): StoryInput[] {
    const rows = getDb()
      .prepare("SELECT * FROM story_inputs WHERE project_id = ? AND processing_status = 'completed' ORDER BY created_at ASC")
      .all(projectId) as InputRow[];
    return rows.map(mapInput);
  },

  create(input: {
    project_id: string;
    input_type: InputType;
    raw_text?: string | null;
    file_url?: string | null;
    ai_processed_text?: string | null;
    ai_tags?: string[];
    user_note?: string | null;
    processing_status?: string;
  }): StoryInput {
    const timestamp = nowIso();
    const row = {
      id: createId("input"),
      project_id: input.project_id,
      input_type: input.input_type,
      raw_text: input.raw_text ?? null,
      file_url: input.file_url ?? null,
      ai_processed_text: input.ai_processed_text ?? null,
      ai_tags: JSON.stringify(input.ai_tags ?? []),
      user_note: input.user_note ?? null,
      processing_status: input.processing_status ?? "completed",
      included_in_latest_story: 0,
      created_at: timestamp,
      updated_at: timestamp
    };
    getDb()
      .prepare(
        `INSERT INTO story_inputs
         (id, project_id, input_type, raw_text, file_url, ai_processed_text, ai_tags, user_note, processing_status, included_in_latest_story, created_at, updated_at)
         VALUES (@id, @project_id, @input_type, @raw_text, @file_url, @ai_processed_text, @ai_tags, @user_note, @processing_status, @included_in_latest_story, @created_at, @updated_at)`
      )
      .run(row);
    return mapInput(row as InputRow);
  },

  markIncluded(projectId: string, inputIds: string[]) {
    const db = getDb();
    db.exec("BEGIN");
    try {
      db.prepare("UPDATE story_inputs SET included_in_latest_story = 0 WHERE project_id = ?").run(projectId);
      const statement = db.prepare("UPDATE story_inputs SET included_in_latest_story = 1 WHERE id = ?");
      inputIds.forEach((id) => statement.run(id));
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }
};

export const pageRepo = {
  latest(projectId: string): StoryPage | null {
    const row = getDb()
      .prepare("SELECT * FROM story_pages WHERE project_id = ? ORDER BY version_number DESC LIMIT 1")
      .get(projectId) as PageRow | undefined;
    return row ? mapPage(row) : null;
  },

  list(projectId: string): StoryPage[] {
    const rows = getDb().prepare("SELECT * FROM story_pages WHERE project_id = ? ORDER BY version_number DESC").all(projectId) as PageRow[];
    return rows.map(mapPage);
  },

  create(input: {
    project_id: string;
    title: string;
    content_json: StoryPageContent;
    content_markdown: string;
    generated_by_ai?: boolean;
  }): StoryPage {
    const latestVersion = (this.latest(input.project_id)?.version_number ?? 0) + 1;
    const timestamp = nowIso();
    const row = {
      id: createId("page"),
      project_id: input.project_id,
      version_number: latestVersion,
      title: input.title,
      content_json: JSON.stringify(input.content_json),
      content_markdown: input.content_markdown,
      generated_by_ai: input.generated_by_ai === false ? 0 : 1,
      created_at: timestamp,
      updated_at: timestamp
    };
    getDb()
      .prepare(
        `INSERT INTO story_pages (id, project_id, version_number, title, content_json, content_markdown, generated_by_ai, created_at, updated_at)
         VALUES (@id, @project_id, @version_number, @title, @content_json, @content_markdown, @generated_by_ai, @created_at, @updated_at)`
      )
      .run(row);
    return mapPage(row as PageRow);
  },

  updateMarkdown(pageId: string, content_markdown: string): StoryPage | null {
    getDb().prepare("UPDATE story_pages SET content_markdown = ?, generated_by_ai = 0, updated_at = ? WHERE id = ?").run(content_markdown, nowIso(), pageId);
    const row = getDb().prepare("SELECT * FROM story_pages WHERE id = ?").get(pageId) as PageRow | undefined;
    return row ? mapPage(row) : null;
  }
};

export const timelineRepo = {
  replace(projectId: string, items: Array<Omit<TimelineItem, "id" | "project_id" | "created_at">>) {
    const db = getDb();
    const timestamp = nowIso();
    const insert = db.prepare(
      `INSERT INTO story_timeline_items (id, project_id, related_input_ids, date_label, title, description, created_at)
       VALUES (@id, @project_id, @related_input_ids, @date_label, @title, @description, @created_at)`
    );
    db.exec("BEGIN");
    try {
      db.prepare("DELETE FROM story_timeline_items WHERE project_id = ?").run(projectId);
      items.forEach((item) =>
        insert.run({
          id: createId("time"),
          project_id: projectId,
          related_input_ids: JSON.stringify(item.related_input_ids),
          date_label: item.date_label,
          title: item.title,
          description: item.description,
          created_at: timestamp
        })
      );
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  },

  list(projectId: string): TimelineItem[] {
    const rows = getDb().prepare("SELECT * FROM story_timeline_items WHERE project_id = ? ORDER BY created_at ASC").all(projectId) as TimelineRow[];
    return rows.map(mapTimeline);
  }
};

export const mediaRepo = {
  create(input: { project_id: string; input_id: string; file_type: InputType; file_url: string; thumbnail_url?: string | null; metadata_json?: Record<string, unknown> }) {
    const row = {
      id: createId("media"),
      project_id: input.project_id,
      input_id: input.input_id,
      file_type: input.file_type,
      file_url: input.file_url,
      thumbnail_url: input.thumbnail_url ?? null,
      metadata_json: JSON.stringify(input.metadata_json ?? {}),
      created_at: nowIso()
    };
    getDb()
      .prepare(
        `INSERT INTO media_assets (id, project_id, input_id, file_type, file_url, thumbnail_url, metadata_json, created_at)
         VALUES (@id, @project_id, @input_id, @file_type, @file_url, @thumbnail_url, @metadata_json, @created_at)`
      )
      .run(row);
    return mapMedia(row as MediaRow);
  },

  list(projectId: string): MediaAsset[] {
    const rows = getDb().prepare("SELECT * FROM media_assets WHERE project_id = ? ORDER BY created_at DESC").all(projectId) as MediaRow[];
    return rows.map(mapMedia);
  }
};
