import { type Accessor, createMemo, createSignal } from "solid-js";
import type { GameOptions, RoundHistoryEntry, RoundPublicState } from "../types";
import type { GameSignals, RoundViewState, TimerState } from "./gamePageTypes";

const MIN_ROUND_TIME_SEC = 5;
export const sessionOptionsKey = "woonhee-options";
export const sessionTokenKey = "woonhee-session-token";

const isValidMode = (mode: unknown): mode is GameOptions["mode"] =>
  mode === "choseong" || mode === "woonja";

const hasValidRounds = (rounds: unknown): rounds is GameOptions["rounds"] => {
  if (!rounds || typeof rounds !== "object") {
    return false;
  }

  const value = rounds as Record<string, unknown>;
  if (value.type === "infinite") {
    return true;
  }

  return value.type === "finite" && Number.isInteger(value.count) && (value.count as number) >= 1;
};

const isValidRoundTime = (roundTimeSec: unknown): roundTimeSec is number =>
  Number.isInteger(roundTimeSec) && (roundTimeSec as number) >= MIN_ROUND_TIME_SEC;

const isValidStoredOptions = (value: unknown): value is GameOptions => {
  if (!value || typeof value !== "object") {
    return false;
  }

  const options = value as Record<string, unknown>;
  return (
    isValidMode(options.mode) &&
    hasValidRounds(options.rounds) &&
    isValidRoundTime(options.roundTimeSec)
  );
};

export const parseStoredOptions = (): GameOptions | null => {
  const raw = sessionStorage.getItem(sessionOptionsKey);
  if (!raw) {
    return null;
  }

  try {
    const parsed = JSON.parse(raw);
    return isValidStoredOptions(parsed) ? parsed : null;
  } catch {
    return null;
  }
};

export const buildWsUrl = (): string => {
  const envUrl = import.meta.env.VITE_WS_URL as string | undefined;
  if (envUrl) {
    return envUrl;
  }

  const protocol = window.location.protocol === "https:" ? "wss" : "ws";
  return `${protocol}://${window.location.hostname}:3001/ws`;
};

const mergePromptWithPartialReveal = (prompt: string, partial?: string): string => {
  if (!partial) {
    return prompt;
  }

  const promptChars = [...prompt];
  const partialChars = [...partial];
  const limit = Math.min(promptChars.length, partialChars.length);

  for (let index = 0; index < limit; index += 1) {
    const revealChar = partialChars[index];
    if (revealChar && revealChar !== "◯" && revealChar.trim().length > 0) {
      promptChars[index] = revealChar;
    }
  }
  return promptChars.join("");
};

export const createGameSignals = (): GameSignals => {
  const [connection, setConnection] = createSignal<"connecting" | "connected" | "disconnected">(
    "connecting",
  );
  const [session, setSession] = createSignal(null);
  const [round, setRound] = createSignal(null);
  const [roundPane, setRoundPane] = createSignal(null);
  const [roundEnd, setRoundEnd] = createSignal(null);
  const [summary, setSummary] = createSignal(null);
  const [answer, setAnswer] = createSignal("");
  const [error, setError] = createSignal<string | null>(null);
  const [clock, setClock] = createSignal(Date.now());

  return {
    answer,
    clock,
    connection,
    error,
    round,
    roundEnd,
    roundPane,
    session,
    setAnswer,
    setClock,
    setConnection,
    setError,
    setRound,
    setRoundEnd,
    setRoundPane,
    setSession,
    setSummary,
    summary,
  };
};

export const createTimerState = (signals: GameSignals): TimerState => {
  const timeLeftMs = createMemo(() => {
    const currentRound = signals.round();
    if (!currentRound) {
      return 0;
    }

    const effectiveNow = Math.max(signals.clock(), currentRound.startedAt);
    return Math.max(0, currentRound.endsAt - effectiveNow);
  });

  const timerBarPercent = createMemo(() => {
    const currentRound = signals.round();
    if (!currentRound || signals.roundEnd()) {
      return 0;
    }

    const totalMs = currentRound.endsAt - currentRound.startedAt;
    if (totalMs <= 0) {
      return 0;
    }

    return Math.max(0, Math.min(100, (timeLeftMs() / totalMs) * 100));
  });

  const timeLeftText = createMemo(() => `${(timeLeftMs() / 1000).toFixed(1)}초`);
  return { timeLeftText, timerBarPercent };
};

export const createHistoryState = (signals: GameSignals): Accessor<RoundHistoryEntry[]> =>
  createMemo(() => {
    const ended = signals.summary();
    return ended ? ended.history : (signals.session()?.history ?? []);
  });

export const createRoundViewState = (signals: GameSignals): RoundViewState => {
  const isRoundStarting = createMemo(() => {
    const currentRound = signals.round();
    return currentRound ? signals.clock() < currentRound.startedAt : false;
  });

  const roundTitleText = createMemo(() => {
    const currentSession = signals.session();
    const currentRoundNumber =
      currentSession?.currentRound ?? signals.roundPane()?.roundNumber ?? 0;
    if (currentRoundNumber < 1) {
      return "라운드";
    }

    if (currentSession?.options.rounds.type === "finite") {
      return `라운드 ${currentRoundNumber}/${currentSession.options.rounds.count}`;
    }

    return `라운드 ${currentRoundNumber}`;
  });

  const displayPrompt = createMemo(() => {
    const paneRound = signals.roundPane();
    if (!paneRound) {
      return "";
    }

    if (isRoundStarting()) {
      return `라운드 ${paneRound.roundNumber}`;
    }

    const ended = signals.roundEnd();
    return ended
      ? ended.correctAnswer
      : mergePromptWithPartialReveal(paneRound.prompt, paneRound.revealed.partial);
  });

  const promptPaneToneClass = createMemo(() => {
    const ended = signals.roundEnd();
    if (!ended) {
      return "border-amber-200 bg-amber-50 text-slate-900";
    }

    return ended.wasCorrect
      ? "border-green-400 bg-green-100 text-green-900"
      : "border-red-400 bg-red-100 text-red-900";
  });

  return {
    displayPrompt,
    isRoundStarting,
    promptPaneToneClass,
    roundTitleText,
  };
};

interface StageUpdate {
  data: string;
  roundId: string;
  stage: "hint1" | "hint2" | "partial";
}

export const updateRoundStage = (
  previous: RoundPublicState | null,
  stageUpdate: StageUpdate,
): RoundPublicState | null => {
  if (!previous || previous.roundId !== stageUpdate.roundId) {
    return previous;
  }

  return {
    ...previous,
    revealed: {
      ...previous.revealed,
      [stageUpdate.stage]: stageUpdate.data,
    },
  };
};
