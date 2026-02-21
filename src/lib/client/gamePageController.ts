import type {
  GamePageController,
  Navigate,
  WsClientMessage,
} from "./gamePageTypes";
import {
  createActionHandlers,
  createRuntimeRefs,
  createServerHandlers,
  sendMessage,
} from "./gamePageSocket";
import {
  createGameSignals,
  createHistoryState,
  createRoundViewState,
  createTimerState,
} from "./gamePageState";

export const createGamePageController = (navigate: Navigate): GamePageController => {
  const signals = createGameSignals();
  const timerState = createTimerState(signals);
  const shownHistory = createHistoryState(signals);
  const roundViewState = createRoundViewState(signals);
  const refs = createRuntimeRefs();

  const send = (message: WsClientMessage): void => {
    sendMessage({ message, refs });
  };

  const handlers = createServerHandlers({ refs, send, signals });
  const actions = createActionHandlers({
    handlers,
    navigate,
    refs,
    roundViewState,
    send,
    signals,
  });

  return {
    answer: signals.answer,
    backToTitle: actions.backToTitle,
    connection: signals.connection,
    displayPrompt: roundViewState.displayPrompt,
    error: signals.error,
    mount: actions.mount,
    promptPaneToneClass: roundViewState.promptPaneToneClass,
    replaySameOptions: actions.replaySameOptions,
    roundEnd: signals.roundEnd,
    roundPane: signals.roundPane,
    roundTitleText: roundViewState.roundTitleText,
    setAnswer: signals.setAnswer,
    shownHistory,
    stopGame: actions.stopGame,
    submitAnswer: actions.submitAnswer,
    summary: signals.summary,
    timeLeftText: timerState.timeLeftText,
    timerBarPercent: timerState.timerBarPercent,
  };
};
