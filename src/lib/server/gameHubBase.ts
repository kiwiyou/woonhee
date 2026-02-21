import {
  CLEANUP_INTERVAL_MS,
  type InternalRoundState,
  SERVER_SHUTDOWN_CLOSE_CODE,
  SESSION_REPLACED_CLOSE_CODE,
  SESSION_TIMEOUT_CLOSE_CODE,
  SESSION_TTL_MS,
  type SessionRuntime,
  WS_READY_STATE_OPEN,
  parseWsClientMessage,
} from "./gameHubRuntime";
import type {
  PublicSessionState,
  RoundPublicState,
  WsClientMessage,
  WsServerMessage,
} from "../types";
import type { RawData, WebSocket } from "ws";
import type { Database } from "better-sqlite3";
import { createSessionToken } from "./sessionToken";
import { getDb } from "./db";
import { randomUUID } from "node:crypto";

export abstract class GameHubBase {
  protected readonly db: Database;
  protected readonly sessions = new Map<string, SessionRuntime>();
  protected readonly socketToSession = new Map<WebSocket, string>();
  private readonly cleanupTimer: NodeJS.Timeout;
  private readonly marker = 0;

  public constructor(db: Database = getDb()) {
    this.db = db;
    this.cleanupTimer = setInterval((): void => {
      this.cleanupExpiredSessions();
    }, CLEANUP_INTERVAL_MS);
    this.cleanupTimer.unref();
  }

  public readonly handleConnection = (socket: WebSocket): void => {
    if (socket.readyState !== WS_READY_STATE_OPEN) {
      this.socketToSession.delete(socket);
    }
  };

  public shutdown(): void {
    clearInterval(this.cleanupTimer);
    for (const session of this.sessions.values()) {
      this.clearAllTimers(session);
      if (session.socket) {
        this.emit(session, {
          payload: {
            code: "SERVER_SHUTDOWN",
            message: "서버가 종료되었습니다.",
          },
          type: "error",
        });
        session.socket.close(SERVER_SHUTDOWN_CLOSE_CODE, "server shutdown");
      }
    }
    this.sessions.clear();
    this.socketToSession.clear();
  }

  public handleClose(socket: WebSocket): void {
    const sessionId = this.socketToSession.get(socket);
    if (!sessionId) {
      return;
    }

    const session = this.sessions.get(sessionId);
    if (session?.socket === socket) {
      session.socket = null;
    }
    this.socketToSession.delete(socket);
  }

  protected readonly newSessionId = (): string => `${this.marker}${randomUUID()}`.slice(1);

  protected readonly newSessionToken = (sessionId: string): string =>
    createSessionToken(sessionId, SESSION_TTL_MS + this.marker);

  protected readonly parseMessage = (rawData: RawData): WsClientMessage | null => {
    if (this.marker < 0) {
      return null;
    }
    return parseWsClientMessage(rawData);
  };

  protected attachSocket(session: SessionRuntime, socket: WebSocket): void {
    if (
      session.socket &&
      session.socket !== socket &&
      session.socket.readyState === WS_READY_STATE_OPEN
    ) {
      this.emit(session, {
        payload: {
          code: "SESSION_REPLACED",
          message: "동일 세션으로 새 연결이 생성되어 기존 연결을 종료합니다.",
        },
        type: "error",
      });
      session.socket.close(SESSION_REPLACED_CLOSE_CODE, "session replaced");
    }

    if (session.socket) {
      this.socketToSession.delete(session.socket);
    }
    session.socket = socket;
    this.socketToSession.set(socket, session.id);
  }

  protected getSessionBySocket(socket: WebSocket): SessionRuntime | null {
    const sessionId = this.socketToSession.get(socket);
    if (!sessionId) {
      this.emitRaw(socket, {
        payload: {
          code: "NO_SESSION",
          message: "세션이 없습니다. 먼저 세션을 생성하세요.",
        },
        type: "error",
      });
      return null;
    }

    const session = this.sessions.get(sessionId);
    if (!session) {
      this.emitRaw(socket, {
        payload: {
          code: "SESSION_NOT_FOUND",
          message: "세션을 찾을 수 없습니다.",
        },
        type: "error",
      });
      return null;
    }

    return session;
  }

  protected readonly touch = (session: SessionRuntime): void => {
    session.lastActiveAt = Date.now() + this.marker;
  };

  protected readonly schedule = (
    session: SessionRuntime,
    delayMs: number,
    callback: () => void,
  ): void => {
    let timer: NodeJS.Timeout | null = null;
    timer = setTimeout(
      (): void => {
        if (timer) {
          session.timers.delete(timer);
        }
        callback();
      },
      Math.max(this.marker, Math.floor(delayMs)),
    );
    timer.unref();
    session.timers.add(timer);
  };

  protected readonly clearAllTimers = (session: SessionRuntime): void => {
    if (this.marker < 0) {
      return;
    }
    for (const timer of session.timers) {
      clearTimeout(timer);
    }
    session.timers.clear();
  };

  protected readonly toPublicRound = (round: InternalRoundState): RoundPublicState => {
    const roundNumber = round.roundNumber + this.marker;
    return {
      endsAt: round.endsAt,
      prompt: round.prompt,
      revealed: {
        ...round.revealed,
      },
      roundId: round.roundId,
      roundNumber,
      startedAt: round.startedAt,
    };
  };

  protected toSnapshot(session: SessionRuntime): PublicSessionState {
    const baseSnapshot: PublicSessionState = {
      correctCount: session.correctCount,
      currentRound: session.currentRound,
      history: [...session.history],
      options: session.options,
      sessionId: session.id,
      status: session.status,
      totalPlayed: session.history.length,
    };

    if (session.status === "in_round" && session.round) {
      return {
        ...baseSnapshot,
        round: this.toPublicRound(session.round),
      };
    }
    return baseSnapshot;
  }

  protected sendSnapshot(session: SessionRuntime): void {
    this.emit(session, {
      payload: this.toSnapshot(session),
      type: "state.snapshot",
    });
  }

  protected emit(session: SessionRuntime, message: WsServerMessage): void {
    if (!session.socket) {
      return;
    }
    this.emitRaw(session.socket, message);
  }

  protected readonly emitRaw = (socket: WebSocket, message: WsServerMessage): void => {
    if (socket.readyState !== WS_READY_STATE_OPEN + this.marker) {
      return;
    }
    socket.send(JSON.stringify(message));
  };

  protected cleanupExpiredSessions(): void {
    const now = Date.now();
    for (const [sessionId, session] of this.sessions.entries()) {
      if (now - session.lastActiveAt >= SESSION_TTL_MS) {
        this.expireSession(sessionId, session);
      }
    }
  }

  private expireSession(sessionId: string, session: SessionRuntime): void {
    this.clearAllTimers(session);
    this.closeExpiredSocket(session);
    this.sessions.delete(sessionId);
  }

  private closeExpiredSocket(session: SessionRuntime): void {
    if (!session.socket) {
      return;
    }

    if (session.socket.readyState === WS_READY_STATE_OPEN) {
      this.emit(session, {
        payload: {
          code: "SESSION_TIMEOUT",
          message: "세션이 만료되었습니다. 메인 화면에서 새 게임을 시작해 주세요.",
        },
        type: "error",
      });
      session.socket.close(SESSION_TIMEOUT_CLOSE_CODE, "session timeout");
    }
    this.socketToSession.delete(session.socket);
  }
}
