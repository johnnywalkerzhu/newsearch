import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export type TranslationStatus = "translated" | "missing_key" | "failed";
export type ModelProvider = "gemini" | "qwen" | "openai";

export type SearchTranslationInput = {
  id: string;
  title: string;
  snippet: string;
  keywords: string[];
};

export type SearchTranslation = {
  id: string;
  titleZh: string;
  summaryZh: string;
};

type GeminiResponse = {
  candidates?: Array<{
    content?: {
      parts?: Array<{
        text?: string;
      }>;
    };
  }>;
};

type OpenAiResponse = {
  output_text?: string;
  output?: Array<{
    content?: Array<{
      text?: string;
    }>;
  }>;
};

type ChatCompletionResponse = {
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
};

const DEFAULT_OPENAI_MODEL = "gpt-5-mini";
const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash";
const DEFAULT_QWEN_MODEL = "qwen-plus";
const DEFAULT_QWEN_URL = "https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions";

function openAiApiKey() {
  return process.env.OPENAI_API_KEY || "";
}

function openAiModelName() {
  return process.env.OPENAI_MODEL || DEFAULT_OPENAI_MODEL;
}

function geminiApiKey() {
  return process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "";
}

function geminiModelName() {
  return process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL;
}

function qwenApiKey() {
  return process.env.DASHSCOPE_API_KEY || process.env.QWEN_API_KEY || "";
}

function qwenModelName() {
  return process.env.QWEN_MODEL || DEFAULT_QWEN_MODEL;
}

function qwenUrl() {
  return process.env.QWEN_API_URL || DEFAULT_QWEN_URL;
}

export function hasTranslationModel(provider: ModelProvider = "gemini") {
  if (provider === "qwen") {
    return Boolean(qwenApiKey());
  }

  if (provider === "openai") {
    return Boolean(openAiApiKey());
  }

  return Boolean(geminiApiKey());
}

function extractJson<T>(text: string): T {
  const repairedText = repairUtf8Mojibake(text);
  const fenced = repairedText.match(/```(?:json)?\s*([\s\S]*?)```/i)?.[1];
  const raw = fenced || repairedText;
  const start = raw.search(/[\[{]/);
  const end = Math.max(raw.lastIndexOf("]"), raw.lastIndexOf("}"));

  if (start === -1 || end === -1 || end <= start) {
    throw new Error("Model did not return JSON");
  }

  return JSON.parse(raw.slice(start, end + 1)) as T;
}

function extractOpenAiText(payload: OpenAiResponse) {
  if (payload.output_text) {
    return repairUtf8Mojibake(payload.output_text);
  }

  return repairUtf8Mojibake(
    payload.output
      ?.flatMap((item) => item.content || [])
      .map((content) => content.text || "")
      .join("\n")
      .trim() || ""
  );
}

function extractGeminiText(payload: GeminiResponse) {
  return repairUtf8Mojibake(
    payload.candidates?.[0]?.content?.parts
      ?.map((part) => part.text || "")
      .join("\n")
      .trim() || ""
  );
}

function extractChatCompletionText(payload: ChatCompletionResponse) {
  return repairUtf8Mojibake(payload.choices?.[0]?.message?.content?.trim() || "");
}

function repairUtf8Mojibake(value: string) {
  if (!/[ÃÂ]|[äåæ][\u0080-\u00ff]/.test(value)) {
    return value;
  }

  try {
    const repaired = Buffer.from(value, "latin1").toString("utf8");
    const originalBadness = (value.match(/[ÃÂ]|[äåæ][\u0080-\u00ff]/g) || []).length;
    const repairedBadness = (repaired.match(/[ÃÂ]|[äåæ][\u0080-\u00ff]/g) || []).length;
    return repairedBadness < originalBadness ? repaired : value;
  } catch {
    return value;
  }
}

async function callOpenAi(input: string, instructions: string, maxOutputTokens = 1800) {
  const body = JSON.stringify({
    model: openAiModelName(),
    instructions,
    input,
    max_output_tokens: maxOutputTokens
  });

  try {
    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${openAiApiKey()}`,
        "Content-Type": "application/json"
      },
      body
    });

    if (!response.ok) {
      throw new Error(`OpenAI API failed: ${response.status}`);
    }

    return extractOpenAiText((await response.json()) as OpenAiResponse);
  } catch {
    const { stdout } = await execFileAsync(
      "powershell.exe",
      [
        "-NoProfile",
        "-Command",
        "$headers=@{Authorization='Bearer '+$env:OPENAI_API_KEY}; $response=Invoke-RestMethod -Method Post -Uri 'https://api.openai.com/v1/responses' -Headers $headers -ContentType 'application/json; charset=utf-8' -Body $env:OPENAI_REQUEST_BODY; $json=$response|ConvertTo-Json -Depth 20 -Compress; [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($json))"
      ],
      {
        env: { ...process.env, OPENAI_REQUEST_BODY: body },
        maxBuffer: 8 * 1024 * 1024,
        timeout: 45000,
        windowsHide: true
      }
    );

    return extractOpenAiText(JSON.parse(Buffer.from(stdout.trim(), "base64").toString("utf8")) as OpenAiResponse);
  }
}

async function callGemini(input: string, instructions: string, maxOutputTokens = 1800) {
  const body = JSON.stringify({
    systemInstruction: { parts: [{ text: instructions }] },
    contents: [{ role: "user", parts: [{ text: input }] }],
    generationConfig: {
      temperature: 0.2,
      responseMimeType: "application/json",
      maxOutputTokens
    }
  });
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${geminiModelName()}:generateContent`;

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": geminiApiKey()
      },
      body
    });

    if (!response.ok) {
      throw new Error(`Gemini API failed: ${response.status}`);
    }

    return extractGeminiText((await response.json()) as GeminiResponse);
  } catch {
    const { stdout } = await execFileAsync(
      "powershell.exe",
      [
        "-NoProfile",
        "-Command",
        "$headers=@{'x-goog-api-key'=$env:GEMINI_API_KEY}; $response=Invoke-RestMethod -Method Post -Uri $env:GEMINI_URL -Headers $headers -ContentType 'application/json; charset=utf-8' -Body $env:GEMINI_REQUEST_BODY; $json=$response|ConvertTo-Json -Depth 20 -Compress; [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($json))"
      ],
      {
        env: {
          ...process.env,
          GEMINI_API_KEY: geminiApiKey(),
          GEMINI_REQUEST_BODY: body,
          GEMINI_URL: url
        },
        maxBuffer: 8 * 1024 * 1024,
        timeout: 45000,
        windowsHide: true
      }
    );

    return extractGeminiText(JSON.parse(Buffer.from(stdout.trim(), "base64").toString("utf8")) as GeminiResponse);
  }
}

async function callQwen(input: string, instructions: string, maxOutputTokens = 1800) {
  const body = JSON.stringify({
    model: qwenModelName(),
    messages: [
      { role: "system", content: instructions },
      { role: "user", content: input }
    ],
    temperature: 0.2,
    max_tokens: maxOutputTokens
  });

  try {
    const response = await fetch(qwenUrl(), {
      method: "POST",
      headers: {
        Authorization: `Bearer ${qwenApiKey()}`,
        "Content-Type": "application/json"
      },
      body
    });

    if (!response.ok) {
      throw new Error(`Qwen API failed: ${response.status}`);
    }

    return extractChatCompletionText((await response.json()) as ChatCompletionResponse);
  } catch {
    const { stdout } = await execFileAsync(
      "powershell.exe",
      [
        "-NoProfile",
        "-Command",
        "$headers=@{Authorization='Bearer '+$env:QWEN_API_KEY}; $response=Invoke-RestMethod -Method Post -Uri $env:QWEN_API_URL -Headers $headers -ContentType 'application/json; charset=utf-8' -Body $env:QWEN_REQUEST_BODY; $json=$response|ConvertTo-Json -Depth 20 -Compress; [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($json))"
      ],
      {
        env: {
          ...process.env,
          QWEN_API_KEY: qwenApiKey(),
          QWEN_API_URL: qwenUrl(),
          QWEN_REQUEST_BODY: body
        },
        maxBuffer: 8 * 1024 * 1024,
        timeout: 45000,
        windowsHide: true
      }
    );

    return extractChatCompletionText(JSON.parse(Buffer.from(stdout.trim(), "base64").toString("utf8")) as ChatCompletionResponse);
  }
}

async function callModel(input: string, instructions: string, maxOutputTokens: number, provider: ModelProvider) {
  if (provider === "qwen") {
    return callQwen(input, instructions, maxOutputTokens);
  }

  if (provider === "openai") {
    return callOpenAi(input, instructions, maxOutputTokens);
  }

  return callGemini(input, instructions, maxOutputTokens);
}

export async function translateSearchResults(items: SearchTranslationInput[], provider: ModelProvider = "gemini") {
  if (!hasTranslationModel(provider) || !items.length) {
    return { status: "missing_key" as TranslationStatus, translations: [] as SearchTranslation[] };
  }

  const translateBatch = async (batch: SearchTranslationInput[]) => {
    const output = await callModel(
      JSON.stringify(batch),
      [
        "You translate English news metadata into concise Simplified Chinese for a Chinese marketing intelligence analyst.",
        "Return JSON only: an array of objects with id, titleZh, summaryZh.",
        "Return exactly one object for every input id. Keep the id unchanged.",
        "titleZh must be a natural Chinese translation of the title, not a copy.",
        "summaryZh must be <= 100 Chinese characters and mention the likely relevance to AI, advertising, marketing, media, or platforms.",
        "Do not invent facts beyond the title/snippet."
      ].join("\n"),
      Math.max(1200, batch.length * 520),
      provider
    );
    const parsed = extractJson<SearchTranslation[]>(output);
    return parsed
      .map((item) => ({
        ...item,
        titleZh: repairUtf8Mojibake(item.titleZh || ""),
        summaryZh: repairUtf8Mojibake(item.summaryZh || "")
      }))
      .filter((item) => item.id && item.titleZh && item.summaryZh);
  };

  const requested = items.slice(0, 80);
  const translations: SearchTranslation[] = [];
  const failedBatchItems: SearchTranslationInput[] = [];

  for (let index = 0; index < requested.length; index += 4) {
    const batch = requested.slice(index, index + 4);
    try {
      translations.push(...await translateBatch(batch));
    } catch {
      failedBatchItems.push(...batch);
    }
  }

  const translatedIds = new Set(translations.map((item) => item.id));
  const missing = requested.filter((item) => !translatedIds.has(item.id));
  const retryItems = Array.from(new Map([...failedBatchItems, ...missing].map((item) => [item.id, item])).values());

  for (const item of retryItems) {
    try {
      translations.push(...await translateBatch([item]));
    } catch {
      // Keep successful translations and let the caller show a fallback for this one item.
    }
  }

  return {
    status: translations.length ? ("translated" as TranslationStatus) : ("failed" as TranslationStatus),
    translations: Array.from(new Map(translations.map((item) => [item.id, item])).values())
  };
}

export async function translateArticle(text: string, provider: ModelProvider = "gemini") {
  if (!hasTranslationModel(provider)) {
    return {
      status: "missing_key" as TranslationStatus,
      chineseText: "未配置所选模型的 API key，无法调用模型生成中文对照。请在 .env.local 中配置后重启应用。"
    };
  }

  try {
    const output = await callModel(
      text.slice(0, 12000),
      [
        "Translate the provided English article text into fluent Simplified Chinese.",
        "Preserve paragraph order. Do not add analysis or extra facts.",
        "If the text is an access notice, privacy notice, or extraction failure message, translate it plainly and mention that it is not the article body."
      ].join("\n"),
      6000,
      provider
    );

    return { status: "translated" as TranslationStatus, chineseText: repairUtf8Mojibake(output.trim()) };
  } catch {
    return {
      status: "failed" as TranslationStatus,
      chineseText: "模型翻译失败。请检查所选模型 API key、模型名称、网络访问和服务端日志。"
    };
  }
}
