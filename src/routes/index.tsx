import type { GameMode, GameOptions } from "../lib/types";
import { type JSX, createMemo, createSignal } from "solid-js";
import { useNavigate } from "@solidjs/router";

const DEFAULT_FINITE_ROUNDS = 5;
const DEFAULT_ROUND_TIME_SEC = 30;
const MIN_ROUND_COUNT = 1;
const MIN_ROUND_TIME_SEC = 5;

const sessionOptionsKey = "woonhee-options";
const sessionTokenKey = "woonhee-session-token";

type RoundType = "finite" | "infinite";

interface HomeFormState {
  finiteRounds: number;
  mode: GameMode | "";
  roundTimeSec: number;
  roundType: RoundType;
}

const toFiniteNumber = (value: number, fallback: number): number =>
  Number.isFinite(value) ? value : fallback;

const canStartGame = (state: HomeFormState): boolean => {
  if (!state.mode) {
    return false;
  }

  if (state.roundType === "finite" && state.finiteRounds < MIN_ROUND_COUNT) {
    return false;
  }

  return state.roundTimeSec >= MIN_ROUND_TIME_SEC;
};

const buildOptions = (state: Omit<HomeFormState, "mode"> & { mode: GameMode }): GameOptions => ({
  mode: state.mode,
  roundTimeSec: Math.max(MIN_ROUND_TIME_SEC, state.roundTimeSec),
  rounds:
    state.roundType === "infinite"
      ? { type: "infinite" as const }
      : {
          count: Math.max(MIN_ROUND_COUNT, state.finiteRounds),
          type: "finite" as const,
        },
});

export default function HomePage(): JSX.Element {
  const navigate = useNavigate();
  const [mode, setMode] = createSignal<GameMode | "">("");
  const [roundType, setRoundType] = createSignal<RoundType>("finite");
  const [finiteRounds, setFiniteRounds] = createSignal(DEFAULT_FINITE_ROUNDS);
  const [roundTimeSec, setRoundTimeSec] = createSignal(DEFAULT_ROUND_TIME_SEC);

  const canStart = createMemo(() =>
    canStartGame({
      finiteRounds: finiteRounds(),
      mode: mode(),
      roundTimeSec: roundTimeSec(),
      roundType: roundType(),
    }),
  );

  const startGame = (event: Event): void => {
    event.preventDefault();
    const selectedMode = mode();
    if (!selectedMode || !canStart()) {
      return;
    }

    const options = buildOptions({
      finiteRounds: finiteRounds(),
      mode: selectedMode,
      roundTimeSec: roundTimeSec(),
      roundType: roundType(),
    });
    sessionStorage.removeItem(sessionTokenKey);
    sessionStorage.setItem(sessionOptionsKey, JSON.stringify(options));
    navigate("/game");
  };

  return (
    <main class="page-shell">
      <section class="panel">
        <header class="space-y-2">
          <h1 class="text-4xl text-ink md:text-5xl">운희韻戱</h1>
          <p class="max-w-2xl text-sm text-slate-700 md:text-base">
            초성퀴즈와 운자퀴즈를 한 번에 즐기는 서버 동기화 게임입니다. 옵션을 선택하면 즉시 새
            세션이 시작됩니다.
          </p>
        </header>

        <form class="mt-8 grid gap-6" onSubmit={startGame}>
          <fieldset class="grid gap-3">
            <legend class="text-lg">모드 선택</legend>
            <div class="grid grid-cols-1 gap-3 md:grid-cols-2">
              <button
                class={`rounded-xl border px-4 py-4 text-left text-xl transition ${
                  mode() === "choseong"
                    ? "border-accent bg-orange-100"
                    : "border-slate-300 bg-white hover:border-accent"
                }`}
                onClick={(event): void => {
                  event.preventDefault();
                  setMode("choseong");
                }}
                type="button"
              >
                초성퀴즈
              </button>
              <button
                class={`rounded-xl border px-4 py-4 text-left text-xl transition ${
                  mode() === "woonja"
                    ? "border-accent bg-orange-100"
                    : "border-slate-300 bg-white hover:border-accent"
                }`}
                onClick={(event): void => {
                  event.preventDefault();
                  setMode("woonja");
                }}
                type="button"
              >
                운자퀴즈
              </button>
            </div>
          </fieldset>

          <fieldset class="grid gap-3">
            <legend class="text-lg">라운드 수</legend>
            <div class="flex flex-wrap items-center gap-3">
              <label class="inline-flex items-center gap-2">
                <input
                  checked={roundType() === "finite"}
                  name="roundType"
                  onInput={(): void => setRoundType("finite")}
                  type="radio"
                />
                유한
              </label>
              <input
                class="w-24 rounded-md border border-slate-300 px-3 py-2 disabled:bg-slate-100"
                disabled={roundType() !== "finite"}
                min={MIN_ROUND_COUNT}
                onInput={(event): void =>
                  setFiniteRounds(
                    toFiniteNumber(event.currentTarget.valueAsNumber, MIN_ROUND_COUNT),
                  )
                }
                type="number"
                value={finiteRounds()}
              />
              <label class="inline-flex items-center gap-2">
                <input
                  checked={roundType() === "infinite"}
                  name="roundType"
                  onInput={(): void => setRoundType("infinite")}
                  type="radio"
                />
                무한
              </label>
            </div>
          </fieldset>

          <fieldset class="grid gap-3">
            <legend class="text-lg">라운드 시간 (초)</legend>
            <input
              class="w-32 rounded-md border border-slate-300 px-3 py-2"
              min={MIN_ROUND_TIME_SEC}
              onInput={(event): void =>
                setRoundTimeSec(
                  toFiniteNumber(event.currentTarget.valueAsNumber, MIN_ROUND_TIME_SEC),
                )
              }
              type="number"
              value={roundTimeSec()}
            />
          </fieldset>

          <button
            class="mt-2 rounded-xl bg-accent px-6 py-3 text-xl text-white transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:bg-slate-400"
            disabled={!canStart()}
            type="submit"
          >
            게임 시작
          </button>
        </form>
      </section>
    </main>
  );
}
