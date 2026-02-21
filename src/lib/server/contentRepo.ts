import type Database from "better-sqlite3";

export interface QuizItem {
  id: number;
  keyword: string;
  meaning: string;
}

interface HintRow {
  hint_text: string;
}

const toHintTexts = (rows: HintRow[]): string[] => {
  const hints: string[] = [];
  for (const row of rows) {
    hints.push(row.hint_text);
  }
  return hints;
};

export const getRandomQuizItem = (db: Database.Database): QuizItem => {
  const row = db
    .prepare<unknown[], QuizItem>(
      `SELECT id, keyword, meaning
       FROM quiz_items
       ORDER BY RANDOM()
       LIMIT 1`,
    )
    .get();

  if (!row) {
    throw new Error("퀴즈 데이터가 없습니다. 먼저 db:seed를 실행하세요.");
  }

  return row;
};

export const getHintsByItemId = (db: Database.Database, itemId: number): string[] => {
  const rows = db
    .prepare<[number], HintRow>(
      `SELECT hint_text
       FROM quiz_hints
       WHERE item_id = ?
       ORDER BY id ASC`,
    )
    .all(itemId);

  return toHintTexts(rows);
};
