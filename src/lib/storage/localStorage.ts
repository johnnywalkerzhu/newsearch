import fs from "fs/promises";
import path from "path";
import { createId } from "@/lib/ids";
import type { InputType } from "@/types/story";

const uploadRoot = path.join(process.cwd(), "public", "uploads");

function safeExtension(fileName: string) {
  const ext = path.extname(fileName).toLowerCase();
  return ext && ext.length <= 12 ? ext : "";
}

export async function saveUpload(projectId: string, type: InputType, file: File) {
  const projectDir = path.join(uploadRoot, projectId);
  await fs.mkdir(projectDir, { recursive: true });
  const fileName = `${type}-${createId("file")}${safeExtension(file.name)}`;
  const targetPath = path.join(projectDir, fileName);
  const bytes = Buffer.from(await file.arrayBuffer());
  await fs.writeFile(targetPath, bytes);
  return `/uploads/${projectId}/${fileName}`;
}
