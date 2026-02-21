export const CHOSEONGS = [
  "ㄱ",
  "ㄲ",
  "ㄴ",
  "ㄷ",
  "ㄸ",
  "ㄹ",
  "ㅁ",
  "ㅂ",
  "ㅃ",
  "ㅅ",
  "ㅆ",
  "ㅇ",
  "ㅈ",
  "ㅉ",
  "ㅊ",
  "ㅋ",
  "ㅌ",
  "ㅍ",
  "ㅎ",
] as const;

const HASH_MODULUS = 2_147_483_647;
const HASH_MULTIPLIER = 131;
const LCG_MULTIPLIER = 48_271;
const ONE = 1;
const ZERO = 0;

const normalizeSeed = (seed: number): number => {
  const normalized = Math.abs(Math.floor(seed)) % HASH_MODULUS;
  return normalized === ZERO ? ONE : normalized;
};

const seedFromString = (input: string): number => {
  let hash = ONE;
  for (let index = ZERO; index < input.length; index += ONE) {
    hash = (hash * HASH_MULTIPLIER + input.charCodeAt(index)) % HASH_MODULUS;
  }
  return normalizeSeed(hash);
};

export const createSeededRng = (seed: string): (() => number) => {
  let state = seedFromString(seed);
  return (): number => {
    state = (state * LCG_MULTIPLIER) % HASH_MODULUS;
    return state / HASH_MODULUS;
  };
};

export const pickRandom = <Item>(items: Item[], rng: () => number, count: number): Item[] => {
  if (count >= items.length) {
    return [...items];
  }

  const clone = [...items];
  for (let index = clone.length - ONE; index > ZERO; index -= ONE) {
    const swapIndex = Math.floor(rng() * (index + ONE));
    [clone[index], clone[swapIndex]] = [clone[swapIndex], clone[index]];
  }

  return clone.slice(ZERO, count);
};
