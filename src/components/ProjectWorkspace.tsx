"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowLeft, FileText, ImageIcon, RefreshCw, Save, Upload } from "lucide-react";
import { ProjectForm } from "@/components/ProjectForm";
import type { MediaAsset, StoryInput, StoryPage, StoryProject, TimelineItem } from "@/types/story";

interface ProjectBundle {
  project: StoryProject;
  inputs: StoryInput[];
  pages: StoryPage[];
  latestPage: StoryPage | null;
  timeline: TimelineItem[];
  media: MediaAsset[];
}

type MvpInputType = "text" | "image";

export function ProjectWorkspace({ initialBundle }: { initialBundle: ProjectBundle }) {
  const [bundle, setBundle] = useState(initialBundle);
  const [tab, setTab] = useState<"input" | "browse">("input");
  const [editingProject, setEditingProject] = useState(false);

  async function refresh() {
    const response = await fetch(`/api/projects/${bundle.project.id}`);
    setBundle(await response.json());
  }

  const overview = bundle.project.overview_user || bundle.project.overview_ai || "Add text or images to generate a project overview.";
  const years = bundle.project.year_start === bundle.project.year_end ? bundle.project.year_start : `${bundle.project.year_start}-${bundle.project.year_end}`;

  return (
    <main className="shell">
      <Link className="ghost-link" href="/">
        <ArrowLeft size={16} />
        Back to projects
      </Link>

      <header className="project-hero">
        <div>
          <p className="eyebrow">Story Project</p>
          <h1>{bundle.project.theme}</h1>
          <p>
            {years} · {bundle.project.status}
          </p>
        </div>
        <button className="button secondary" onClick={() => setEditingProject((value) => !value)}>
          Edit project
        </button>
      </header>

      {editingProject ? (
        <ProjectForm
          project={bundle.project}
          onSaved={(project) => {
            setBundle((current) => ({ ...current, project }));
            setEditingProject(false);
          }}
        />
      ) : null}

      <section className="overview-band">
        <span>Overview</span>
        <p>{overview}</p>
      </section>

      <nav className="tabs" aria-label="Story project modes">
        <button className={tab === "input" ? "active" : ""} onClick={() => setTab("input")}>
          Input Mode
        </button>
        <button className={tab === "browse" ? "active" : ""} onClick={() => setTab("browse")}>
          Browse Mode
        </button>
      </nav>

      {tab === "input" ? <InputMode projectId={bundle.project.id} inputs={bundle.inputs} onChanged={refresh} /> : <BrowseMode bundle={bundle} onChanged={refresh} />}
    </main>
  );
}

function InputMode({ projectId, inputs, onChanged }: { projectId: string; inputs: StoryInput[]; onChanged: () => Promise<void> }) {
  const [type, setType] = useState<MvpInputType>("text");
  const [text, setText] = useState("");
  const [note, setNote] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  const typeMeta = {
    text: { label: "Text", icon: FileText, accept: "" },
    image: { label: "Image", icon: ImageIcon, accept: "image/*" }
  };

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    const formData = new FormData();
    formData.set("input_type", type);
    formData.set("raw_text", text);
    formData.set("user_note", note);
    if (file) formData.set("file", file);
    const response = await fetch(`/api/projects/${projectId}/inputs`, { method: "POST", body: formData });
    if (response.ok) {
      setText("");
      setNote("");
      setFile(null);
      await onChanged();
    }
    setSaving(false);
  }

  return (
    <section className="workspace-grid">
      <form className="input-panel" onSubmit={submit}>
        <div className="segmented">
          {Object.entries(typeMeta).map(([key, meta]) => {
            const Icon = meta.icon;
            return (
              <button
                type="button"
                className={type === key ? "active" : ""}
                key={key}
                onClick={() => {
                  setType(key as MvpInputType);
                  setFile(null);
                }}
              >
                <Icon size={16} />
                {meta.label}
              </button>
            );
          })}
        </div>

        {type === "text" ? (
          <textarea className="memory-input" required value={text} onChange={(event) => setText(event.target.value)} placeholder="Write a memory, note, reflection, or fragment." />
        ) : (
          <label className="upload-zone">
            <Upload size={22} />
            <span>{file ? file.name : "Upload an image"}</span>
            <input required type="file" accept={typeMeta.image.accept} onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
          </label>
        )}

        <input value={note} onChange={(event) => setNote(event.target.value)} placeholder="Optional note, such as people, place, or feeling" />
        <button className="button primary" disabled={saving}>
          {saving ? "Processing" : "Save and create new version"}
        </button>
      </form>

      <SourceList inputs={inputs} />
    </section>
  );
}

function BrowseMode({ bundle, onChanged }: { bundle: ProjectBundle; onChanged: () => Promise<void> }) {
  const [selectedVersion, setSelectedVersion] = useState(bundle.latestPage?.id ?? "");
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [regenerating, setRegenerating] = useState(false);

  const page = useMemo(() => bundle.pages.find((item) => item.id === selectedVersion) ?? bundle.latestPage, [bundle, selectedVersion]);
  const [draft, setDraft] = useState(page?.content_markdown ?? "");

  async function regenerate() {
    setRegenerating(true);
    const response = await fetch(`/api/projects/${bundle.project.id}/regenerate`, { method: "POST" });
    const data = await response.json();
    if (data.page) {
      setSelectedVersion(data.page.id);
      setDraft(data.page.content_markdown);
    }
    setRegenerating(false);
    await onChanged();
  }

  async function saveEdit() {
    if (!page) return;
    setSaving(true);
    await fetch(`/api/story-pages/${page.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content_markdown: draft })
    });
    setSaving(false);
    setEditing(false);
    await onChanged();
  }

  return (
    <section className="browse-layout">
      <div className="story-column">
        <div className="story-toolbar">
          <select
            value={page?.id ?? ""}
            onChange={(event) => {
              setSelectedVersion(event.target.value);
              const nextPage = bundle.pages.find((item) => item.id === event.target.value);
              setDraft(nextPage?.content_markdown ?? "");
            }}
          >
            {bundle.pages.map((item) => (
              <option value={item.id} key={item.id}>
                Version {item.version_number}
              </option>
            ))}
          </select>
          <button className="icon-button" onClick={regenerate} title="Regenerate story page">
            <RefreshCw size={17} className={regenerating ? "spin" : ""} />
          </button>
          <button
            className="button secondary"
            onClick={() => {
              setDraft(page?.content_markdown ?? "");
              setEditing((value) => !value);
            }}
          >
            Edit
          </button>
        </div>

        {editing ? (
          <div className="editor-panel">
            <textarea value={draft} onChange={(event) => setDraft(event.target.value)} />
            <button className="button primary" onClick={saveEdit} disabled={saving}>
              <Save size={16} />
              {saving ? "Saving" : "Save edit"}
            </button>
          </div>
        ) : (
          <article className="story-page">{renderMarkdown(page?.content_markdown || "No story page yet. Add the first text note or image to generate one.")}</article>
        )}
      </div>

      <aside className="side-column">
        <Timeline items={bundle.timeline} />
        <MediaGallery media={bundle.media} />
        <SourceList inputs={bundle.inputs} compact />
      </aside>
    </section>
  );
}

function renderMarkdown(markdown: string) {
  return markdown.split("\n").map((line, index) => {
    if (line.startsWith("# ")) return <h1 key={index}>{line.slice(2)}</h1>;
    if (line.startsWith("## ")) return <h2 key={index}>{line.slice(3)}</h2>;
    if (!line.trim()) return <br key={index} />;
    return <p key={index}>{line}</p>;
  });
}

function Timeline({ items }: { items: TimelineItem[] }) {
  return (
    <section className="panel">
      <h2>Timeline</h2>
      <div className="timeline">
        {items.map((item) => (
          <div key={item.id}>
            <time>{item.date_label}</time>
            <strong>{item.title}</strong>
            <p>{item.description}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function MediaGallery({ media }: { media: MediaAsset[] }) {
  return (
    <section className="panel">
      <h2>Images</h2>
      <div className="media-grid">
        {media.map((asset) => (
          <a href={asset.file_url} target="_blank" key={asset.id}>
            <img src={asset.file_url} alt="" />
          </a>
        ))}
        {media.length === 0 ? <p className="muted">No images yet.</p> : null}
      </div>
    </section>
  );
}

function SourceList({ inputs, compact = false }: { inputs: StoryInput[]; compact?: boolean }) {
  return (
    <section className={compact ? "panel source-list compact" : "panel source-list"}>
      <h2>Sources</h2>
      {inputs.map((input) => (
        <article key={input.id} className="source-item">
          <div>
            <span className="type-pill">{input.input_type}</span>
            <span className="status-dot">{input.processing_status}</span>
          </div>
          <p>{input.input_type === "text" ? input.raw_text || input.ai_processed_text : input.ai_processed_text || input.file_url}</p>
          <small>{new Date(input.created_at).toLocaleString("zh-CN")}</small>
        </article>
      ))}
      {inputs.length === 0 ? <p className="muted">No sources yet.</p> : null}
    </section>
  );
}
