import { getDb } from "../src/lib/server/db";

interface SeedEntry {
  hints: string[];
  keyword: string;
  meaning: string;
}

const seedData: SeedEntry[] = [
  {
    hints: ["편의점에서 컵을 산다", "강바람과 함께 먹는 야식"],
    keyword: "한강라면",
    meaning: "한강 공원에서 즉석조리기로 끓여 먹는 라면 문화",
  },
  {
    hints: ["녹색 사이렌 로고", "대기 줄이 자주 생긴다", "커피 프랜차이즈"],
    keyword: "별다방",
    meaning: "스타벅스를 돌려 부르는 말",
  },
  {
    hints: ["삼각김밥과 자주 비교된다", "소풍 도시락 단골 메뉴"],
    keyword: "주먹밥",
    meaning: "밥을 뭉쳐 손으로 만든 간편 음식",
  },
  {
    hints: ["여름철 인기", "고추장 베이스"],
    keyword: "비빔국수",
    meaning: "양념장에 비벼 먹는 매콤한 국수",
  },
  {
    hints: ["자료구조와 알고리즘", "백준, 프로그래머스와 관련"],
    keyword: "코딩테스트",
    meaning: "개발 채용 과정에서 문제 해결 능력을 평가하는 시험",
  },
  {
    hints: ["놀이공원", "심장이 두근거린다"],
    keyword: "롤러코스터",
    meaning: "급격한 상승과 하강을 반복하는 놀이기구",
  },
  {
    hints: ["치약 맛 논쟁", "아이스크림 취향 밈"],
    keyword: "민초단",
    meaning: "민트초코를 좋아하는 사람들을 가리키는 말",
  },
  {
    hints: ["기후 위기", "탄소 배출과 관련", "극지방 빙하 감소"],
    keyword: "지구온난화",
    meaning: "온실가스 증가로 지구 평균 기온이 상승하는 현상",
  },
  {
    hints: ["10월 9일", "공휴일", "세종대왕"],
    keyword: "한글날",
    meaning: "훈민정음 반포를 기념하는 대한민국의 기념일",
  },
  {
    hints: ["갈색 음료", "빵과 같이 먹기 좋다"],
    keyword: "초코우유",
    meaning: "초콜릿 맛이 들어간 우유 음료",
  },
  {
    hints: ["정숙", "열람실", "회원증"],
    keyword: "도서관",
    meaning: "책을 빌리거나 열람할 수 있는 공공 시설",
  },
  {
    hints: ["씨 제거가 관건", "붉은 과육"],
    keyword: "수박주스",
    meaning: "수박을 갈아 만든 여름 음료",
  },
  {
    hints: ["지하철 혼잡", "하루가 끝나는 느낌"],
    keyword: "퇴근길",
    meaning: "일을 마치고 집으로 돌아가는 시간대",
  },
  {
    hints: ["치맥 문화", "응원가", "9회말"],
    keyword: "야구장",
    meaning: "야구 경기가 열리는 경기장",
  },
  {
    hints: ["ASMR 단골", "해변에서 들린다"],
    keyword: "파도소리",
    meaning: "바닷가에서 들리는 파도의 소리",
  },
];

const db = getDb();
const now = new Date().toISOString();

const insertHint = db.prepare(
  `INSERT INTO quiz_hints(item_id, hint_text, created_at)
   VALUES (?, ?, ?)`,
);

const insertItem = db.prepare(
  `INSERT INTO quiz_items(keyword, meaning, created_at)
   VALUES (?, ?, ?)`,
);

const runSeedTransaction = (): void => {
  db.exec("DELETE FROM quiz_hints;");
  db.exec("DELETE FROM quiz_items;");

  for (const entry of seedData) {
    const result = insertItem.run(entry.keyword, entry.meaning, now);
    const itemId = Number(result.lastInsertRowid);

    for (const hint of entry.hints) {
      insertHint.run(itemId, hint, now);
    }
  }
};

const seedTransaction = db.transaction(runSeedTransaction);
seedTransaction();
process.stdout.write(`seeded ${seedData.length} quiz items\n`);
