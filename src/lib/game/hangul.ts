import { CHOSEONGS, createSeededRng, pickRandom } from "./random";

const HANGUL_BASE = 0xac00;
const HANGUL_LAST = 0xd7a3;
const JUNGSEONG_COUNT = 21;
const JONGSEONG_COUNT = 28;
const ONE = 1;
const THREE = 3;
const ZERO = 0;
const MASK_CHAR = "◯";

interface DecomposedSyllable {
  choseongIndex: number;
  jongseongIndex: number;
  jungseongIndex: number;
}

const isHangulSyllableCode = (code: number): boolean => code >= HANGUL_BASE && code <= HANGUL_LAST;

const decomposeSyllable = (char: string): DecomposedSyllable | null => {
  const code = char.charCodeAt(ZERO);
  if (!isHangulSyllableCode(code)) {
    return null;
  }

  const syllableIndex = code - HANGUL_BASE;
  const choseongIndex = Math.floor(syllableIndex / (JUNGSEONG_COUNT * JONGSEONG_COUNT));
  const jungseongIndex = Math.floor(
    (syllableIndex % (JUNGSEONG_COUNT * JONGSEONG_COUNT)) / JONGSEONG_COUNT,
  );
  const jongseongIndex = syllableIndex % JONGSEONG_COUNT;

  return {
    choseongIndex,
    jongseongIndex,
    jungseongIndex,
  };
};

const composeSyllable = (parts: DecomposedSyllable): string => {
  const code =
    HANGUL_BASE +
    parts.choseongIndex * JUNGSEONG_COUNT * JONGSEONG_COUNT +
    parts.jungseongIndex * JONGSEONG_COUNT +
    parts.jongseongIndex;
  return String.fromCharCode(code);
};

const listAlternativeChoseongIndexes = (choseongIndex: number): number[] => {
  const candidates: number[] = [];
  for (let index = ZERO; index < CHOSEONGS.length; index += ONE) {
    if (index !== choseongIndex) {
      candidates.push(index);
    }
  }
  return candidates;
};

const mixChoseongInSyllable = (char: string, rng: () => number): string => {
  const decomposed = decomposeSyllable(char);
  if (!decomposed) {
    return char;
  }

  const candidates = listAlternativeChoseongIndexes(decomposed.choseongIndex);
  if (candidates.length === ZERO) {
    return char;
  }

  const selectedIndex = candidates[Math.floor(rng() * candidates.length)];
  return composeSyllable({ ...decomposed, choseongIndex: selectedIndex });
};

const isRevealableCharacter = (char: string): boolean => char.trim().length > ZERO;

const collectRevealableIndexes = (chars: string[]): number[] => {
  const indexes: number[] = [];
  for (let index = ZERO; index < chars.length; index += ONE) {
    if (isRevealableCharacter(chars[index])) {
      indexes.push(index);
    }
  }
  return indexes;
};

export const extractChoseong = (text: string): string => {
  const resultChars: string[] = [];
  for (const char of text) {
    const decomposed = decomposeSyllable(char);
    resultChars.push(decomposed ? (CHOSEONGS[decomposed.choseongIndex] ?? char) : char);
  }
  return resultChars.join("");
};

export const createFakeChoseong = (keyword: string, seed: string): string => {
  const rng = createSeededRng(seed);
  return [...keyword].map((char) => mixChoseongInSyllable(char, rng)).join("");
};

export const createPartialReveal = (keyword: string, seed: string): string => {
  const rng = createSeededRng(`partial:${seed}:${keyword}`);
  const chars = [...keyword];
  const revealableIndexes = collectRevealableIndexes(chars);
  if (revealableIndexes.length === ZERO) {
    return keyword;
  }

  const revealCount = Math.max(ONE, Math.ceil(revealableIndexes.length / THREE));
  const chosenIndexes = new Set<number>(pickRandom(revealableIndexes, rng, revealCount));
  return chars
    .map((char, index) =>
      isRevealableCharacter(char) && !chosenIndexes.has(index) ? MASK_CHAR : char,
    )
    .join("");
};
