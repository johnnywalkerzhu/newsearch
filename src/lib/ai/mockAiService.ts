import type { AiService, GeneratedProjectStory, ProcessedInputResult } from "./types";
import type { InputType, StoryInput, StoryProject } from "@/types/story";

function excerpt(text: string, fallback: string, maxLength = 140) {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return fallback;
  return clean.length > maxLength ? `${clean.slice(0, maxLength)}...` : clean;
}

function preserveAndPolishText(text: string) {
  const clean = text
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  if (!clean) return "这是一段待继续补充的个人记忆。";

  return ["未删减整理版：", clean].join("\n");
}

function narrativeTextForInput(item: StoryInput) {
  if (item.input_type === "text" && item.raw_text?.trim()) {
    return preserveAndPolishText(item.raw_text);
  }

  return item.ai_processed_text || item.raw_text || "这条素材已经保存，等待进一步整理。";
}

function inferTags(text: string, type: InputType) {
  const tags = new Set<string>([type === "text" ? "文字记忆" : `${type}素材`]);
  if (/女儿|孩子|妈妈|爸爸|家|父母/.test(text)) tags.add("家人");
  if (/旅行|新疆|路上|城市|山|海/.test(text)) tags.add("地点");
  if (/转型|工作|职业|公司|创业/.test(text)) tags.add("职业");
  if (/开心|难过|紧张|感动|害怕|期待/.test(text)) tags.add("情绪");
  return Array.from(tags).slice(0, 5);
}

export const mockAiService: AiService = {
  async processTextInput(text: string): Promise<ProcessedInputResult> {
    return {
      processedText: preserveAndPolishText(text),
      tags: inferTags(text, "text")
    };
  },

  async describeImage(fileUrl: string): Promise<ProcessedInputResult> {
    return {
      processedText: `图片描述占位：这张图片已保存为 ${fileUrl}。真实接入视觉模型后，将生成画面内容、人物、地点和情绪线索。`,
      tags: ["图片素材", "待识别"]
    };
  },

  async processInput(type: InputType, value: string): Promise<ProcessedInputResult> {
    if (type === "text") return this.processTextInput(value);
    if (type === "image") return this.describeImage(value);
    return this.processTextInput(value);
  },

  async generateProjectOverview(project: StoryProject, inputs: StoryInput[]): Promise<string> {
    if (inputs.length === 0) {
      return `这是关于“${project.theme}”的私人故事项目，时间从 ${project.year_start}${project.year_end !== project.year_start ? ` 到 ${project.year_end}` : ""}。继续加入文字或照片后，系统会把零散材料整理成可阅读的故事。`;
    }

    const tagText = Array.from(new Set(inputs.flatMap((item) => item.ai_tags))).slice(0, 6).join("、");
    return `“${project.theme}”已经收集了 ${inputs.length} 条素材，时间范围为 ${project.year_start}${project.year_end !== project.year_start ? `-${project.year_end}` : ""}。目前线索集中在${tagText || "若干生活片段"}，适合继续沉淀为一篇温和、清楚、可追溯的个人故事。`;
  },

  async generateStoryPage(project: StoryProject, inputs: StoryInput[]): Promise<GeneratedProjectStory> {
    const overview = await this.generateProjectOverview(project, inputs);
    const includedInputIds = inputs.map((item) => item.id);
    const yearLabel = project.year_start === project.year_end ? `${project.year_start}` : `${project.year_start}-${project.year_end}`;

    const sections = inputs.length
      ? [
          {
            title: "这些片段正在形成一条线",
            paragraphs: inputs.map((item) => ({
              text: narrativeTextForInput(item),
              source_input_ids: [item.id]
            })),
            media_input_ids: inputs.filter((item) => item.file_url).map((item) => item.id)
          },
          {
            title: "可以继续追问的地方",
            paragraphs: [
              {
                text: "这一版先把已经出现的人、地点、情绪和转折放在一起。后续加入更多素材后，可以把时间顺序补得更完整，也可以改成更偏纪实、书信或回忆录的语气。",
                source_input_ids: includedInputIds
              }
            ]
          }
        ]
      : [
          {
            title: "等待第一份素材",
            paragraphs: [
              {
                text: "这个故事项目已经建立。可以先写下一段记忆，或上传一张照片，系统会保留原始材料，并生成可编辑的整理文本。",
                source_input_ids: []
              }
            ]
          }
        ];

    const highlights = inputs.length
      ? Array.from(new Set(inputs.flatMap((item) => item.ai_tags))).slice(0, 6)
      : ["开放项目", "等待素材", "可持续更新"];

    const timeline = inputs.length
      ? inputs.slice(0, 8).map((item, index) => ({
          related_input_ids: [item.id],
          date_label: index === 0 ? yearLabel : "后来",
          title: item.ai_tags[0] || `${item.input_type} 输入`,
          description: excerpt(item.raw_text || item.ai_processed_text || "", "一条已保存的生活素材。")
        }))
      : [
          {
            related_input_ids: [],
            date_label: yearLabel,
            title: "项目创建",
            description: `开始整理“${project.theme}”。`
          }
        ];

    const markdown = [
      `# ${project.theme}`,
      "",
      overview,
      "",
      ...sections.flatMap((section) => [
        `## ${section.title}`,
        "",
        ...section.paragraphs.flatMap((paragraph) => [paragraph.text, ""])
      ])
    ].join("\n");

    return {
      overview,
      title: project.theme,
      content: { sections, highlights },
      markdown,
      timeline,
      includedInputIds
    };
  }
};
