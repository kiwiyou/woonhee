import { useNavigate } from "@solidjs/router";
import { createMemo, createSignal } from "solid-js";
import type { GameMode, GameOptions } from "../lib/types";

const sessionOptionsKey = "woonhee-options";
const sessionTokenKey = "woonhee-session-token";

export default function HomePage() {
  const navigate = useNavigate();

  const [mode, setMode] = createSignal<GameMode | "">("");
  const [roundType, setRoundType] = createSignal<"finite" | "infinite">("finite");
  const [finiteRounds, setFiniteRounds] = createSignal(5);
  const [roundTimeSec, setRoundTimeSec] = createSignal(40);

  const canStart = createMemo(() => {
    if (!mode()) {
      return false;
    }

    if (roundType() === "finite" && finiteRounds() < 1) {
      return false;
    }

    if (roundTimeSec() < 5) {
      return false;
    }

    return true;
  });

  const buildOptions = (): GameOptions => {
    const rounds =
      roundType() === "infinite"
        ? { type: "infinite" as const }
        : { type: "finite" as const, count: Math.max(1, finiteRounds()) };

    return {
      mode: mode() as GameMode,
      rounds,
      roundTimeSec: Math.max(5, roundTimeSec()),
    };
  };

  const startGame = (event: Event) => {
    event.preventDefault();
    if (!canStart()) {
      return;
    }

    const options = buildOptions();
    sessionStorage.setItem(sessionOptionsKey, JSON.stringify(options));
    sessionStorage.removeItem(sessionTokenKey);
    navigate("/game");
  };

  return (
    <main class="page-shell">
      <section class="panel">
        <header class="space-y-2">
          <p class="text-sm font-bold uppercase text-accent">WOONHEE</p>
          <h1 class="text-4xl text-ink md:text-5xl">운희 퀴즈</h1>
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
                onClick={(event) => {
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
                onClick={(event) => {
                  event.preventDefault();
                  setMode("woonja");
                }}
                type="button"
              >
                운자(라임)퀴즈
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
                  onInput={() => setRoundType("finite")}
                  type="radio"
                />
                유한
              </label>
              <input
                class="w-24 rounded-md border border-slate-300 px-3 py-2 disabled:bg-slate-100"
                disabled={roundType() !== "finite"}
                min={1}
                onInput={(event) => setFiniteRounds(event.currentTarget.valueAsNumber || 1)}
                type="number"
                value={finiteRounds()}
              />
              <label class="inline-flex items-center gap-2">
                <input
                  checked={roundType() === "infinite"}
                  name="roundType"
                  onInput={() => setRoundType("infinite")}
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
              min={5}
              onInput={(event) => setRoundTimeSec(event.currentTarget.valueAsNumber || 5)}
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
