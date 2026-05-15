# Life Story Archive

A private MVP app for collecting life fragments and turning them into readable, versioned story pages.

## Product Interpretation

The app is organized around Story Projects. A project is an open-ended personal story space: in the first MVP, you can add text notes and image uploads. Original inputs are always preserved. AI output is a derived layer that can be edited, regenerated, versioned, and traced back to source inputs.

## MVP Features

- Create and edit Story Projects with theme, year range, optional overview, and open status.
- Input Mode for text notes and image uploads.
- Local file storage for uploaded media under `public/uploads`.
- Mock AI processing for text cleanup and image descriptions.
- Browse Mode with generated overview, story narrative, timeline, media gallery, source list, manual edit, regenerate, and version history.
- SQLite schema and service boundaries ready for future provider-backed AI and cloud storage.

## Architecture

- Frontend: Next.js App Router, React, TypeScript.
- UI: custom CSS, quiet personal archive style, responsive layout.
- Backend: Next.js API routes.
- Database: SQLite through Node's built-in `node:sqlite` API.
- File storage: local storage adapter in `src/lib/storage/localStorage.ts`.
- AI layer: `AiService` interface in `src/lib/ai/types.ts`, currently implemented by `mockAiService`.

## Database Tables

- `story_projects`: project metadata, user overview, AI overview, status, timestamps.
- `story_inputs`: raw text or file URL, AI processed text, tags, note, processing status, latest inclusion flag.
- `story_pages`: versioned generated or edited story pages with JSON and markdown content.
- `story_timeline_items`: extracted or generated timeline entries with related input IDs.
- `media_assets`: media files linked to inputs and projects.

## Folder Structure

```text
src/app                 Next.js pages and API routes
src/components          React UI components
src/lib/ai              AI service interface and mock provider
src/lib/db              SQLite client and schema
src/lib/services        Project-level orchestration
src/lib/storage         Local file storage adapter
src/types               Shared TypeScript domain types
scripts/init-db.mjs     Database initialization script
data/                   Local SQLite database directory
public/uploads          Local uploaded media
```

## Setup

```bash
npm install
npm run db:init
npm run dev
```

Then open `http://localhost:3000`.

On Windows PowerShell, if `npm` is blocked by execution policy, use:

```bash
npm.cmd install
npm.cmd run db:init
npm.cmd run dev
```

## Mock AI and Future Real AI Integration

The MVP uses deterministic mock AI so it works without API keys. Replace `src/lib/ai/index.ts` with a real provider-backed implementation that satisfies the same `AiService` interface.

Real integration points:

- `processTextInput(text)`
- `describeImage(fileUrl)`
- `generateProjectOverview(project, inputs)`
- `generateStoryPage(project, inputs)`

The rest of the app should not need to know which model provider is used.

## Notes

This MVP is intentionally private-user only. It does not include accounts, sharing, collaboration, publishing, or social features.

Audio recording, real transcription, video summary, and advanced AI regeneration are intentionally deferred until this first MVP is running well.
