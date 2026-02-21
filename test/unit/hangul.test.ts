import { describe, expect, it } from "vitest";
import {
  createFakeChoseong,
  createPartialReveal,
  extractChoseong,
} from "../../src/lib/game/hangul";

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
  it("keeps string length and avoids original choseong", () => {
    const keyword = "한글날";
    const original = extractChoseong(keyword);
    const fake = createFakeChoseong(keyword, "seed-1");

    expect(fake).toHaveLength(original.length);
    for (let i = 0; i < original.length; i += 1) {
      expect(fake[i]).not.toBe(original[i]);
    }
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
