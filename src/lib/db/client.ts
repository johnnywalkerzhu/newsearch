import { DatabaseSync } from "node:sqlite";
import fs from "fs";
import path from "path";
import { schemaSql } from "./schema";

const dataDir = path.join(process.cwd(), "data");
const dbPath = process.env.DATABASE_URL ?? path.join(dataDir, "life-story.db");

let db: DatabaseSync | undefined;

export function getDb() {
  if (!db) {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    db = new DatabaseSync(dbPath);
    db.exec("PRAGMA journal_mode = WAL");
    db.exec("PRAGMA foreign_keys = ON");
    db.exec(schemaSql);
  }

  return db;
}

export function nowIso() {
  return new Date().toISOString();
}
