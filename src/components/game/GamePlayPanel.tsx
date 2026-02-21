import type { JSX } from "solid-js";

interface GamePlayPanelProps {
  answer: string;
  displayPrompt: string;
  hint1?: string;
  hint2?: string;
  meaning?: string;
  onAnswerInput: (value: string) => void;
  onSubmit: (event: Event) => void;
  promptPaneToneClass: string;
  roundTitleText: string;
  timeLeftText: string;
  timerBarPercent: number;
}

export const GamePlayPanel = (props: GamePlayPanelProps): JSX.Element => (
  <section class="flex min-h-[34rem] flex-col gap-4 rounded-xl border border-slate-300 bg-white p-4">
    <div class="flex items-center justify-between gap-3">
      <h2 class="text-2xl">{props.roundTitleText}</h2>
      <p class="min-w-[5.5rem] text-right text-lg tabular-nums text-slate-700">
        {props.timeLeftText}
      </p>
    </div>

    <div class="h-3 overflow-hidden rounded-full bg-slate-200">
      <div
        class="h-full rounded-full bg-gradient-to-r from-emerald-500 via-lime-500 to-amber-400 transition-[width] duration-200 ease-linear"
        style={{ width: `${props.timerBarPercent}%` }}
      />
    </div>

    <p
      class={`rounded-xl border px-4 py-5 text-center text-4xl md:text-5xl ${props.promptPaneToneClass}`}
    >
      {props.displayPrompt}
    </p>

    <div class="grid min-h-[8.25rem] content-start gap-2">
      {props.hint1 && (
        <p class="reveal-up rounded-lg border border-orange-200 bg-orange-50 px-3 py-2 text-center">
          {props.hint1}
        </p>
      )}
      {props.hint2 && (
        <p class="reveal-up rounded-lg border border-orange-200 bg-orange-50 px-3 py-2 text-center">
          {props.hint2}
        </p>
      )}
      {props.meaning && (
        <p class="reveal-up rounded-lg border border-slate-300 bg-slate-100 px-3 py-2 text-center">
          {props.meaning}
        </p>
      )}
    </div>

    <form class="mt-auto flex flex-col gap-3 md:flex-row" onSubmit={props.onSubmit}>
      <input
        class="w-full rounded-lg border border-slate-300 px-3 py-2 text-lg"
        onInput={(event): void => props.onAnswerInput(event.currentTarget.value)}
        placeholder="정답을 정확히 입력하세요"
        value={props.answer}
      />
      <button
        class="min-w-[4.5rem] shrink-0 whitespace-nowrap rounded-lg bg-green-700 px-5 py-2 text-white hover:bg-green-800"
        type="submit"
      >
        제출
      </button>
    </form>
  </section>
);
