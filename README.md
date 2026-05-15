# AI Marketing News Monitor

A local Next.js app for monitoring recent AI, advertising, marketing, and media news by configurable keyword combinations.

## Features

- Search recent public content from the past 3 days.
- Support strict keyword combinations: `A+B`, `A+C`, and `B+D`.
- Rotate searched keyword pairs and skip recently used pairs through local temporary state.
- Translate titles, summaries, and article details with Gemini, Alibaba Qwen, or OpenAI.
- Show original title, date, source, matched keywords, Chinese title, and Chinese summary.
- Open original source links directly from result cards.
- Save interesting results to a local favorites list.
- Edit A/B/C/D keywords from the web UI and save them back to `search.md`.

## Tech Stack

- Next.js App Router
- React
- TypeScript
- Custom CSS
- Local JSON files for temporary search state and favorites

## Setup

```bash
npm install
```

Create `.env.local` from `.env.local.example`, then add your API keys:

```bash
GEMINI_API_KEY=your-gemini-api-key
GEMINI_MODEL=gemini-2.5-flash

DASHSCOPE_API_KEY=your-dashscope-api-key
QWEN_MODEL=qwen-plus

SEARCH_KEYWORD_FILE=search.md
```

Start the local app:

```bash
npm run dev
```

Open:

```text
http://127.0.0.1:3000
```

On Windows PowerShell, if `npm` is blocked by execution policy, use:

```bash
npm.cmd install
npm.cmd run dev
```

## Keyword File

The app reads keywords from `search.md` by default when `SEARCH_KEYWORD_FILE=search.md` is set.

Editable sections:

- `A`: AI companies, models, and AI application layer
- `B`: advertising, marketing, media, platform, AdTech, and MarTech companies
- `C`: advertising and marketing industry keywords
- `D`: emerging technology directions

Section `E` can be kept as a reference for Boolean search patterns.

## Local Data

The following local files are intentionally ignored by Git:

- `.env.local`
- `data/news-search-state.json`
- `data/news-favorites.json`
- `.next/`
- `node_modules/`
