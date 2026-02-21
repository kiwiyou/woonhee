import { randomUUID } from "node:crypto";
import type Database from "better-sqlite3";
import type { RawData, WebSocket } from "ws";
import { z } from "zod";
import { createFakeChoseong, createPartialReveal, extractChoseong } from "../game/hangul";
import { createSeededRng, pickRandom } from "../game/random";
import type {
  GameMode,
  GameOptions,
  PublicSessionState,
  RoundHistoryEntry,
  RoundPublicState,
  SessionStatus,
  WsClientMessage,
  WsServerMessage,
} from "../types";
import { getHintsByItemId, getRandomQuizItem } from "./contentRepo";
import { getDb } from "./db";
import { createSessionToken, verifySessionToken } from "./sessionToken";

const wsReadyStateOpen = 1;
const sessionTtlMs = 30 * 60 * 1000;
const roundIntroMs = 1200;

const roundsOptionSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("finite"),
    count: z.number().int().min(1),
  }),
  z.object({
    type: z.literal("infinite"),
  }),
]);

const optionsSchema = z.object({
  mode: z.enum(["choseong", "woonja"]),
  rounds: roundsOptionSchema,
  roundTimeSec: z.number().int().min(5).max(600),
});

interface InternalRoundState {
  roundId: string;
  roundNumber: number;
  mode: GameMode;
  itemId: number;
  keyword: string;
  meaning: string;
  prompt: string;
  sampledHints: string[];
  startedAt: number;
  endsAt: number;
  revealed: {
    hint1?: string;
    hint2?: string;
    partial?: string;
  };
  lastInput: string;
  resolved: boolean;
}

interface SessionRuntime {
  id: string;
  token: string;
  status: SessionStatus;
  options: GameOptions;
  currentRound: number;
  correctCount: number;
  history: RoundHistoryEntry[];
  round?: InternalRoundState;
  socket?: WebSocket;
  timers: Set<NodeJS.Timeout>;
  createdAt: number;
  lastActiveAt: number;
}

const isMessageType = (message: unknown): message is { type: string; payload?: unknown } => {
  if (!message || typeof message !== "object") {
    return false;
  }

  return typeof (message as Record<string, unknown>).type === "string";
};

export class GameHub {
  private readonly sessions = new Map<string, SessionRuntime>();
  private readonly socketToSession = new Map<WebSocket, string>();
  private readonly cleanupTimer: NodeJS.Timeout;

  public constructor(private readonly db: Database.Database = getDb()) {
    this.cleanupTimer = setInterval(() => {
      this.cleanupExpiredSessions();
    }, 60 * 1000);
    this.cleanupTimer.unref();
  }

  public shutdown(): void {
    clearInterval(this.cleanupTimer);
    for (const session of this.sessions.values()) {
      this.clearAllTimers(session);
      if (session.socket) {
        this.emit(session, {
          type: "error",
          payload: {
            code: "SERVER_SHUTDOWN",
            message: "서버가 종료되었습니다.",
          },
        });
        session.socket.close(1012, "server shutdown");
      }
    }
    this.sessions.clear();
    this.socketToSession.clear();
  }

  public handleConnection(socket: WebSocket): void {
    if (socket.readyState !== wsReadyStateOpen) {
      return;
    }
  }

  public handleClose(socket: WebSocket): void {
    const sessionId = this.socketToSession.get(socket);
    if (!sessionId) {
      return;
    }

    const session = this.sessions.get(sessionId);
    if (session && session.socket === socket) {
      session.socket = undefined;
    }
    this.socketToSession.delete(socket);
  }

  public handleMessage(socket: WebSocket, rawData: RawData): void {
    const message = this.parseMessage(rawData);
    if (!message) {
      this.emitRaw(socket, {
        type: "error",
        payload: {
          code: "BAD_MESSAGE",
          message: "유효하지 않은 메시지 형식입니다.",
        },
      });
      return;
    }

    switch (message.type) {
      case "session.create": {
        const parsed = z
          .object({
            options: optionsSchema,
          })
          .safeParse(message.payload);

        if (!parsed.success) {
          this.emitRaw(socket, {
            type: "error",
            payload: {
              code: "INVALID_OPTIONS",
              message: "게임 옵션이 올바르지 않습니다.",
            },
          });
          return;
        }

        this.createSession(socket, parsed.data.options);
        return;
      }

      case "session.resume": {
        const parsed = z
          .object({
            token: z.string().min(10),
          })
          .safeParse(message.payload);

        if (!parsed.success) {
          this.emitRaw(socket, {
            type: "error",
            payload: {
              code: "INVALID_TOKEN",
              message: "세션 토큰이 올바르지 않습니다.",
            },
          });
          return;
        }

        this.resumeSession(socket, parsed.data.token);
        return;
      }

      case "game.start": {
        const session = this.getSessionBySocket(socket);
        if (!session) {
          return;
        }
        this.touch(session);

        if (session.status !== "lobby") {
          this.emit(session, {
            type: "error",
            payload: {
              code: "INVALID_STATE",
              message: "현재 상태에서는 게임을 시작할 수 없습니다.",
            },
          });
          return;
        }

        this.startRound(session);
        return;
      }

      case "answer.submit": {
        const session = this.getSessionBySocket(socket);
        if (!session) {
          return;
        }
        this.touch(session);

        if (session.status !== "in_round" || !session.round) {
          return;
        }

        const parsed = z
          .object({
            text: z.string().max(120),
            clientRoundId: z.string().optional(),
          })
          .safeParse(message.payload);

        if (!parsed.success) {
          return;
        }

        if (parsed.data.clientRoundId && parsed.data.clientRoundId !== session.round.roundId) {
          return;
        }

        if (Date.now() < session.round.startedAt) {
          return;
        }

        session.round.lastInput = parsed.data.text;
        if (parsed.data.text === session.round.keyword) {
          this.finishRound(session, "correct");
        }
        return;
      }

      case "game.stop": {
        const session = this.getSessionBySocket(socket);
        if (!session) {
          return;
        }
        this.touch(session);

        if (session.status === "lobby") {
          this.emit(session, {
            type: "error",
            payload: {
              code: "NOT_STARTED",
              message: "시작된 게임이 없습니다.",
            },
          });
          return;
        }

        this.endGame(session);
        return;
      }

      case "game.replay": {
        const session = this.getSessionBySocket(socket);
        if (!session) {
          return;
        }
        this.touch(session);

        if (session.status !== "game_over") {
          this.emit(session, {
            type: "error",
            payload: {
              code: "INVALID_STATE",
              message: "게임 종료 후에만 다시 시작할 수 있습니다.",
            },
          });
          return;
        }

        this.resetSession(session);
        this.startRound(session);
        return;
      }

      case "ping": {
        const parsed = z
          .object({
            ts: z.number(),
          })
          .safeParse(message.payload);

        if (!parsed.success) {
          return;
        }

        this.emitRaw(socket, {
          type: "pong",
          payload: {
            ts: parsed.data.ts,
          },
        });
        return;
      }

      default:
        this.emitRaw(socket, {
          type: "error",
          payload: {
            code: "UNSUPPORTED_MESSAGE",
            message: "지원하지 않는 메시지 타입입니다.",
          },
        });
    }
  }

  private parseMessage(rawData: RawData): WsClientMessage | null {
    try {
      const rawString = typeof rawData === "string" ? rawData : rawData.toString();
      const parsed = JSON.parse(rawString);
      if (!isMessageType(parsed)) {
        return null;
      }

      return parsed as WsClientMessage;
    } catch {
      return null;
    }
  }

  private createSession(socket: WebSocket, options: GameOptions): void {
    const sessionId = randomUUID();
    const session: SessionRuntime = {
      id: sessionId,
      token: createSessionToken(sessionId, sessionTtlMs),
      status: "lobby",
      options,
      currentRound: 0,
      correctCount: 0,
      history: [],
      timers: new Set(),
      createdAt: Date.now(),
      lastActiveAt: Date.now(),
    };

    this.sessions.set(session.id, session);
    this.attachSocket(session, socket);

    this.emit(session, {
      type: "session.created",
      payload: {
        sessionId: session.id,
        token: session.token,
        options: session.options,
      },
    });
    this.sendSnapshot(session);
  }

  private resumeSession(socket: WebSocket, token: string): void {
    const payload = verifySessionToken(token);
    if (!payload) {
      this.emitRaw(socket, {
        type: "error",
        payload: {
          code: "SESSION_EXPIRED",
          message: "세션이 만료되었거나 토큰이 유효하지 않습니다.",
        },
      });
      return;
    }

    const session = this.sessions.get(payload.sid);
    if (!session) {
      this.emitRaw(socket, {
        type: "error",
        payload: {
          code: "SESSION_NOT_FOUND",
          message: "세션을 찾을 수 없습니다.",
        },
      });
      return;
    }

    session.token = createSessionToken(session.id, sessionTtlMs);
    this.attachSocket(session, socket);
    this.touch(session);

    this.emit(session, {
      type: "session.created",
      payload: {
        sessionId: session.id,
        token: session.token,
        options: session.options,
      },
    });
    this.sendSnapshot(session);
  }

  private attachSocket(session: SessionRuntime, socket: WebSocket): void {
    if (
      session.socket &&
      session.socket !== socket &&
      session.socket.readyState === wsReadyStateOpen
    ) {
      this.emit(session, {
        type: "error",
        payload: {
          code: "SESSION_REPLACED",
          message: "동일 세션으로 새 연결이 생성되어 기존 연결을 종료합니다.",
        },
      });
      session.socket.close(1000, "session replaced");
    }

    if (session.socket) {
      this.socketToSession.delete(session.socket);
    }
    session.socket = socket;
    this.socketToSession.set(socket, session.id);
  }

  private getSessionBySocket(socket: WebSocket): SessionRuntime | undefined {
    const sessionId = this.socketToSession.get(socket);
    if (!sessionId) {
      this.emitRaw(socket, {
        type: "error",
        payload: {
          code: "NO_SESSION",
          message: "세션이 없습니다. 먼저 세션을 생성하세요.",
        },
      });
      return undefined;
    }

    const session = this.sessions.get(sessionId);
    if (!session) {
      this.emitRaw(socket, {
        type: "error",
        payload: {
          code: "SESSION_NOT_FOUND",
          message: "세션을 찾을 수 없습니다.",
        },
      });
      return undefined;
    }

    return session;
  }

  private touch(session: SessionRuntime): void {
    session.lastActiveAt = Date.now();
  }

  private startRound(session: SessionRuntime): void {
    if (
      session.options.rounds.type === "finite" &&
      session.history.length >= session.options.rounds.count
    ) {
      this.endGame(session);
      return;
    }

    this.clearAllTimers(session);

    const item = getRandomQuizItem(this.db);
    const allHints = getHintsByItemId(this.db, item.id);
    const rng = createSeededRng(`${session.id}:${session.currentRound + 1}:${Date.now()}`);
    const sampledHints = pickRandom(allHints, rng, Math.min(2, allHints.length));

    const roundId = randomUUID();
    const roundNumber = session.currentRound + 1;
    const prompt =
      session.options.mode === "choseong"
        ? extractChoseong(item.keyword)
        : createFakeChoseong(item.keyword, `${roundId}:${item.keyword}`);

    const startedAt = Date.now() + roundIntroMs;
    const endsAt = startedAt + session.options.roundTimeSec * 1000;
    const round: InternalRoundState = {
      roundId,
      roundNumber,
      mode: session.options.mode,
      itemId: item.id,
      keyword: item.keyword,
      meaning: item.meaning,
      prompt,
      sampledHints,
      startedAt,
      endsAt,
      revealed: {},
      lastInput: "",
      resolved: false,
    };

    session.round = round;
    session.status = "in_round";
    session.currentRound = roundNumber;
    this.touch(session);

    this.emit(session, {
      type: "round.started",
      payload: this.toPublicRound(round),
    });
    this.sendSnapshot(session);

    this.schedule(session, roundIntroMs + session.options.roundTimeSec * 1000 * 0.25, () => {
      if (round.sampledHints[0]) {
        this.revealStage(session, round.roundId, "hint1", round.sampledHints[0]);
      }
    });

    this.schedule(session, roundIntroMs + session.options.roundTimeSec * 1000 * 0.5, () => {
      if (round.sampledHints[1]) {
        this.revealStage(session, round.roundId, "hint2", round.sampledHints[1]);
      }
    });

    this.schedule(session, roundIntroMs + session.options.roundTimeSec * 1000 * 0.75, () => {
      const partial = createPartialReveal(round.keyword, round.roundId);
      this.revealStage(session, round.roundId, "partial", partial);
    });

    this.schedule(session, roundIntroMs + session.options.roundTimeSec * 1000, () => {
      this.finishRound(session, "timeout");
    });
  }

  private revealStage(
    session: SessionRuntime,
    roundId: string,
    stage: "hint1" | "hint2" | "partial",
    data: string,
  ): void {
    const round = session.round;
    if (!round || round.roundId !== roundId || round.resolved || session.status !== "in_round") {
      return;
    }

    round.revealed[stage] = data;
    this.touch(session);

    this.emit(session, {
      type: "round.stage",
      payload: {
        roundId,
        stage,
        data,
      },
    });
    this.sendSnapshot(session);
  }

  private finishRound(session: SessionRuntime, resolvedBy: "correct" | "timeout"): void {
    const round = session.round;
    if (!round || round.resolved || session.status !== "in_round") {
      return;
    }

    round.resolved = true;
    this.clearAllTimers(session);

    const wasCorrect = resolvedBy === "correct";
    if (wasCorrect) {
      session.correctCount += 1;
    }

    session.history.push({
      roundNumber: round.roundNumber,
      mode: round.mode,
      displayedPrompt: round.prompt,
      playerAnswer: round.lastInput,
      correctAnswer: round.keyword,
      meaning: round.meaning,
      isCorrect: wasCorrect,
      resolvedBy,
    });

    session.status = "round_result";
    session.round = undefined;
    this.touch(session);

    this.emit(session, {
      type: "round.ended",
      payload: {
        roundId: round.roundId,
        wasCorrect,
        correctAnswer: round.keyword,
        meaning: round.meaning,
        resolvedBy,
      },
    });
    this.sendSnapshot(session);

    const shouldEnd =
      session.options.rounds.type === "finite" &&
      session.history.length >= session.options.rounds.count;

    if (shouldEnd) {
      this.schedule(session, 1300, () => {
        this.endGame(session);
      });
      return;
    }

    this.schedule(session, 1800, () => {
      this.startRound(session);
    });
  }

  private endGame(session: SessionRuntime): void {
    if (session.status === "game_over") {
      return;
    }

    this.clearAllTimers(session);
    session.status = "game_over";
    session.round = undefined;
    this.touch(session);

    this.emit(session, {
      type: "game.ended",
      payload: {
        correctCount: session.correctCount,
        totalRounds: session.history.length,
        history: session.history,
      },
    });
    this.sendSnapshot(session);
  }

  private resetSession(session: SessionRuntime): void {
    this.clearAllTimers(session);
    session.status = "lobby";
    session.currentRound = 0;
    session.correctCount = 0;
    session.history = [];
    session.round = undefined;
    this.touch(session);
    this.sendSnapshot(session);
  }

  private schedule(session: SessionRuntime, delayMs: number, callback: () => void): void {
    const timer = setTimeout(
      () => {
        session.timers.delete(timer);
        callback();
      },
      Math.max(0, Math.floor(delayMs)),
    );

    timer.unref();
    session.timers.add(timer);
  }

  private clearAllTimers(session: SessionRuntime): void {
    for (const timer of session.timers) {
      clearTimeout(timer);
    }
    session.timers.clear();
  }

  private toPublicRound(round: InternalRoundState): RoundPublicState {
    return {
      roundId: round.roundId,
      roundNumber: round.roundNumber,
      prompt: round.prompt,
      startedAt: round.startedAt,
      endsAt: round.endsAt,
      revealed: {
        ...round.revealed,
      },
    };
  }

  private toSnapshot(session: SessionRuntime): PublicSessionState {
    return {
      sessionId: session.id,
      options: session.options,
      status: session.status,
      currentRound: session.currentRound,
      correctCount: session.correctCount,
      totalPlayed: session.history.length,
      history: [...session.history],
      round:
        session.status === "in_round" && session.round
          ? this.toPublicRound(session.round)
          : undefined,
    };
  }

  private sendSnapshot(session: SessionRuntime): void {
    this.emit(session, {
      type: "state.snapshot",
      payload: this.toSnapshot(session),
    });
  }

  private emit(session: SessionRuntime, message: WsServerMessage): void {
    if (!session.socket) {
      return;
    }

    this.emitRaw(session.socket, message);
  }

  private emitRaw(socket: WebSocket, message: WsServerMessage): void {
    if (socket.readyState !== wsReadyStateOpen) {
      return;
    }

    socket.send(JSON.stringify(message));
  }

  private cleanupExpiredSessions(): void {
    const now = Date.now();

    for (const [sessionId, session] of this.sessions.entries()) {
      if (now - session.lastActiveAt < sessionTtlMs) {
        continue;
      }

      this.clearAllTimers(session);
      if (session.socket && session.socket.readyState === wsReadyStateOpen) {
        this.emit(session, {
          type: "error",
          payload: {
            code: "SESSION_TIMEOUT",
            message: "세션이 만료되었습니다. 메인 화면에서 새 게임을 시작해 주세요.",
          },
        });
        session.socket.close(4001, "session timeout");
      }

      if (session.socket) {
        this.socketToSession.delete(session.socket);
      }
      this.sessions.delete(sessionId);
    }
  }
}
