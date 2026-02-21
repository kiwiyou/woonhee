import type { Accessor, Setter } from "solid-js";
import type {
  GameOptions,
  PublicSessionState,
  RoundHistoryEntry,
  RoundPublicState,
  WsServerMessage,
} from "../types";
export type { GameOptions, WsClientMessage, WsServerMessage } from "../types";

export type ConnectionState = "connecting" | "connected" | "disconnected";
export type Navigate = (to: string) => void;

export type GameEndedPayload = Extract<WsServerMessage, { type: "game.ended" }>;
export type RoundEndedPayload = Extract<WsServerMessage, { type: "round.ended" }>;

export type ServerHandlers = Partial<{
  [Type in WsServerMessage["type"]]: (message: Extract<WsServerMessage, { type: Type }>) => void;
}>;

export interface GameSignals {
  answer: Accessor<string>;
  clock: Accessor<number>;
  connection: Accessor<ConnectionState>;
  error: Accessor<string | null>;
  round: Accessor<RoundPublicState | null>;
  roundEnd: Accessor<RoundEndedPayload["payload"] | null>;
  roundPane: Accessor<RoundPublicState | null>;
  session: Accessor<PublicSessionState | null>;
  setAnswer: Setter<string>;
  setClock: Setter<number>;
  setConnection: Setter<ConnectionState>;
  setError: Setter<string | null>;
  setRound: Setter<RoundPublicState | null>;
  setRoundEnd: Setter<RoundEndedPayload["payload"] | null>;
  setRoundPane: Setter<RoundPublicState | null>;
  setSession: Setter<PublicSessionState | null>;
  setSummary: Setter<GameEndedPayload["payload"] | null>;
  summary: Accessor<GameEndedPayload["payload"] | null>;
}

export interface TimerState {
  timeLeftText: Accessor<string>;
  timerBarPercent: Accessor<number>;
}

export interface RoundViewState {
  displayPrompt: Accessor<string>;
  isRoundStarting: Accessor<boolean>;
  promptPaneToneClass: Accessor<string>;
  roundTitleText: Accessor<string>;
}

export interface RuntimeRefs {
  localOptions: GameOptions | null;
  shouldAutoStart: boolean;
  ws: WebSocket | null;
}

export interface ActionHandlers {
  backToTitle: () => void;
  mount: () => void;
  replaySameOptions: () => void;
  stopGame: () => void;
  submitAnswer: (event: Event) => void;
}

export interface GamePageController {
  answer: Accessor<string>;
  backToTitle: () => void;
  connection: Accessor<ConnectionState>;
  displayPrompt: Accessor<string>;
  error: Accessor<string | null>;
  mount: () => void;
  promptPaneToneClass: Accessor<string>;
  replaySameOptions: () => void;
  roundEnd: Accessor<RoundEndedPayload["payload"] | null>;
  roundPane: Accessor<RoundPublicState | null>;
  roundTitleText: Accessor<string>;
  setAnswer: Setter<string>;
  shownHistory: Accessor<RoundHistoryEntry[]>;
  stopGame: () => void;
  submitAnswer: (event: Event) => void;
  summary: Accessor<GameEndedPayload["payload"] | null>;
  timeLeftText: Accessor<string>;
  timerBarPercent: Accessor<number>;
}
