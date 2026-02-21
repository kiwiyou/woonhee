import { describe, expect, it } from "vitest";
import {
  createFakeChoseong,
  createPartialReveal,
  extractChoseong,
} from "../../src/lib/game/hangul";

const HANGUL_BASE = 0xac00;
const HANGUL_LAST = 0xd7a3;
const JUNGSEONG_COUNT = 21;
const JONGSEONG_COUNT = 28;

const decomposeSyllable = (char: string) => {
  const code = char.charCodeAt(0);
  if (code < HANGUL_BASE || code > HANGUL_LAST) {
    return null;
  }

  const syllableIndex = code - HANGUL_BASE;
  const choseongIndex = Math.floor(syllableIndex / (JUNGSEONG_COUNT * JONGSEONG_COUNT));
  const jungseongIndex = Math.floor(
    (syllableIndex % (JUNGSEONG_COUNT * JONGSEONG_COUNT)) / JONGSEONG_COUNT,
  );
  const jongseongIndex = syllableIndex % JONGSEONG_COUNT;

  return { choseongIndex, jungseongIndex, jongseongIndex };
};

describe("extractChoseong", () => {
  it("extracts choseong from hangul syllables", () => {
    expect(extractChoseong("한글날")).toBe("ㅎㄱㄴ");
    expect(extractChoseong("초성 퀴즈")).toBe("ㅊㅅ ㅋㅈ");
  });

  it("keeps non-hangul characters", () => {
    expect(extractChoseong("ABC123")).toBe("ABC123");
  });
});

describe("createFakeChoseong", () => {
  it("keeps full syllables but mixes choseong only", () => {
    const keyword = "별다방";
    const fake = createFakeChoseong(keyword, "seed-1");
    const originalChars = [...keyword];
    const fakeChars = [...fake];

    expect(fakeChars).toHaveLength(originalChars.length);

    for (let i = 0; i < originalChars.length; i += 1) {
      const original = decomposeSyllable(originalChars[i]);
      const mixed = decomposeSyllable(fakeChars[i]);

      expect(mixed).not.toBeNull();
      expect(original).not.toBeNull();
      if (!mixed || !original) {
        throw new Error("invalid decomposition");
      }

      expect(mixed.choseongIndex).not.toBe(original.choseongIndex);
      expect(mixed.jungseongIndex).toBe(original.jungseongIndex);
      expect(mixed.jongseongIndex).toBe(original.jongseongIndex);
    }
  });

  it("keeps non-hangul characters unchanged", () => {
    const keyword = "A별-1";
    const fake = createFakeChoseong(keyword, "seed-2");

    expect(fake[0]).toBe("A");
    expect(fake[2]).toBe("-");
    expect(fake[3]).toBe("1");
  });
});

describe("createPartialReveal", () => {
  it("reveals ceil(length/3) letters", () => {
    const keyword = "도서관";
    const partial = createPartialReveal(keyword, "round-1");
    const visibleCount = [...partial].filter((char) => char !== "◯").length;

    expect(visibleCount).toBe(Math.ceil(keyword.length / 3));
  });

  it("preserves whitespace", () => {
    const keyword = "한 글 날";
    const partial = createPartialReveal(keyword, "round-2");

    expect(partial[1]).toBe(" ");
    expect(partial[3]).toBe(" ");
  });
});
