import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

const DB_PATH = process.env.WOONHEE_DB_PATH ?? path.join(process.cwd(), "data", "woonhee.db");

let dbInstance: Database.Database | null = null;

export const initSchema = (db: Database.Database): void => {
  db.exec(`
    CREATE TABLE IF NOT EXISTS quiz_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      keyword TEXT NOT NULL,
      meaning TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS quiz_hints (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      item_id INTEGER NOT NULL,
      hint_text TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY(item_id) REFERENCES quiz_items(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_quiz_hints_item_id ON quiz_hints(item_id);
  `);
};

export const getDb = (): Database.Database => {
  if (dbInstance !== null) {
    return dbInstance;
  }

  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  dbInstance = new Database(DB_PATH);
  dbInstance.pragma("foreign_keys = ON");
  initSchema(dbInstance);
  return dbInstance;
};
