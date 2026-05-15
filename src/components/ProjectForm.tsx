"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Save } from "lucide-react";
import type { StoryProject } from "@/types/story";

interface ProjectFormProps {
  project?: StoryProject;
  onSaved?: (project: StoryProject) => void;
}

export function ProjectForm({ project, onSaved }: ProjectFormProps) {
  const router = useRouter();
  const [theme, setTheme] = useState(project?.theme ?? "");
  const [yearStart, setYearStart] = useState(project?.year_start ?? new Date().getFullYear());
  const [yearEnd, setYearEnd] = useState(project?.year_end ?? new Date().getFullYear());
  const [overview, setOverview] = useState(project?.overview_user ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    const response = await fetch(project ? `/api/projects/${project.id}` : "/api/projects", {
      method: project ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        theme,
        year_start: yearStart,
        year_end: yearEnd,
        overview_user: overview
      })
    });
    const data = await response.json();
    setSaving(false);
    if (!response.ok) {
      setError("保存失败，请检查主题、年份和概览长度。");
      return;
    }
    if (onSaved) onSaved(data.project);
    router.push(`/projects/${data.project.id}`);
    router.refresh();
  }

  return (
    <form className="form-panel" onSubmit={submit}>
      <label>
        <span>主题</span>
        <input maxLength={60} required value={theme} onChange={(event) => setTheme(event.target.value)} placeholder="例如：我和女儿的高中三年" />
      </label>

      <div className="two-col">
        <label>
          <span>开始年份</span>
          <input type="number" min={1900} max={2100} required value={yearStart} onChange={(event) => setYearStart(Number(event.target.value))} />
        </label>
        <label>
          <span>结束年份</span>
          <input type="number" min={1900} max={2100} required value={yearEnd} onChange={(event) => setYearEnd(Number(event.target.value))} />
        </label>
      </div>

      <label>
        <span>手写概览</span>
        <textarea maxLength={400} value={overview} onChange={(event) => setOverview(event.target.value)} placeholder="可留空，之后由 AI 建议一个版本。" />
      </label>

      {error ? <p className="error-text">{error}</p> : null}
      <button className="button primary" disabled={saving}>
        <Save size={17} />
        {saving ? "保存中" : "保存"}
      </button>
    </form>
  );
}
