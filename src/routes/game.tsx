import { type JSX, onMount } from "solid-js";
import { GameConnectionBadge } from "../components/game/GameConnectionBadge";
import { GamePlayPanel } from "../components/game/GamePlayPanel";
import { GameSummaryPanel } from "../components/game/GameSummaryPanel";
import { createGamePageController } from "../lib/client/gamePageController";
import { useNavigate } from "@solidjs/router";

export default function GamePage(): JSX.Element {
  const navigate = useNavigate();
  const controller = createGamePageController(navigate);

  onMount((): void => {
    controller.mount();
  });

  return (
    <main class="page-shell">
      <section class="panel relative space-y-5">
        <header class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p class="text-sm font-semibold text-orange-700">운희韻戱</p>
            <h1 class="text-3xl md:text-4xl">실시간 퀴즈 플레이</h1>
          </div>
          <GameConnectionBadge
            connection={controller.connection()}
            onBackToTitle={controller.backToTitle}
          />
        </header>

        {controller.error() && (
          <p class="rounded-lg bg-red-100 px-3 py-2 text-red-700">{controller.error()}</p>
        )}

        {controller.roundPane() && !controller.summary() && (
          <GamePlayPanel
            answer={controller.answer()}
            displayPrompt={controller.displayPrompt()}
            hint1={controller.roundPane()?.revealed.hint1}
            hint2={controller.roundPane()?.revealed.hint2}
            meaning={controller.roundEnd()?.meaning}
            onAnswerInput={controller.setAnswer}
            onSubmit={controller.submitAnswer}
            promptPaneToneClass={controller.promptPaneToneClass()}
            roundTitleText={controller.roundTitleText()}
            timeLeftText={controller.timeLeftText()}
            timerBarPercent={controller.timerBarPercent()}
          />
        )}

        {controller.summary() ? (
          <GameSummaryPanel
            history={controller.shownHistory()}
            onBackToTitle={controller.backToTitle}
            onReplay={controller.replaySameOptions}
            summary={controller.summary() as NonNullable<ReturnType<typeof controller.summary>>}
          />
        ) : (
          <div class="flex justify-end">
            <button
              class="rounded-lg border border-red-500 px-4 py-2 text-red-700"
              onClick={controller.stopGame}
              type="button"
            >
              게임 종료
            </button>
          </div>
        )}
      </section>
    </main>
  );
}
