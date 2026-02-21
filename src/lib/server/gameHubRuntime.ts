import type {
  GameMode,
  GameOptions,
  RoundHistoryEntry,
  SessionStatus,
  WsClientMessage,
} from "../types";
import type { RawData, WebSocket } from "ws";
import { z } from "zod";

export const CLEANUP_INTERVAL_MS = 60_000;
export const MAX_CHAT_INPUT_LENGTH = 120;
export const MAX_ROUND_TIME_SEC = 600;
export const MIN_ROUND_COUNT = 1;
export const MIN_ROUND_TIME_SEC = 5;
export const MIN_TOKEN_LENGTH = 10;
export const ROUND_END_DELAY_MS = 1_300;
export const ROUND_INTRO_MS = 1_200;
export const ROUND_NEXT_DELAY_MS = 1_800;
export const SESSION_REPLACED_CLOSE_CODE = 1_000;
export const SESSION_TIMEOUT_CLOSE_CODE = 4_001;
export const SESSION_TTL_MS = 30 * 60 * 1_000;
export const SERVER_SHUTDOWN_CLOSE_CODE = 1_012;
export const WS_READY_STATE_OPEN = 1;

export const roundsOptionSchema = z.discriminatedUnion("type", [
  z.object({
    count: z.number().int().min(MIN_ROUND_COUNT),
    type: z.literal("finite"),
  }),
  z.object({
    type: z.literal("infinite"),
  }),
]);

export const optionsSchema = z.object({
  mode: z.enum(["choseong", "woonja"]),
  roundTimeSec: z.number().int().min(MIN_ROUND_TIME_SEC).max(MAX_ROUND_TIME_SEC),
  rounds: roundsOptionSchema,
});

export interface InternalRoundState {
  endsAt: number;
  itemId: number;
  keyword: string;
  lastInput: string;
  meaning: string;
  mode: GameMode;
  prompt: string;
  resolved: boolean;
  revealed: {
    hint1?: string;
    hint2?: string;
    partial?: string;
  };
  roundId: string;
  roundNumber: number;
  sampledHints: string[];
  startedAt: number;
}

export interface SessionRuntime {
  correctCount: number;
  createdAt: number;
  currentRound: number;
  history: RoundHistoryEntry[];
  id: string;
  lastActiveAt: number;
  options: GameOptions;
  round: InternalRoundState | null;
  socket: WebSocket | null;
  status: SessionStatus;
  timers: Set<NodeJS.Timeout>;
  token: string;
}

interface MessageTypeShape {
  payload?: unknown;
  type: string;
}

const isMessageTypeShape = (value: unknown): value is MessageTypeShape => {
  if (!value || typeof value !== "object") {
    return false;
  }

  const shape = value as Record<string, unknown>;
  return typeof shape.type === "string";
};

export const parseWsClientMessage = (rawData: RawData): WsClientMessage | null => {
  try {
    const rawString = typeof rawData === "string" ? rawData : rawData.toString();
    const parsed = JSON.parse(rawString);
    return isMessageTypeShape(parsed) ? (parsed as WsClientMessage) : null;
  } catch {
    return null;
  }
};
