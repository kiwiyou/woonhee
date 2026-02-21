import {
  createFakeChoseong,
  createPartialReveal,
  extractChoseong,
} from "../../src/lib/game/hangul";
import { describe, expect, it } from "vitest";

const CHAR_INDEX_ZERO = 0;
const HANGUL_BASE = 0xac00;
const HANGUL_LAST = 0xd7a3;
const JONGSEONG_COUNT = 28;
const JUNGSEONG_COUNT = 21;
const KEYWORD_CHAR_INDEX_HYPHEN = 2;
const KEYWORD_CHAR_INDEX_ONE = 3;
const KEYWORD_CHAR_INDEX_ZERO = 0;
const ONE = 1;
const PARTIAL_MASK = "◯";
const PARTIAL_REVEAL_DIVISOR = 3;
const SPACE_INDEX_FIRST = 1;
const SPACE_INDEX_SECOND = 3;
const ZERO = 0;

interface DecomposedSyllable {
  choseongIndex: number;
  jongseongIndex: number;
  jungseongIndex: number;
}

const decomposeSyllable = (char: string): DecomposedSyllable | null => {
  const code = char.charCodeAt(CHAR_INDEX_ZERO);
  if (code < HANGUL_BASE || code > HANGUL_LAST) {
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

const assertMixedSyllable = (mixedChar: string, originalChar: string): void => {
  const mixed = decomposeSyllable(mixedChar);
  const original = decomposeSyllable(originalChar);

  expect(mixed).not.toBeNull();
  expect(original).not.toBeNull();
  if (!mixed || !original) {
    throw new Error("invalid decomposition");
  }

  expect(mixed.choseongIndex).not.toBe(original.choseongIndex);
  expect(mixed.jongseongIndex).toBe(original.jongseongIndex);
  expect(mixed.jungseongIndex).toBe(original.jungseongIndex);
};

const testExtractsChoseongFromHangul = (): void => {
  expect(extractChoseong("한글날")).toBe("ㅎㄱㄴ");
  expect(extractChoseong("초성 퀴즈")).toBe("ㅊㅅ ㅋㅈ");
};

const testKeepsNonHangulInExtract = (): void => {
  expect(extractChoseong("ABC123")).toBe("ABC123");
};

const testCreateFakeChoseongMixesOnlyChoseong = (): void => {
  const keyword = "별다방";
  const fakeChars = [...createFakeChoseong(keyword, "seed-1")];
  const originalChars = [...keyword];

  expect(fakeChars).toHaveLength(originalChars.length);
  for (let index = ZERO; index < originalChars.length; index += ONE) {
    assertMixedSyllable(fakeChars[index], originalChars[index]);
  }
};

const testCreateFakeChoseongKeepsNonHangul = (): void => {
  const keyword = "A별-1";
  const fake = createFakeChoseong(keyword, "seed-2");

  expect(fake[KEYWORD_CHAR_INDEX_ZERO]).toBe("A");
  expect(fake[KEYWORD_CHAR_INDEX_HYPHEN]).toBe("-");
  expect(fake[KEYWORD_CHAR_INDEX_ONE]).toBe("1");
};

const testCreatePartialRevealCount = (): void => {
  const keyword = "도서관";
  const partial = createPartialReveal(keyword, "round-1");
  let visibleCount = ZERO;

  for (const char of partial) {
    if (char !== PARTIAL_MASK) {
      visibleCount += ONE;
    }
  }

  expect(visibleCount).toBe(Math.ceil(keyword.length / PARTIAL_REVEAL_DIVISOR));
};

const testCreatePartialRevealWhitespace = (): void => {
  const keyword = "한 글 날";
  const partial = createPartialReveal(keyword, "round-2");

  expect(partial[SPACE_INDEX_FIRST]).toBe(" ");
  expect(partial[SPACE_INDEX_SECOND]).toBe(" ");
};

describe("extractChoseong", (): void => {
  it("extracts choseong from hangul syllables", testExtractsChoseongFromHangul);
  it("keeps non-hangul characters", testKeepsNonHangulInExtract);
});

describe("createFakeChoseong", (): void => {
  it("keeps full syllables but mixes choseong only", testCreateFakeChoseongMixesOnlyChoseong);
  it("keeps non-hangul characters unchanged", testCreateFakeChoseongKeepsNonHangul);
});

describe("createPartialReveal", (): void => {
  it("reveals ceil(length/3) letters", testCreatePartialRevealCount);
  it("preserves whitespace", testCreatePartialRevealWhitespace);
});
