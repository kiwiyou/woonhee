import type { RoundHistoryEntry, WsServerMessage } from "../../lib/types";
import type { JSX } from "solid-js";

type GameEndedPayload = Extract<WsServerMessage, { type: "game.ended" }>;

interface GameSummaryPanelProps {
  history: RoundHistoryEntry[];
  onBackToTitle: () => void;
  onReplay: () => void;
  summary: GameEndedPayload["payload"];
}

export const GameSummaryPanel = (props: GameSummaryPanelProps): JSX.Element => (
  <section class="space-y-4 rounded-xl border-2 border-orange-300 bg-orange-50 p-4">
    <h2 class="text-3xl">게임 종료</h2>
    <p class="text-lg">
      점수: <strong>{props.summary.correctCount}</strong> / {props.summary.totalRounds}
    </p>

    <div class="overflow-x-auto">
      <table class="min-w-full border-collapse text-sm">
        <thead>
          <tr class="bg-orange-200">
            <th class="border border-orange-300 px-2 py-1">라운드</th>
            <th class="border border-orange-300 px-2 py-1">문제</th>
            <th class="border border-orange-300 px-2 py-1">정답</th>
            <th class="border border-orange-300 px-2 py-1">결과</th>
          </tr>
        </thead>
        <tbody>
          {props.history.map((entry) => (
            <tr key={`${entry.roundNumber}-${entry.correctAnswer}`}>
              <td class="border border-orange-200 px-2 py-1 text-center">{entry.roundNumber}</td>
              <td class="border border-orange-200 px-2 py-1">{entry.displayedPrompt}</td>
              <td class="border border-orange-200 px-2 py-1">{entry.correctAnswer}</td>
              <td class="border border-orange-200 px-2 py-1">
                {entry.isCorrect ? "정답" : "오답"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>

    <div class="flex flex-wrap gap-2">
      <button
        class="rounded-lg bg-orange-600 px-4 py-2 text-white hover:bg-orange-700"
        onClick={props.onReplay}
        type="button"
      >
        같은 옵션으로 다시
      </button>
      <button
        class="rounded-lg border border-slate-400 px-4 py-2 hover:border-slate-700"
        onClick={props.onBackToTitle}
        type="button"
      >
        타이틀로
      </button>
    </div>
  </section>
);
