import { CHOSEONGS, createSeededRng, pickRandom } from "./random";

const HANGUL_BASE = 0xac00;
const HANGUL_LAST = 0xd7a3;
const CHOSEONG_COUNT = 19;
const JUNGSEONG_COUNT = 21;
const JONGSEONG_COUNT = 28;

export const extractChoseong = (text: string): string => {
  return [...text]
    .map((char) => {
      const code = char.charCodeAt(0);
      if (code < HANGUL_BASE || code > HANGUL_LAST) {
        return char;
      }

      const syllableIndex = code - HANGUL_BASE;
      const choseongIndex = Math.floor(syllableIndex / (JUNGSEONG_COUNT * JONGSEONG_COUNT));
      return CHOSEONGS[choseongIndex] ?? char;
    })
    .join("");
};

export const createFakeChoseong = (keyword: string, seed: string): string => {
  const rng = createSeededRng(seed);
  const original = extractChoseong(keyword);

  return [...original]
    .map((char) => {
      const index = CHOSEONGS.findIndex((it) => it === char);
      if (index < 0) {
        return char;
      }

      const candidates = CHOSEONGS.filter((it) => it !== char);
      const selected = candidates[Math.floor(rng() * candidates.length)];
      return selected ?? char;
    })
    .join("");
};

export const createPartialReveal = (keyword: string, seed: string): string => {
  const rng = createSeededRng(`partial:${seed}:${keyword}`);
  const chars = [...keyword];
  const revealable = chars
    .map((char, index) => ({ char, index }))
    .filter((entry) => entry.char.trim().length > 0);

  if (revealable.length === 0) {
    return keyword;
  }

  const revealCount = Math.max(1, Math.ceil(revealable.length / 3));
  const chosen = pickRandom(revealable, rng, revealCount).map((it) => it.index);
  const chosenSet = new Set(chosen);

  return chars
    .map((char, index) => {
      if (char.trim().length === 0) {
        return char;
      }
      return chosenSet.has(index) ? char : "◯";
    })
    .join("");
};
